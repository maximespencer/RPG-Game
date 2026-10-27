-- Run manually in the Supabase SQL editor, after 0010_record_completed_game_skip_deleted_accounts.sql.
--
-- touch_sessions() and is_current_session() only say that a login no longer holds its account,
-- not why. The gateway told every such client "your session was taken over on another device",
-- including the ones whose lease had merely lapsed (a slow database round trip, a reconnection
-- that came too late), where nobody else was involved. This tells the two apart.
--
-- Additive on purpose: no existing signature changes, so a gateway still running the previous
-- code keeps working against a database that already has this.

-- 'current'    - this login holds a live lease.
-- 'superseded' - another login of the same account holds the lease: it was really taken over.
-- 'expired'    - nobody else took it; this login's lease lapsed or was released.
--
-- A NULL auth session id (a token predating GoTrue's session_id claim) never reads as superseded,
-- for the same reason the other fenced functions degrade to "any session of this account".
create or replace function public.session_status(p_user_id uuid, p_auth_session_id text)
returns text
language sql
stable
security definer
set search_path = public
as $$
    select case
               when s.user_id is null then 'expired'
               when s.auth_session_id is distinct from p_auth_session_id then 'superseded'
               when s.last_seen_at < now() - public.session_ttl() then 'expired'
               else 'current'
           end
      from (select 1) as one
      left join public.active_sessions s on s.user_id = p_user_id;
$$;

-- Server-only, like is_current_session(): it takes the account as a parameter.
revoke execute on function public.session_status(uuid, text) from public, anon, authenticated;
grant execute on function public.session_status(uuid, text) to service_role;
