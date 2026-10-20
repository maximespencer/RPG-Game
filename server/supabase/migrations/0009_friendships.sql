-- Run manually in the Supabase SQL editor, after 0008_user_game_statistics.sql.
--
-- Friendship rows are private server-owned account data. The NestJS service-role
-- client is the only application component allowed to read or mutate this table;
-- user-facing clients receive only their own friendship snapshot through NestJS.

create table public.friendships (
    id uuid primary key default gen_random_uuid(),
    requester_id uuid not null references public.profiles (id) on delete cascade,
    addressee_id uuid not null references public.profiles (id) on delete cascade,
    status text not null default 'pending',
    created_at timestamptz not null default now(),
    responded_at timestamptz,
    constraint friendships_distinct_users_check check (requester_id <> addressee_id),
    constraint friendships_status_check check (status in ('pending', 'accepted')),
    constraint friendships_response_time_check check (
        (status = 'pending' and responded_at is null)
        or (status = 'accepted' and responded_at is not null)
    )
);

-- Expression uniqueness makes the pair unordered. It rejects duplicates in the
-- same direction as well as a crossed request/relationship in the other direction.
create unique index friendships_unique_pair_idx
    on public.friendships (
        least(requester_id, addressee_id),
        greatest(requester_id, addressee_id)
    );

create index friendships_pending_addressee_idx
    on public.friendships (addressee_id, created_at desc)
    where status = 'pending';

create index friendships_requester_status_idx
    on public.friendships (requester_id, status);

create index friendships_addressee_status_idx
    on public.friendships (addressee_id, status);

alter table public.friendships enable row level security;

-- No client policies are intentional: authenticated users must not be able to
-- enumerate another account's relationships through PostgREST. Revoke PUBLIC as
-- well as Supabase's client roles so inherited/default grants cannot reopen it.
revoke all on table public.friendships from public, anon, authenticated;
grant all on table public.friendships to service_role;

-- Supports the server's case-insensitive, partial, active-profile search.
create extension if not exists pg_trgm;

create index if not exists profiles_active_username_trgm_idx
    on public.profiles using gin (lower(username) gin_trgm_ops)
    where not is_deleted;

-- Supabase Realtime uses a publication rather than a table grant. Profile changes
-- invalidate active server-authoritative searches; friendships deliberately stay
-- out of Realtime and are signalled only through the NestJS Socket.IO channel.
-- Guarding membership makes this safe when profiles was enabled in the dashboard.
do $$
begin
    if exists (
        select 1
        from pg_publication
        where pubname = 'supabase_realtime'
    ) and not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = 'profiles'
    ) then
        alter publication supabase_realtime add table public.profiles;
    end if;
end;
$$;

-- Soft deletion keeps the profile row, so remove both pending and accepted
-- relationships explicitly. Hard deletion is handled by the foreign-key cascades.
create or replace function public.soft_delete_own_profile()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_uid uuid := auth.uid();
begin
    delete from public.friendships
    where requester_id = v_uid or addressee_id = v_uid;

    -- Ending the lease is what takes the account offline; is_online is computed.
    delete from public.active_sessions where user_id = v_uid;

    update public.profiles
    set username = '[supprimé]',
        is_deleted = true
    where id = v_uid;
end;
$$;

-- CREATE OR REPLACE normally preserves grants, but spell out the intended
-- privilege boundary because hosted Supabase projects also apply default grants.
revoke execute on function public.soft_delete_own_profile()
    from public, anon, service_role;
grant execute on function public.soft_delete_own_profile()
    to authenticated;

notify pgrst, 'reload schema';
