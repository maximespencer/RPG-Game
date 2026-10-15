-- Run manually in the Supabase SQL editor, after 0007_language_preference.sql.
-- Stores one aggregate row per user and game mode. Completed games are recorded
-- through the service-role-only RPC below so every participant update happens in
-- one transaction.

create table public.user_game_statistics (
    user_id uuid not null references public.profiles (id) on delete cascade,
    game_mode text not null,
    games_played bigint not null default 0 check (games_played >= 0),
    games_won bigint not null default 0 check (games_won >= 0),
    total_duration_seconds bigint not null default 0 check (total_duration_seconds >= 0),
    primary key (user_id, game_mode),
    constraint user_game_statistics_wins_check check (games_won <= games_played),
    constraint user_game_statistics_mode_check check (game_mode in ('classic', 'ctf'))
);

alter table public.user_game_statistics enable row level security;

create policy "Users can read their own game statistics"
    on public.user_game_statistics for select
    to authenticated
    using ((select auth.uid()) = user_id);

-- Supabase can add default grants for public-schema objects. Keep clients
-- read-only even when they bypass the applications and call PostgREST directly.
revoke all on table public.user_game_statistics from anon, authenticated;
grant select on table public.user_game_statistics to authenticated;

create or replace function public.record_completed_game(
    p_game_mode text,
    p_duration_seconds bigint,
    p_participant_user_ids uuid[],
    p_winner_user_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if p_game_mode is null or p_game_mode not in ('classic', 'ctf') then
        raise exception 'Unsupported game mode: %', p_game_mode
            using errcode = '22023';
    end if;

    if p_duration_seconds is null or p_duration_seconds < 0 then
        raise exception 'Game duration must be a non-negative number of seconds'
            using errcode = '22023';
    end if;

    if array_position(p_participant_user_ids, null) is not null
        or array_position(p_winner_user_ids, null) is not null then
        raise exception 'Participant and winner IDs cannot contain null values'
            using errcode = '22023';
    end if;

    if exists (
        select 1
        from unnest(coalesce(p_winner_user_ids, '{}'::uuid[])) as winner(user_id)
        where not exists (
            select 1
            from unnest(coalesce(p_participant_user_ids, '{}'::uuid[])) as participant(user_id)
            where participant.user_id = winner.user_id
        )
    ) then
        raise exception 'Every winner must also be a participant'
            using errcode = '22023';
    end if;

    insert into public.user_game_statistics (
        user_id,
        game_mode,
        games_played,
        games_won,
        total_duration_seconds
    )
    select
        participant.user_id,
        p_game_mode,
        1,
        case when winner.user_id is null then 0 else 1 end,
        p_duration_seconds
    from (
        select distinct user_id
        from unnest(coalesce(p_participant_user_ids, '{}'::uuid[])) as participant(user_id)
    ) as participant
    left join (
        select distinct user_id
        from unnest(coalesce(p_winner_user_ids, '{}'::uuid[])) as winner(user_id)
    ) as winner using (user_id)
    on conflict (user_id, game_mode) do update
    set games_played = public.user_game_statistics.games_played + 1,
        games_won = public.user_game_statistics.games_won + excluded.games_won,
        total_duration_seconds = public.user_game_statistics.total_duration_seconds + excluded.total_duration_seconds;
end;
$$;

-- PostgreSQL grants function execution to PUBLIC by default, and hosted
-- Supabase projects may also grant it directly to anon/authenticated.
revoke execute on function public.record_completed_game(text, bigint, uuid[], uuid[])
    from public, anon, authenticated;
grant execute on function public.record_completed_game(text, bigint, uuid[], uuid[])
    to service_role;
