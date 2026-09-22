-- Run manually in the Supabase SQL editor, after 0002_tighten_profile_and_rpc_grants.sql.
-- Replaces the is_online latch with an expiring, fenced session lease (see docs/auth_issues.md).
--
-- The defect this fixes is structural, not incidental: a boolean can only be cleared by code
-- that runs, and a brutal kill is exactly the case where no code runs. An expiry is *inferred
-- from the absence of renewal*, so no surviving process is needed for a session to end - which
-- is the only property that survives `kill -9` on either side.
--
-- Deliberately preserves the existing RPC surface (claim_session() with no arguments returning
-- uuid, release_session() with no arguments, the ACCOUNT_ALREADY_ONLINE / PROFILE_UNAVAILABLE
-- error messages, and profiles.is_online) so the Flutter client on
-- feature/11-account-and-auth-light-client keeps working without a single Dart change.

-- ---------------------------------------------------------------------------
-- The lease
-- ---------------------------------------------------------------------------

create table if not exists public.active_sessions (
    -- Primary key, not a unique index: "at most one live session per account" is the entire
    -- reason this table exists, so it is the table's identity rather than a rule about it.
    -- Two simultaneous sessions for one account become structurally unrepresentable.
    user_id         uuid primary key references auth.users (id) on delete cascade,

    -- Our own generation counter, returned to the claimer.
    session_id      uuid        not null,

    -- The GoTrue `session_id` claim: one value per *login* (per device), stable across token
    -- refreshes, and already present in every access token. Using it as the fencing token is
    -- what lets release/touch identify "this client" rather than merely "this account" without
    -- any client having to pass an extra argument - which is what keeps the light client's
    -- zero-argument release_session() call both unchanged and, for the first time, safe.
    auth_session_id text,

    claimed_at      timestamptz not null default now(),
    last_seen_at    timestamptz not null default now()
);

alter table public.active_sessions enable row level security;

-- create policy has no "or replace": dropping first lets this file be re-run on a database that
-- already has it, like every other statement here.
drop policy if exists "Active sessions are readable by authenticated users" on public.active_sessions;
create policy "Active sessions are readable by authenticated users"
    on public.active_sessions for select
    to authenticated
    using (true);

-- Same reasoning as 0002: RLS governs rows, never columns or verbs. Without this, a direct
-- PostgREST call could delete another client's lease or forge last_seen_at, defeating every
-- guarantee below. Every write goes through the SECURITY DEFINER functions.
--
-- The column list matters as much as the verb: session_id and auth_session_id are capability
-- tokens. Anyone who can read another user's auth_session_id can forge a release for it, so the
-- presence view is given exactly the two columns it needs to compute a green dot and no more.
revoke all on public.active_sessions from public, anon, authenticated;
grant select (user_id, last_seen_at) on public.active_sessions to authenticated;

-- Single source of truth for the TTL. claim, touch, reconcile and the presence view must never
-- disagree about what "expired" means, or a lease can be dead for one and alive for another.
--
-- Never lower this on its own: it has to absorb several missed heartbeats, or a GC pause or a
-- slow round trip evicts a client that is perfectly alive. Keep it at 3-4x
-- SESSION_HEARTBEAT_INTERVAL_MS (currently 2 s, so 8 s is 4x).
--
-- Note what this value does *not* govern. When a client is killed, the OS closes its TCP socket
-- and the gateway releases the lease within its grace period; when the machine loses power, how
-- fast anyone notices is socket.io's ping timeout, and the gateway keeps renewing the lease until
-- then. This TTL is what takes over when the *gateway* stops renewing - it died, or lost the
-- database - which is the one case no process is left to handle.
create or replace function public.session_ttl()
returns interval
language sql
immutable
as $$ select interval '8 seconds' $$;

-- NULL when the access token predates GoTrue's session_id claim. `is not distinct from`
-- comparisons below then degrade to "any session of this account", i.e. exactly today's
-- behaviour, instead of failing shut.
create or replace function public.current_auth_session_id()
returns text
language sql
stable
as $$ select nullif(auth.jwt() ->> 'session_id', '') $$;

-- ---------------------------------------------------------------------------
-- Claim / renew / release
-- ---------------------------------------------------------------------------

-- Atomic in a single statement. On conflict the second transaction blocks on the row lock,
-- then re-reads the *updated* row and re-evaluates the WHERE (READ COMMITTED / EvalPlanQual),
-- so it sees last_seen_at = now() and matches zero rows. Exactly one of N concurrent claimers
-- can win, with no select-for-update and no advisory lock.
--
-- Signature and error messages are unchanged on purpose: the light client matches
-- error.message against these exact strings, and an added parameter - even one with a default -
-- would create a second overload and make PostgREST's zero-argument lookup ambiguous (PGRST203).
--
-- The *argument* signature is what is unchanged. The return type is not, on every deployment:
-- 0001 declares `returns uuid`, but a database that has had session_id taken out of profiles
-- carries a `returns void` claim_session instead, and create-or-replace cannot change a return
-- type (42P13). Dropping first covers both, and costs nothing here: the drop takes the grants
-- with it and the grants section at the end of this file puts them back.
drop function if exists public.claim_session();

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

    -- The previous version read is_online into a variable that stayed NULL when the profile row
    -- was missing, passed the guard, updated nothing, and still handed back a session id the
    -- caller then believed in. Fail loudly instead.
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

    -- is_online is now a *projection* of the lease, kept for the clients that read it. It is
    -- never again the authority for admission, so a stale `true` can no longer lock anyone out.
    update public.profiles set is_online = true where id = v_uid;

    return v_granted;
end;
$$;

-- How long the current holder's lease still has to run, so a client refused after its own crash
-- can say "reessayez dans 31 s" instead of showing a dead end.
create or replace function public.session_retry_after()
returns integer
language sql
stable
security definer
set search_path = public
as $$
    select greatest(1, ceil(extract(epoch from (last_seen_at + public.session_ttl() - now()))))::int
      from public.active_sessions
     where user_id = auth.uid();
$$;

-- Returns false when this client is no longer the live session: superseded by another device,
-- or expired while unreachable. Either way the caller must sign itself out.
--
-- The last_seen_at guard makes expiry final: a client gone longer than the TTL cannot resurrect
-- its lease even if nobody claimed the slot meanwhile, so both sides reach the same verdict
-- without having to communicate.
create or replace function public.touch_session()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
    update public.active_sessions
       set last_seen_at = now()
     where user_id = auth.uid()
       and auth_session_id is not distinct from public.current_auth_session_id()
       and last_seen_at >= now() - public.session_ttl();

    return found;
end;
$$;

-- Return type changes from void to boolean, which create-or-replace cannot do.
drop function if exists public.release_session();

-- Fenced, unlike the previous version: `update ... where id = auth.uid()` let a stale client
-- free the session of the client that had legitimately taken over (constraint 7). Scoping the
-- delete to the caller's own login makes that a zero-row no-op instead.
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

    if found then
        update public.profiles set is_online = false where id = auth.uid();
    end if;

    return found;
end;
$$;

-- ---------------------------------------------------------------------------
-- Server-side (service_role only)
-- ---------------------------------------------------------------------------

-- Renews every live socket's lease in one round trip and returns the user ids whose renewal was
-- refused - superseded elsewhere, or already expired. The gateway disconnects exactly those.
-- One statement per tick regardless of how many players are connected.
create or replace function public.touch_sessions(p_sessions jsonb)
returns setof uuid
language plpgsql
security definer
set search_path = public
as $$
begin
    return query
    with claimed as (
        select (e.value ->> 'userId')::uuid as user_id,
               e.value ->> 'authSessionId'  as auth_session_id
          from jsonb_array_elements(coalesce(p_sessions, '[]'::jsonb)) as e(value)
    ),
    renewed as (
        update public.active_sessions s
           set last_seen_at = now()
          from claimed c
         where s.user_id = c.user_id
           and s.auth_session_id is not distinct from c.auth_session_id
           and s.last_seen_at >= now() - public.session_ttl()
        returning s.user_id
    )
    select c.user_id
      from claimed c
     where not exists (select 1 from renewed r where r.user_id = c.user_id);
end;
$$;

-- Asked when a socket identifies itself. A valid JWT is not enough: a client evicted by a
-- takeover keeps a working token until it expires, and Supabase cannot revoke one device's token
-- without revoking every device's. The lease, not the token, says who currently speaks for the
-- account. Lives here rather than in TypeScript so the TTL has exactly one definition.
create or replace function public.is_current_session(p_user_id uuid, p_auth_session_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select exists (
        select 1
          from public.active_sessions
         where user_id = p_user_id
           and auth_session_id is not distinct from p_auth_session_id
           and last_seen_at >= now() - public.session_ttl()
    );
$$;

-- The socket-disconnect release. Fenced by the same login token the client would use, so a
-- delayed grace timer firing after someone else claimed the account is a no-op.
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

    if found then
        update public.profiles set is_online = false where id = p_user_id;
    end if;

    return found;
end;
$$;

-- Drops expired leases and clears the is_online projection left behind by them. Correctness
-- never depends on this running: claim_session() decides admission from the lease alone, and
-- overwrites a user's expired row in place. This only keeps the green dot honest after the
-- server itself was killed, which is precisely when nothing else is left to run.
create or replace function public.reconcile_presence()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
    v_cleared integer;
begin
    delete from public.active_sessions
     where last_seen_at < now() - public.session_ttl();

    update public.profiles p
       set is_online = false
     where p.is_online
       and not exists (select 1 from public.active_sessions s where s.user_id = p.id);

    get diagnostics v_cleared = row_count;
    return v_cleared;
end;
$$;

-- ---------------------------------------------------------------------------
-- Presence, derived
-- ---------------------------------------------------------------------------

-- Cannot go stale, because there is no stored value to get out of sync. security_invoker keeps
-- the caller's RLS on profiles instead of running with the view owner's rights.
create or replace view public.profiles_presence
with (security_invoker = true) as
select p.id,
       p.username,
       p.avatar,
       p.is_deleted,
       (s.user_id is not null and s.last_seen_at >= now() - public.session_ttl()) as is_online
  from public.profiles p
  left join public.active_sessions s on s.user_id = p.id;

grant select on public.profiles_presence to authenticated;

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

    delete from public.active_sessions where user_id = auth.uid();

    -- profiles.session_id is deliberately not touched: the lease replaced it, nothing reads it
    -- any more, and it is already gone from deployments that ran the session_id removal. A
    -- plpgsql body is only name-resolved when it runs, so naming a dropped column here would
    -- create cleanly and then fail at account-deletion time, on the one path nobody exercises.
    update public.profiles
    set username = '[supprimé]',
        is_online = false,
        is_deleted = true
    where id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
--
-- Revoking from anon and authenticated is NOT enough, and 0002 understates this: Postgres grants
-- EXECUTE on every new function to PUBLIC, and both roles inherit it from there. Taking it away
-- from the named roles while PUBLIC still holds it leaves the function callable by everyone.
-- Revoke from PUBLIC first, then grant back to exactly the roles that should have it. Note that
-- a dropped-and-recreated function (release_session below) comes back with the default PUBLIC
-- grant, so this has to run after every definition, not once at the top.
-- ---------------------------------------------------------------------------

revoke execute on function public.claim_session(),
                          public.touch_session(),
                          public.release_session(),
                          public.session_retry_after(),
                          public.current_auth_session_id(),
                          public.session_ttl(),
                          public.soft_delete_own_profile()
    from public, anon;

grant execute on function public.claim_session()           to authenticated;
grant execute on function public.touch_session()           to authenticated;
grant execute on function public.release_session()         to authenticated;
grant execute on function public.session_retry_after()     to authenticated;
grant execute on function public.current_auth_session_id() to authenticated;
grant execute on function public.session_ttl()             to authenticated;
grant execute on function public.soft_delete_own_profile() to authenticated;

-- Server-only. These take the account as a parameter instead of reading auth.uid(), so an
-- end-user able to call them could renew or release any account at will - the one place in this
-- migration where a missing revoke is a privilege escalation rather than a no-op.
revoke execute on function public.touch_sessions(jsonb),
                          public.release_session_for(uuid, text),
                          public.is_current_session(uuid, text),
                          public.reconcile_presence()
    from public, anon, authenticated;

grant execute on function public.touch_sessions(jsonb),
                         public.release_session_for(uuid, text),
                         public.is_current_session(uuid, text),
                         public.reconcile_presence()
    to service_role;

-- Optional, if pg_cron is enabled on the project. Backstop for the one case the gateway cannot
-- cover - the gateway itself being killed - so the green dots go out on their own too.
-- select cron.schedule('reconcile-presence', '* * * * *', $$select public.reconcile_presence()$$);

-- Note: nothing in this file reads or writes profiles.session_id any more, so it applies the
-- same either way - to a database still carrying the column from 0001, and to one where the
-- session_id removal already took it out. Dropping the column, where it is still there, is left
-- to the chore/drop-session-id branch.
