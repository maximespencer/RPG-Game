-- Server-owned chat persistence. Clients never access these tables directly.
create table if not exists public.chat_channels (
    id text primary key,
    kind text not null check (kind in ('general', 'game', 'user')),
    name text,
    created_by uuid,
    created_at timestamptz not null default now(),
    constraint chat_channels_general_shape check (
        (id = 'general' and kind = 'general' and created_by is null)
        or (id <> 'general' and kind <> 'general')
    )
);

create table if not exists public.chat_channel_members (
    channel_id text not null references public.chat_channels(id) on delete cascade,
    user_id uuid not null,
    joined_at timestamptz not null default now(),
    primary key (channel_id, user_id)
);

create table if not exists public.chat_messages (
    id bigint generated always as identity primary key,
    channel_id text not null references public.chat_channels(id) on delete cascade,
    -- The message survives account deletion, but its link to personal data is cleared.
    sender_id uuid references public.profiles(id) on delete set null,
    content text not null check (char_length(content) between 1 and 200),
    created_at timestamptz not null default now()
);

create index if not exists chat_messages_channel_id_id_idx
    on public.chat_messages(channel_id, id desc);
create index if not exists chat_messages_sender_id_idx
    on public.chat_messages(sender_id) where sender_id is not null;

insert into public.chat_channels(id, kind, name)
values ('general', 'general', 'Général')
on conflict (id) do nothing;

alter table public.chat_channels enable row level security;
alter table public.chat_channel_members enable row level security;
alter table public.chat_messages enable row level security;

revoke all on public.chat_channels from anon, authenticated;
revoke all on public.chat_channel_members from anon, authenticated;
revoke all on public.chat_messages from anon, authenticated;
