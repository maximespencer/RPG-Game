-- Server-owned password recovery (forgot password). Clients never access this table directly:
-- every read and write goes through the server's service_role client.

-- One row per account: requesting a new code overwrites the row, which is what invalidates the
-- previous code.
-- code_hash          - SHA-256 of the emailed code; NULL once it was used successfully.
-- code_expires_at    - the code is refused from this instant on (5 minutes after sending).
-- sent_at            - when the current code was sent; a new one is refused for 2 minutes after.
-- failed_attempts    - wrong codes entered for the current code; past the limit it is refused.
-- reset_token_hash   - SHA-256 of the token handed out once the code is verified, which then
--                      authorizes the single password change; NULL until then.
-- reset_token_expires_at - the reset token is refused from this instant on.
create table if not exists public.password_reset_codes (
    user_id uuid primary key references auth.users(id) on delete cascade,
    code_hash text,
    code_expires_at timestamptz not null,
    sent_at timestamptz not null default now(),
    failed_attempts integer not null default 0,
    reset_token_hash text unique,
    reset_token_expires_at timestamptz
);

alter table public.password_reset_codes enable row level security;
revoke all on public.password_reset_codes from anon, authenticated;

-- Resolves an email to its account for the server: auth.users is not exposed through the API, and
-- listing users to find one would page through every account.
create or replace function public.password_reset_account(p_email text)
returns table (user_id uuid, language text)
language sql
security definer
set search_path = public, auth
as $$
    select u.id, p.language
    from auth.users u
    join public.profiles p on p.id = u.id
    where lower(u.email) = lower(p_email) and not p.is_deleted
    limit 1;
$$;

revoke execute on function public.password_reset_account(text) from public, anon, authenticated;
grant execute on function public.password_reset_account(text) to service_role;
