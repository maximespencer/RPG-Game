-- Run manually in the Supabase SQL editor, after 0010_record_completed_game_skip_deleted_accounts.sql
-- (and 0011_session_status.sql if it has already been run; this does not depend on it).
-- Adds the light client tutorial's progress (SRS 3.10.1) to the shared profile row so it
-- follows the account across logouts and devices rather than living only on one phone.
-- See docs/superpowers/specs/2026-10-25-light-client-tutorial-design.md.

-- tutorial_step      - id of the step last shown ('welcome', 'shop', ...); NULL = never started.
--                      An id rather than an index, so reordering steps never resumes on the wrong one.
-- tutorial_completed - the player reached the last step and finished it.
alter table public.profiles
    add column if not exists tutorial_step text,
    add column if not exists tutorial_completed boolean not null default false;

-- Column-level grants don't merge — re-issue the whole set (see 0002's
-- comment on why this exists at all: RLS governs rows, not columns).
revoke update on public.profiles from authenticated;
grant update (username, avatar, custom_avatar_path, theme, language, tutorial_step, tutorial_completed)
    on public.profiles to authenticated;
