-- Run manually in the Supabase SQL editor, after 0012_wallet_and_purchases.sql.
--
-- Equipping boutique items. Like the theme and the language, the clients write the profile row
-- themselves: the predefined avatar (avatar) and the username color (name_color, the id of a
-- name-color item, null for the default color). What they may write is enforced here, so a direct
-- PostgREST call cannot equip an item the account has not bought.

alter table public.profiles
    add column if not exists name_color text;

-- The profile values that belong to a boutique item. Must list the same items as
-- EXCLUSIVE_PROFILE_AVATARS and NAME_COLOR_ITEM_IDS in common/constants/boutique.const.ts: add a
-- row here whenever an item is added there.
create table if not exists public.boutique_restricted_values (
    column_name text not null check (column_name in ('avatar', 'name_color')),
    value text not null,
    item_id text not null,
    primary key (column_name, value)
);

alter table public.boutique_restricted_values enable row level security;
revoke all on table public.boutique_restricted_values from anon, authenticated;

insert into public.boutique_restricted_values (column_name, value, item_id) values
    ('avatar', 'assets/profile-avatars/profile13.webp', 'profile-avatar-golden'),
    ('avatar', 'assets/profile-avatars/profile14.webp', 'profile-avatar-crimson'),
    ('avatar', 'assets/profile-avatars/profile15.webp', 'profile-avatar-azure'),
    ('avatar', 'assets/profile-avatars/profile16.webp', 'profile-avatar-silver'),
    ('name_color', 'name-color-gold', 'name-color-gold'),
    ('name_color', 'name-color-pink', 'name-color-pink'),
    ('name_color', 'name-color-cyan', 'name-color-cyan'),
    ('name_color', 'name-color-mint', 'name-color-mint')
on conflict (column_name, value) do update set item_id = excluded.item_id;

-- Raises ITEM_NOT_OWNED for an exclusive avatar or a color the account has not bought, and
-- UNKNOWN_NAME_COLOR for a color the boutique does not sell. A value kept unchanged is not checked
-- again, so an account keeps what it already wears.
create or replace function public.enforce_owned_cosmetics()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_item_id text;
begin
    if tg_op = 'INSERT' or new.avatar is distinct from old.avatar then
        select restricted.item_id into v_item_id
        from public.boutique_restricted_values as restricted
        where restricted.column_name = 'avatar' and restricted.value = new.avatar;

        if v_item_id is not null and not exists (
            select 1 from public.user_owned_items as owned
            where owned.user_id = new.id and owned.item_id = v_item_id
        ) then
            raise exception 'ITEM_NOT_OWNED';
        end if;
    end if;

    if new.name_color is not null and (tg_op = 'INSERT' or new.name_color is distinct from old.name_color) then
        select restricted.item_id into v_item_id
        from public.boutique_restricted_values as restricted
        where restricted.column_name = 'name_color' and restricted.value = new.name_color;

        if v_item_id is null then
            raise exception 'UNKNOWN_NAME_COLOR';
        end if;

        if not exists (
            select 1 from public.user_owned_items as owned
            where owned.user_id = new.id and owned.item_id = v_item_id
        ) then
            raise exception 'ITEM_NOT_OWNED';
        end if;
    end if;

    return new;
end;
$$;

revoke execute on function public.enforce_owned_cosmetics() from public, anon, authenticated;

drop trigger if exists profiles_enforce_owned_cosmetics on public.profiles;
create trigger profiles_enforce_owned_cosmetics
    before insert or update of avatar, name_color on public.profiles
    for each row execute function public.enforce_owned_cosmetics();

-- Column-level grants don't merge — re-issue the whole set (see 0002).
revoke update on public.profiles from authenticated;
grant update (username, avatar, custom_avatar_path, theme, language, name_color) on public.profiles to authenticated;
