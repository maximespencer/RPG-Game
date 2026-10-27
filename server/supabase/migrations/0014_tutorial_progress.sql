-- Run manually in the Supabase SQL editor, after 0012_equipped_cosmetics.sql: the grant below
-- includes its name_color column (0011_session_status.sql is unrelated and may run in any order).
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
-- comment on why this exists at all: RLS governs rows, not columns). Must stay a superset of
-- 0012_equipped_cosmetics.sql's set, or running this drops the name_color grant.
revoke update on public.profiles from authenticated;
grant update (username, avatar, custom_avatar_path, theme, language, name_color, tutorial_step, tutorial_completed)
    on public.profiles to authenticated;
