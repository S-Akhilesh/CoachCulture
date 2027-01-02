-- How new coaches heard about CoachCulture. They're asked once, on the page
-- where they wait for approval, and can leave it.
--
-- Safe to apply while the previous apps are live: admin_list_coaches only gains
-- columns. Apply it before deploying the coach and admin apps.

ALTER TABLE public.coach_access
  -- Keep in step with packages/shared/src/heard-from.ts.
  ADD COLUMN heard_from text CHECK (
    heard_from IN ('instagram', 'whatsapp', 'friend', 'coach', 'search', 'other')
  ),
  -- In their own words, for 'other'.
  ADD COLUMN heard_from_detail text NOT NULL DEFAULT '' CHECK (
    char_length(heard_from_detail) <= 100
  );

-- The signed-in coach's answer. The first one stays.
CREATE FUNCTION public.save_heard_from(p_source text, p_detail text DEFAULT '')
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.coach_access
  SET heard_from = p_source,
    heard_from_detail = CASE WHEN p_source = 'other' THEN trim(coalesce(p_detail, '')) ELSE '' END
  WHERE coach_id = auth.uid() AND heard_from IS NULL;
$$;

-- How many coaches gave each answer, most common first. Rejected ones don't count.
CREATE FUNCTION public.admin_heard_from()
RETURNS TABLE (source text, total bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.require_admin();
  RETURN QUERY
  SELECT a.heard_from, count(*)
  FROM public.coach_access a
  WHERE a.heard_from IS NOT NULL AND a.status <> 'rejected'
  GROUP BY a.heard_from
  ORDER BY count(*) DESC, a.heard_from;
END;
$$;

-- The same list, with each coach's answer.
DROP FUNCTION public.admin_list_coaches(public.coach_access_status, text, integer, integer, boolean);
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
  heard_from text,
  heard_from_detail text,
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
    a.heard_from,
    a.heard_from_detail,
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

REVOKE ALL ON FUNCTION public.save_heard_from(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_heard_from() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_list_coaches(public.coach_access_status, text, integer, integer, boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_heard_from(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_heard_from() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_coaches(public.coach_access_status, text, integer, integer, boolean)
  TO authenticated;
