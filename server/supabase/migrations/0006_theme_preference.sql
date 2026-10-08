-- Run manually in the Supabase SQL editor, after 0005_custom_avatar_upload.sql
-- and 0005_case_insensitive_usernames.sql.
-- Adds the user's visual theme preference to the shared profile row so it
-- follows the account across clients (light and, later, heavy) rather than
-- living only on one device. See docs/supabase-architecture.md.

alter table public.profiles
    add column if not exists theme text not null default 'dark';

alter table public.profiles
    drop constraint if exists profiles_theme_check;

alter table public.profiles
    add constraint profiles_theme_check check (theme in ('dark', 'light'));

-- Column-level grants don't merge — re-issue the whole set (see 0002's
-- comment on why this exists at all: RLS governs rows, not columns).
revoke update on public.profiles from authenticated;
grant update (username, avatar, custom_avatar_path, theme) on public.profiles to authenticated;
