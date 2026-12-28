-- The rest of the admin portal: overview, clients, invitations, password help.
--
-- Safe to apply while the previous apps are live. Apply it before deploying the
-- admin app, which calls these functions.

-- ---------------------------------------------------------------------------
-- A client's history belongs to them and their current coach
-- ---------------------------------------------------------------------------

-- This used to include any coach who had ever assigned them a plan, so a coach
-- kept seeing new weights and logs after the client had moved to someone else.
-- An inactive client still has their coach here, and stays visible to them.
CREATE OR REPLACE FUNCTION public.coach_can_view_client_history(p_client_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_coach() AND EXISTS (
    SELECT 1
    FROM public.coach_clients
    WHERE coach_id = auth.uid()
      AND client_id = p_client_id
  );
$$;

-- ---------------------------------------------------------------------------
-- Overview
-- ---------------------------------------------------------------------------

-- Signing in, or the app renewing a session, which happens while it is in use.
CREATE FUNCTION public.last_active_at(p_user_id uuid)
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT greatest(
    (SELECT u.last_sign_in_at FROM auth.users u WHERE u.id = p_user_id),
    (SELECT max(coalesce(s.refreshed_at AT TIME ZONE 'utc', s.created_at))
      FROM auth.sessions s WHERE s.user_id = p_user_id)
  );
$$;

REVOKE ALL ON FUNCTION public.last_active_at(uuid) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.admin_overview()
RETURNS TABLE (
  coaches bigint,
  coaches_waiting bigint,
  coaches_new bigint,
  coaches_active bigint,
  clients bigint,
  clients_new bigint,
  clients_active bigint,
  invitations_pending bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_week_ago timestamptz := now() - interval '7 days';
BEGIN
  PERFORM public.require_admin();

  RETURN QUERY
  WITH people AS (
    SELECT p.role, p.created_at, a.status, public.last_active_at(p.id) AS active_at
    FROM public.profiles p
    LEFT JOIN public.coach_access a ON a.coach_id = p.id
  )
  SELECT
    count(*) FILTER (WHERE role = 'coach' AND status = 'approved'),
    count(*) FILTER (WHERE role = 'coach' AND status = 'pending'),
    count(*) FILTER (WHERE role = 'coach' AND created_at >= v_week_ago),
    count(*) FILTER (WHERE role = 'coach' AND status = 'approved' AND active_at >= v_week_ago),
    count(*) FILTER (WHERE role = 'client'),
    count(*) FILTER (WHERE role = 'client' AND created_at >= v_week_ago),
    count(*) FILTER (WHERE role = 'client' AND active_at >= v_week_ago),
    (SELECT count(*) FROM public.client_invitations i
      WHERE i.status = 'pending' AND i.expires_at > now())
  FROM people;
END;
$$;

-- Approved coaches nobody has heard from in two weeks, quietest first.
CREATE FUNCTION public.admin_quiet_coaches(p_limit integer DEFAULT 10)
RETURNS TABLE (
  id uuid,
  full_name text,
  email text,
  last_active_at timestamptz,
  active_clients bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.require_admin();

  RETURN QUERY
  SELECT p.id, p.full_name, p.email, seen.at,
    (SELECT count(*) FROM public.coach_clients cc
      WHERE cc.coach_id = p.id AND cc.status = 'active')
  FROM public.profiles p
  JOIN public.coach_access a ON a.coach_id = p.id AND a.status = 'approved'
  CROSS JOIN LATERAL (SELECT public.last_active_at(p.id) AS at) seen
  WHERE p.role = 'coach'
    AND coalesce(seen.at, p.created_at) < now() - interval '14 days'
  ORDER BY coalesce(seen.at, p.created_at), p.id
  LIMIT least(greatest(p_limit, 1), 100);
END;
$$;

-- ---------------------------------------------------------------------------
-- Clients
-- ---------------------------------------------------------------------------

-- Who they are and who coaches them. No goals, plans, notes, logs or
-- measurements. p_state: all, active, inactive or none (no coach).
CREATE FUNCTION public.admin_list_clients(
  p_state text DEFAULT 'all',
  p_search text DEFAULT '',
  p_limit integer DEFAULT 25,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  full_name text,
  email text,
  status text,
  coach_id uuid,
  coach_name text,
  joined_at timestamptz,
  last_active_at timestamptz,
  matches bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_search text := lower(trim(coalesce(p_search, '')));
BEGIN
  PERFORM public.require_admin();

  RETURN QUERY
  SELECT
    p.id,
    p.full_name,
    p.email,
    coalesce(cc.status::text, 'none'),
    cc.coach_id,
    coalesce(nullif(c.full_name, ''), c.email),
    p.created_at,
    public.last_active_at(p.id),
    count(*) OVER ()
  FROM public.profiles p
  LEFT JOIN public.coach_clients cc ON cc.client_id = p.id
  LEFT JOIN public.profiles c ON c.id = cc.coach_id
  WHERE p.role = 'client'
    AND (p_state = 'all' OR p_state = coalesce(cc.status::text, 'none'))
    AND (
      v_search = ''
      OR position(v_search IN lower(p.full_name)) > 0
      OR position(v_search IN lower(p.email)) > 0
      OR position(v_search IN lower(c.full_name)) > 0
      OR position(v_search IN lower(c.email)) > 0
    )
  ORDER BY p.created_at DESC, p.id
  LIMIT least(greatest(p_limit, 1), 100)
  OFFSET greatest(p_offset, 0);
END;
$$;

-- Who moved from whom to whom. Ids, like the rest of the log.
ALTER TABLE public.admin_actions
  ADD COLUMN from_coach_id uuid,
  ADD COLUMN to_coach_id uuid;

-- Their goal, history and progress stay with them. The old coach's plans stop,
-- because only a client's own coach can change them. The row is replaced rather
-- than edited so the old coach's private notes go with it.
CREATE FUNCTION public.admin_move_client(
  p_client_id uuid,
  p_coach_id uuid,
  p_reason text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_from uuid;
  v_goal text;
  v_reason text := trim(coalesce(p_reason, ''));
BEGIN
  PERFORM public.require_admin();

  IF v_reason = '' THEN
    RAISE EXCEPTION 'a reason is required' USING ERRCODE = '22023';
  END IF;

  -- Locked, so two moves at once can't cross.
  PERFORM 1 FROM public.profiles
  WHERE id = p_client_id AND role = 'client'
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not a client' USING ERRCODE = '55000';
  END IF;

  PERFORM 1 FROM public.coach_access
  WHERE coach_id = p_coach_id AND status = 'approved'
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'the new coach is not approved' USING ERRCODE = '55000';
  END IF;

  SELECT coach_id, fitness_goal INTO v_from, v_goal
  FROM public.coach_clients
  WHERE client_id = p_client_id
  FOR UPDATE;

  IF v_from = p_coach_id THEN
    RAISE EXCEPTION 'already with this coach' USING ERRCODE = '55000';
  END IF;

  UPDATE public.workout_assignments SET status = 'cancelled'
  WHERE client_id = p_client_id AND status = 'active';
  UPDATE public.diet_assignments SET status = 'cancelled'
  WHERE client_id = p_client_id AND status = 'active';

  DELETE FROM public.coach_clients WHERE client_id = p_client_id;
  INSERT INTO public.coach_clients (coach_id, client_id, fitness_goal)
  VALUES (p_coach_id, p_client_id, coalesce(v_goal, ''));

  INSERT INTO public.admin_actions (admin_id, action, target_id, reason, from_coach_id, to_coach_id)
  VALUES (auth.uid(), 'move_client', p_client_id, v_reason, v_from, p_coach_id);
END;
$$;

-- ---------------------------------------------------------------------------
-- Invitations
-- ---------------------------------------------------------------------------

-- An unused invitation is only marked expired when someone opens it, so go by
-- the date. Never returns the token, or anything an invite link could use.
CREATE FUNCTION public.admin_list_invitations(
  p_expired boolean DEFAULT false,
  p_search text DEFAULT '',
  p_limit integer DEFAULT 25,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  full_name text,
  email text,
  coach_name text,
  created_at timestamptz,
  expires_at timestamptz,
  matches bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_search text := lower(trim(coalesce(p_search, '')));
BEGIN
  PERFORM public.require_admin();

  RETURN QUERY
  SELECT
    i.id,
    i.full_name,
    i.email,
    coalesce(nullif(c.full_name, ''), c.email),
    i.created_at,
    i.expires_at,
    count(*) OVER ()
  FROM public.client_invitations i
  JOIN public.profiles c ON c.id = i.coach_id
  WHERE i.status IN ('pending', 'expired')
    AND (i.status = 'expired' OR i.expires_at <= now()) = p_expired
    AND (
      v_search = ''
      OR position(v_search IN lower(i.full_name)) > 0
      OR position(v_search IN lower(i.email)) > 0
      OR position(v_search IN lower(c.full_name)) > 0
      OR position(v_search IN lower(c.email)) > 0
    )
  ORDER BY i.created_at DESC, i.id
  LIMIT least(greatest(p_limit, 1), 100)
  OFFSET greatest(p_offset, 0);
END;
$$;

CREATE FUNCTION public.admin_cancel_invitation(p_invitation_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.require_admin();

  UPDATE public.client_invitations
  SET status = 'revoked', revoked_at = now()
  WHERE id = p_invitation_id AND status = 'pending';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invitation is no longer pending' USING ERRCODE = '55000';
  END IF;

  INSERT INTO public.admin_actions (admin_id, action, target_id)
  VALUES (auth.uid(), 'cancel_invitation', p_invitation_id);
END;
$$;

-- ---------------------------------------------------------------------------
-- Password help
-- ---------------------------------------------------------------------------

-- Logs the request and says where to send the link. The email is sent by the
-- admin app, and only the person who gets it can choose the password. Not for
-- admins: theirs can't change without an authenticator code.
CREATE FUNCTION public.admin_request_password_reset(p_user_id uuid)
RETURNS TABLE (email text, role public.user_role)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.require_admin();

  IF EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = p_user_id)
    OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'no password reset for this account' USING ERRCODE = '55000';
  END IF;

  INSERT INTO public.admin_actions (admin_id, action, target_id)
  VALUES (auth.uid(), 'request_password_reset', p_user_id);

  RETURN QUERY SELECT p.email, p.role FROM public.profiles p WHERE p.id = p_user_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- The log also names the coaches in a move and the person invited
-- ---------------------------------------------------------------------------

DROP FUNCTION public.admin_list_actions(integer, integer);

CREATE FUNCTION public.admin_list_actions(
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id bigint,
  action text,
  reason text,
  created_at timestamptz,
  admin_name text,
  target_name text,
  from_coach_name text,
  to_coach_name text,
  matches bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.require_admin();

  RETURN QUERY
  SELECT
    l.id,
    l.action,
    l.reason,
    l.created_at,
    coalesce(nullif(ap.full_name, ''), ap.email),
    coalesce(nullif(tp.full_name, ''), tp.email, nullif(i.full_name, ''), i.email),
    coalesce(nullif(fc.full_name, ''), fc.email),
    coalesce(nullif(tc.full_name, ''), tc.email),
    count(*) OVER ()
  FROM public.admin_actions l
  LEFT JOIN public.profiles ap ON ap.id = l.admin_id
  LEFT JOIN public.profiles tp ON tp.id = l.target_id
  LEFT JOIN public.client_invitations i ON i.id = l.target_id
  LEFT JOIN public.profiles fc ON fc.id = l.from_coach_id
  LEFT JOIN public.profiles tc ON tc.id = l.to_coach_id
  ORDER BY l.id DESC
  LIMIT least(greatest(p_limit, 1), 100)
  OFFSET greatest(p_offset, 0);
END;
$$;

-- Supabase's default privileges let anon and authenticated run new functions.
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'admin_overview()',
    'admin_quiet_coaches(integer)',
    'admin_list_clients(text, text, integer, integer)',
    'admin_move_client(uuid, uuid, text)',
    'admin_list_invitations(boolean, text, integer, integer)',
    'admin_cancel_invitation(uuid)',
    'admin_request_password_reset(uuid)',
    'admin_list_actions(integer, integer)'
  ]
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', fn);
  END LOOP;
END;
$$;
