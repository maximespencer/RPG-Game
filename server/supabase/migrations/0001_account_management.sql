-- Run manually in the Supabase SQL editor once the project exists.

create table if not exists public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    username text not null,
    avatar text not null,
    is_online boolean not null default false,
    session_id uuid,
    is_deleted boolean not null default false,
    created_at timestamptz not null default now()
);

-- Partial index instead of a plain unique constraint: a username released by
-- soft_delete_own_profile() must not block a second deleted account from
-- also getting the "[supprimé]" placeholder.
create unique index if not exists profiles_username_active_unique_idx
    on public.profiles (username)
    where not is_deleted;

alter table public.profiles enable row level security;

create policy "Profiles are readable by authenticated users"
    on public.profiles for select
    to authenticated
    using (true);

create policy "Users can insert their own profile"
    on public.profiles for insert
    to authenticated
    with check (auth.uid() = id);

create policy "Users can update their own profile"
    on public.profiles for update
    to authenticated
    using (auth.uid() = id)
    with check (auth.uid() = id);

-- No handle_new_user() trigger on auth.users: username and avatar come from
-- the same signup form and aren't available yet when that row is created, so
-- the client inserts its own profiles row right after signUp() succeeds.

create or replace function public.check_username_available(p_username text)
returns boolean
language sql
security definer
set search_path = public
as $$
    select not exists (
        select 1 from public.profiles where username = p_username and not is_deleted
    );
$$;

grant execute on function public.check_username_available(text) to anon, authenticated;

-- auth.users isn't selectable by anon/authenticated; this SECURITY DEFINER
-- function only ever exposes an existence boolean.
create or replace function public.check_email_available(p_email text)
returns boolean
language sql
security definer
set search_path = public, auth
as $$
    select not exists (
        select 1 from auth.users where email = p_email
    );
$$;

grant execute on function public.check_email_available(text) to anon, authenticated;

-- signInWithPassword() requires an email. This resolves a username to its
-- email; if the identifier is already an email, or nothing matches, it is
-- returned unchanged so signInWithPassword() fails generically (never
-- distinguishing "unknown username" from "wrong password").
create or replace function public.resolve_login_email(p_identifier text)
returns text
language plpgsql
security definer
set search_path = public, auth
as $$
declare
    v_email text;
begin
    if p_identifier like '%@%' then
        return p_identifier;
    end if;

    select u.email into v_email
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.username = p_identifier and not p.is_deleted;

    return coalesce(v_email, p_identifier);
end;
$$;

grant execute on function public.resolve_login_email(text) to anon, authenticated;

-- Supabase Auth has no notion of "already signed in elsewhere", so this is
-- called by the client right after signInWithPassword() succeeds. If
-- is_online is already true it raises; the client must then call signOut()
-- immediately and show the dedicated message.
create or replace function public.claim_session()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
    v_new_session_id uuid := gen_random_uuid();
    v_already_online boolean;
begin
    select is_online into v_already_online
    from public.profiles
    where id = auth.uid()
    for update;

    if v_already_online then
        raise exception 'ACCOUNT_ALREADY_ONLINE';
    end if;

    update public.profiles
    set is_online = true, session_id = v_new_session_id
    where id = auth.uid();

    return v_new_session_id;
end;
$$;

grant execute on function public.claim_session() to authenticated;

create or replace function public.release_session()
returns void
language sql
security definer
set search_path = public
as $$
    update public.profiles
    set is_online = false, session_id = null
    where id = auth.uid();
$$;

grant execute on function public.release_session() to authenticated;

-- Anonymizes the profile row. Permanently deleting the auth.users row (to
-- free the email) needs the service_role key and happens server-side in
-- server/app/modules/auth, not here.
create or replace function public.soft_delete_own_profile()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
    -- TODO: remove the user from friend lists once that feature exists (no
    -- friends/amis table exists yet in this project), e.g.:
    -- delete from public.friends where user_id = auth.uid() or friend_id = auth.uid();

    update public.profiles
    set username = '[supprimé]',
        is_online = false,
        session_id = null,
        is_deleted = true
    where id = auth.uid();
end;
$$;

grant execute on function public.soft_delete_own_profile() to authenticated;
