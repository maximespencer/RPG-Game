-- Run manually in the Supabase SQL editor, after 0004_is_online_computed_field.sql.
--
-- Makes usernames unique and looked up case-insensitively, and ignores whitespace around them.
--
-- Before this, every username comparison was a plain `=`: "John", "john" and "john " were three
-- different accounts, check_username_available() said each of them was free, and logging in as
-- "JOHN" or with a pasted trailing space failed with "wrong password". The heavy client now trims
-- and rejects inner whitespace before it gets here; this file makes the database agree, so an
-- older client or a direct API call can't reintroduce look-alike accounts.
--
-- Casing is still stored as typed (it's what other players see); only comparisons ignore it.
--
-- PRE-CHECK: the unique index below fails if active accounts already differ only by case or by
-- surrounding whitespace. List them first and rename one of each pair:
--
--   select lower(btrim(username)) as normalized, array_agg(username) as clashing
--   from public.profiles
--   where not is_deleted
--   group by lower(btrim(username))
--   having count(*) > 1;

-- Existing names with stray surrounding whitespace are trimmed in place (a no-op for most rows).
update public.profiles
set username = btrim(username)
where username <> btrim(username)
  and not is_deleted;

drop index if exists public.profiles_username_active_unique_idx;

create unique index if not exists profiles_username_active_ci_unique_idx
    on public.profiles (lower(username))
    where not is_deleted;

-- NOT VALID: enforced for every insert/update from now on without re-checking legacy rows, so a
-- historical name with an inner space doesn't block the migration.
alter table public.profiles
    drop constraint if exists profiles_username_format_chk;
alter table public.profiles
    add constraint profiles_username_format_chk
    check (username = btrim(username) and username !~ '\s')
    not valid;

create or replace function public.check_username_available(p_username text)
returns boolean
language sql
security definer
set search_path = public
as $$
    select not exists (
        select 1 from public.profiles
        where lower(username) = lower(btrim(p_username)) and not is_deleted
    );
$$;

-- Supabase Auth stores emails lowercased, so a mixed-case address used to read as "available" here
-- and only fail later, inside signUp().
create or replace function public.check_email_available(p_email text)
returns boolean
language sql
security definer
set search_path = public, auth
as $$
    select not exists (
        select 1 from auth.users where lower(email) = lower(btrim(p_email))
    );
$$;

create or replace function public.resolve_login_email(p_identifier text)
returns text
language plpgsql
security definer
set search_path = public, auth
as $$
declare
    v_identifier text := btrim(p_identifier);
    v_email text;
begin
    if v_identifier like '%@%' then
        return v_identifier;
    end if;

    select u.email into v_email
    from public.profiles p
    join auth.users u on u.id = p.id
    where lower(p.username) = lower(v_identifier) and not p.is_deleted;

    return coalesce(v_email, v_identifier);
end;
$$;

-- create or replace keeps existing grants; restated so this file stands on its own.
grant execute on function public.check_username_available(text) to anon, authenticated;
grant execute on function public.check_email_available(text) to anon, authenticated;
grant execute on function public.resolve_login_email(text) to anon, authenticated;
