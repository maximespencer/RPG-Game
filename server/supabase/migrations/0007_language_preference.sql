-- Run manually in the Supabase SQL editor, after 0006_theme_preference.sql.
-- Adds the user's language preference to the shared profile row, mirroring
-- 0006's theme column: it follows the account across clients once signed
-- in, while each client falls back to a device-local choice before login
-- (there is no account yet to read from at that point). See
-- docs/supabase-architecture.md.

alter table public.profiles
    add column if not exists language text not null default 'fr';

alter table public.profiles
    drop constraint if exists profiles_language_check;

alter table public.profiles
    add constraint profiles_language_check check (language in ('fr', 'en'));

-- Column-level grants don't merge — re-issue the whole set (see 0002's
-- comment on why this exists at all: RLS governs rows, not columns).
revoke update on public.profiles from authenticated;
grant update (username, avatar, custom_avatar_path, theme, language) on public.profiles to authenticated;
