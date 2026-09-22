-- Run manually in the Supabase SQL editor, after 0003_session_leases.sql.
--
-- Replaces the stored profiles.is_online column with a PostgREST computed field derived from the
-- lease, and drops the profiles_presence view that 0003 added to read it live.
--
-- 0003 kept the column as a *projection* of the lease so that no client had to change. A stored
-- copy is only as fresh as the last thing that wrote it, and a lease that simply expires writes
-- nothing: after a killed process or a server outage the column stayed true until
-- reconcile_presence() ran, which it never does without pg_cron. The view worked around that, at
-- the cost of a second name for the same profile. A computed field removes the copy altogether:
-- `from('profiles').select('..., is_online')` now asks the lease on every read.
--
-- Deploy order: clients that no longer send is_online on signup first, then this file. Those
-- clients work against the database both before and after it. A client that still inserts
-- is_online is refused by PostgREST (PGRST204) once the column is gone; reading it keeps working.

-- ---------------------------------------------------------------------------
-- Stop writing the column
-- ---------------------------------------------------------------------------

-- plpgsql bodies are name-resolved when they run, not when they are created, so a function still
-- naming the column would be created cleanly below and only fail at call time. Each of these is
-- therefore rewritten before the column goes, and nothing here refers to it any more.

create or replace function public.claim_session()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid     uuid := auth.uid();
    v_new     uuid := gen_random_uuid();
    v_granted uuid;
begin
    if v_uid is null then
        raise exception 'NOT_AUTHENTICATED';
    end if;

    if not exists (select 1 from public.profiles where id = v_uid and not is_deleted) then
        raise exception 'PROFILE_UNAVAILABLE';
    end if;

    insert into public.active_sessions as s (user_id, session_id, auth_session_id)
    values (v_uid, v_new, public.current_auth_session_id())
    on conflict (user_id) do update
       set session_id      = excluded.session_id,
           auth_session_id = excluded.auth_session_id,
           claimed_at      = now(),
           last_seen_at    = now()
     where s.last_seen_at < now() - public.session_ttl()
    returning s.session_id into v_granted;

    if v_granted is null then
        raise exception 'ACCOUNT_ALREADY_ONLINE';
    end if;

    return v_granted;
end;
$$;

create or replace function public.release_session()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
    delete from public.active_sessions
     where user_id = auth.uid()
       and auth_session_id is not distinct from public.current_auth_session_id();

    return found;
end;
$$;

create or replace function public.release_session_for(p_user_id uuid, p_auth_session_id text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
    delete from public.active_sessions
     where user_id = p_user_id
       and auth_session_id is not distinct from p_auth_session_id;

    return found;
end;
$$;

-- Housekeeping only: an expired lease already reads as offline everywhere, so this merely keeps
-- the table from accumulating dead rows. Nothing depends on it running. Returns the rows removed.
create or replace function public.reconcile_presence()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
    v_removed integer;
begin
    delete from public.active_sessions
     where last_seen_at < now() - public.session_ttl();

    get diagnostics v_removed = row_count;
    return v_removed;
end;
$$;

create or replace function public.soft_delete_own_profile()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
    -- TODO: remove the user from friend lists once that feature exists (no friends/amis table
    -- exists yet in this project), e.g.:
    -- delete from public.friends where user_id = auth.uid() or friend_id = auth.uid();

    -- Ending the lease is what takes the account offline; there is no flag left to clear.
    delete from public.active_sessions where user_id = auth.uid();

    update public.profiles
    set username = '[supprimé]',
        is_deleted = true
    where id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- Replace the column with a computed field
-- ---------------------------------------------------------------------------

drop view if exists public.profiles_presence;

alter table public.profiles drop column if exists is_online;

-- PostgREST exposes a function taking the table's row type as a column of that table: it is
-- selected by name (`select=id,username,is_online`), never by `*`. In SQL, `p.is_online` resolves
-- to it through Postgres' attribute notation, so a query written against the old column still
-- reads correctly. The column has to be gone first - PostgREST prefers a real column of the same
-- name.
--
-- security definer because active_sessions is closed to clients (0003): it reveals one boolean
-- per profile, and every profile is already readable by any authenticated user, so being callable
-- directly as an RPC exposes nothing the select does not.
create or replace function public.is_online(p public.profiles)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select exists (
        select 1
          from public.active_sessions s
         where s.user_id = p.id
           and s.last_seen_at >= now() - public.session_ttl()
    );
$$;

-- Same reasoning as in 0003: revoking from anon/authenticated alone leaves the PUBLIC default.
revoke execute on function public.is_online(public.profiles) from public, anon, authenticated;
grant execute on function public.is_online(public.profiles) to authenticated, service_role;

-- PostgREST caches the schema; without this the computed field is unknown until the next reload.
notify pgrst, 'reload schema';
