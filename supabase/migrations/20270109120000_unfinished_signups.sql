-- Anyone can type any email into the sign-up form, and bots do. Admins only need
-- to review coaches who have signed in, which is also when they're emailed about
-- them. A confirmed email isn't enough: some mail systems open every link.
--
-- Safe while the current admin app is live: it keeps its full list until it's
-- updated, and ignores the new column.

DROP FUNCTION public.admin_count_coaches();

CREATE FUNCTION public.admin_count_coaches()
RETURNS TABLE (status public.coach_access_status, total bigint, never_signed_in bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.require_admin();
  RETURN QUERY
  SELECT a.status, count(*), count(*) FILTER (WHERE u.last_sign_in_at IS NULL)
  FROM public.coach_access a
  JOIN auth.users u ON u.id = a.coach_id
  GROUP BY a.status;
END;
$$;

DROP FUNCTION public.admin_list_coaches(public.coach_access_status, text, integer, integer);

CREATE FUNCTION public.admin_list_coaches(
  p_status public.coach_access_status DEFAULT NULL,
  p_search text DEFAULT '',
  p_limit integer DEFAULT 25,
  p_offset integer DEFAULT 0,
  p_signed_in boolean DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  full_name text,
  email text,
  email_confirmed boolean,
  status public.coach_access_status,
  joined_at timestamptz,
  last_sign_in_at timestamptz,
  active_clients bigint,
  plans bigint,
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
    u.email_confirmed_at IS NOT NULL,
    a.status,
    p.created_at,
    u.last_sign_in_at,
    (SELECT count(*) FROM public.coach_clients cc
      WHERE cc.coach_id = p.id AND cc.status = 'active'),
    (SELECT count(*) FROM public.workout_plans w
      WHERE w.coach_id = p.id AND w.archived_at IS NULL)
    + (SELECT count(*) FROM public.diet_plans d
      WHERE d.coach_id = p.id AND d.archived_at IS NULL),
    count(*) OVER ()
  FROM public.coach_access a
  JOIN public.profiles p ON p.id = a.coach_id
  JOIN auth.users u ON u.id = a.coach_id
  WHERE (p_status IS NULL OR a.status = p_status)
    AND (p_signed_in IS NULL OR p_signed_in = (u.last_sign_in_at IS NOT NULL))
    AND (
      v_search = ''
      OR position(v_search IN lower(p.full_name)) > 0
      OR position(v_search IN lower(p.email)) > 0
    )
  ORDER BY p.created_at DESC, p.id
  LIMIT least(greatest(p_limit, 1), 100)
  OFFSET greatest(p_offset, 0);
END;
$$;

-- The same, for the two coach counts.
CREATE OR REPLACE FUNCTION public.admin_overview()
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
    SELECT p.role, p.created_at, a.status, public.last_active_at(p.id) AS active_at,
      u.last_sign_in_at IS NOT NULL AS signed_in
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    LEFT JOIN public.coach_access a ON a.coach_id = p.id
  )
  SELECT
    count(*) FILTER (WHERE role = 'coach' AND status = 'approved'),
    count(*) FILTER (WHERE role = 'coach' AND status = 'pending' AND signed_in),
    count(*) FILTER (WHERE role = 'coach' AND signed_in AND created_at >= v_week_ago),
    count(*) FILTER (WHERE role = 'coach' AND status = 'approved' AND active_at >= v_week_ago),
    count(*) FILTER (WHERE role = 'client'),
    count(*) FILTER (WHERE role = 'client' AND created_at >= v_week_ago),
    count(*) FILTER (WHERE role = 'client' AND active_at >= v_week_ago),
    (SELECT count(*) FROM public.client_invitations i
      WHERE i.status = 'pending' AND i.expires_at > now())
  FROM people;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_count_coaches() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_list_coaches(public.coach_access_status, text, integer, integer, boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_count_coaches() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_coaches(public.coach_access_status, text, integer, integer, boolean)
  TO authenticated;
