-- Run manually in the Supabase SQL editor, after 0001_account_management.sql.
-- Hardening pass from the 2026-09-14 architecture review (see docs/supabase-architecture.md).

-- RLS governs which *rows* authenticated can touch on profiles, never which *columns*.
-- Without this, a direct PostgREST call (bypassing the app entirely) could update
-- is_online / session_id / is_deleted on the caller's own row, bypassing the
-- claim_session() / release_session() / soft_delete_own_profile() RPCs that exist
-- specifically to gate those columns (e.g. defeating the "already connected
-- elsewhere" check by flipping is_online to false directly).
revoke update on public.profiles from authenticated;
grant update (username, avatar) on public.profiles to authenticated;

-- Supabase grants EXECUTE on every new public-schema function to anon and
-- authenticated by default, regardless of the explicit `grant ... to authenticated`
-- already in 0001. claim_session/release_session/soft_delete_own_profile are meant
-- for signed-in users only; anon calling them was a no-op today (they gate on
-- auth.uid(), which is null for anon) but that's incidental, not intended, and is
-- exactly what Supabase's own security advisor (`anon_security_definer_function_executable`)
-- flags. check_email_available / check_username_available / resolve_login_email are
-- intentionally anon-callable (pre-login checks) and are left untouched.
revoke execute on function public.claim_session(), public.release_session(), public.soft_delete_own_profile() from anon;
