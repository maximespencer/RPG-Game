-- Run manually in the Supabase SQL editor, after 0008_user_game_statistics.sql.
--
-- SRS 3.4.1.2: the predefined account avatars may not show a playable character. Accounts used to
-- pick from the same 12 images as the character form ('assets/images/avatarN.webp'); they now pick
-- from their own set ('assets/profile-avatars/profileN.webp', see common/enums/profile-avatar.enum.ts).
-- Existing accounts keep the same slot number. An uploaded/captured photo (custom_avatar_path) is
-- untouched: it already replaces this column wherever an avatar is shown.

update public.profiles
set avatar = regexp_replace(avatar, '^assets/images/avatar(\d+)\.webp$', 'assets/profile-avatars/profile\1.webp')
where avatar ~ '^assets/images/avatar\d+\.webp$';
