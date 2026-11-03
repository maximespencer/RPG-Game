-- Apply after 0018. Chat masking follows current blocks; unblocking restores history.
begin;
create or replace function public.visible_chat_messages(p_user_id uuid, p_channel_id text, p_before_id bigint default null)
returns setof public.chat_messages language sql stable set search_path = '' as $$
    select m.* from public.chat_messages m
    where m.channel_id = p_channel_id and (p_before_id is null or m.id < p_before_id)
    and not exists (
        select 1 from public.user_blocks b where b.ended_at is null and
        ((b.blocker_id = p_user_id and b.blocked_id = m.sender_id) or
         (b.blocked_id = p_user_id and b.blocker_id = m.sender_id))
    ) order by m.id desc limit 101;
$$;
revoke all on function public.visible_chat_messages(uuid, text, bigint) from public, anon, authenticated;
grant execute on function public.visible_chat_messages(uuid, text, bigint) to service_role;
notify pgrst, 'reload schema';
commit;