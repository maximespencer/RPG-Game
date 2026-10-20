-- Run manually in the Supabase SQL editor, after the 0009 migrations.
--
-- A player can leave a game in progress and delete their account before it ends. The server still
-- lists them among the participants, and inserting a statistics row for a profile that no longer
-- exists broke the foreign key, so the whole call failed and nobody in that game got their result.
-- Participants without a profile are now skipped; everyone else is recorded as before.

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
    with existing_participant as (
        -- Locked so an account deleted at this very moment waits for this insert to finish.
        select profile.id as user_id
        from public.profiles as profile
        where profile.id = any(coalesce(p_participant_user_ids, '{}'::uuid[]))
        for key share
    )
    select
        participant.user_id,
        p_game_mode,
        1,
        case when winner.user_id is null then 0 else 1 end,
        p_duration_seconds
    from existing_participant as participant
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

-- create or replace keeps the existing grants; restated so this file is safe to run on its own.
revoke execute on function public.record_completed_game(text, bigint, uuid[], uuid[])
    from public, anon, authenticated;
grant execute on function public.record_completed_game(text, bigint, uuid[], uuid[])
    to service_role;
