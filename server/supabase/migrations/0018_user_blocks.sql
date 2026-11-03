-- Apply manually after 0017. Block intervals retain chat visibility across reconnect/unblock.
begin;
create table public.user_blocks (
    id uuid primary key default gen_random_uuid(),
    blocker_id uuid not null references public.profiles(id) on delete cascade,
    blocked_id uuid not null references public.profiles(id) on delete cascade,
    created_at timestamptz not null default clock_timestamp(),
    ended_at timestamptz,
    check (blocker_id <> blocked_id),
    check (ended_at is null or ended_at >= created_at)
);
create unique index user_blocks_active_pair_idx on public.user_blocks(blocker_id, blocked_id) where ended_at is null;
create index user_blocks_recipient_idx on public.user_blocks(blocked_id, blocker_id);
alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from public, anon, authenticated;
grant all on public.user_blocks to service_role;

-- Both operations lock the unordered pair, preventing a concurrent request/accept
-- from recreating a friendship while a block is committed.
create function public.guard_blocked_friendship() returns trigger
language plpgsql set search_path = '' as $$
begin
    perform pg_advisory_xact_lock(hashtextextended(least(new.requester_id, new.addressee_id)::text || greatest(new.requester_id, new.addressee_id)::text, 0));
    if exists (select 1 from public.user_blocks b where b.ended_at is null and
        ((b.blocker_id = new.requester_id and b.blocked_id = new.addressee_id) or
         (b.blocker_id = new.addressee_id and b.blocked_id = new.requester_id))) then
        raise exception 'USER_BLOCKED' using errcode = 'P0001';
    end if;
    return new;
end $$;
create trigger friendships_block_guard before insert or update on public.friendships
for each row execute function public.guard_blocked_friendship();

create function public.block_user(p_blocker_id uuid, p_blocked_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
    if p_blocker_id = p_blocked_id then raise exception 'SELF_BLOCK'; end if;
    perform pg_advisory_xact_lock(hashtextextended(least(p_blocker_id, p_blocked_id)::text || greatest(p_blocker_id, p_blocked_id)::text, 0));
    if not exists (select 1 from public.profiles where id = p_blocked_id and not is_deleted) then
        raise exception 'TARGET_NOT_FOUND';
    end if;
    insert into public.user_blocks(blocker_id, blocked_id) values(p_blocker_id, p_blocked_id)
        on conflict (blocker_id, blocked_id) where ended_at is null do nothing;
    delete from public.friendships where
        (requester_id = p_blocker_id and addressee_id = p_blocked_id) or
        (requester_id = p_blocked_id and addressee_id = p_blocker_id);
end $$;

create function public.unblock_user(p_blocker_id uuid, p_blocked_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
    perform pg_advisory_xact_lock(hashtextextended(least(p_blocker_id, p_blocked_id)::text || greatest(p_blocker_id, p_blocked_id)::text, 0));
    update public.user_blocks set ended_at = clock_timestamp()
    where blocker_id = p_blocker_id and blocked_id = p_blocked_id and ended_at is null;
end $$;

-- Use the same database clock for message and block interval boundaries.
alter table public.chat_messages alter column created_at set default clock_timestamp();

-- Filter before LIMIT so hidden messages do not break history pagination.
-- Return the table type so PostgREST preserves its sender-profile relationship.
create function public.visible_chat_messages(p_user_id uuid, p_channel_id text, p_before_id bigint default null)
returns setof public.chat_messages language sql stable set search_path = '' as $$
    select m.* from public.chat_messages m
    where m.channel_id = p_channel_id and (p_before_id is null or m.id < p_before_id)
    and not exists (
        select 1 from public.user_blocks b where
        ((b.blocker_id = p_user_id and b.blocked_id = m.sender_id) or
         (b.blocked_id = p_user_id and b.blocker_id = m.sender_id))
        and m.created_at >= b.created_at and (b.ended_at is null or m.created_at < b.ended_at)
    ) order by m.id desc limit 101;
$$;

-- Preserve all existing account-deletion work and close intervals on soft deletion.
create function public.close_deleted_profile_blocks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    if new.is_deleted and not old.is_deleted then
        update public.user_blocks set ended_at = clock_timestamp()
        where ended_at is null and (blocker_id = new.id or blocked_id = new.id);
    end if;
    return new;
end $$;
create trigger profiles_close_blocks after update of is_deleted on public.profiles
for each row execute function public.close_deleted_profile_blocks();
revoke all on function public.guard_blocked_friendship(), public.block_user(uuid, uuid), public.unblock_user(uuid, uuid), public.visible_chat_messages(uuid, text, bigint), public.close_deleted_profile_blocks() from public, anon, authenticated;
grant execute on function public.block_user(uuid, uuid), public.unblock_user(uuid, uuid), public.visible_chat_messages(uuid, text, bigint) to service_role;
notify pgrst, 'reload schema';
commit;
