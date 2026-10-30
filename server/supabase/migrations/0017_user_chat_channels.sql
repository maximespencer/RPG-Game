-- User-created public channels. All access remains server-owned through the service role.
alter table public.chat_channels
    add constraint chat_channels_created_by_fkey
    foreign key (created_by) references public.profiles(id) on delete cascade;

alter table public.chat_channel_members
    add constraint chat_channel_members_user_id_fkey
    foreign key (user_id) references public.profiles(id) on delete cascade;

alter table public.chat_channels
    add constraint chat_channels_user_shape check (
        kind <> 'user'
        or (created_by is not null and name is not null and char_length(btrim(name)) between 1 and 50)
    );

create index if not exists chat_channel_members_user_id_idx
    on public.chat_channel_members(user_id, joined_at desc);

-- Channel names are globally unique for user-created channels, ignoring case
-- and surrounding whitespace. Application code also normalizes inner spaces.
create unique index if not exists chat_channels_user_name_idx
    on public.chat_channels(lower(btrim(name))) where kind = 'user';
