-- Coaches shown on the landing site's home page, chosen by an admin.
--
-- Safe to apply while the previous apps are live: admin_list_portfolios only
-- gains a column. Apply it before deploying the coach, landing and admin apps.
--
-- The terms say we don't use what coaches add in our advertising unless they
-- say yes, so the admin app asks for that before it calls this.

ALTER TABLE public.coach_portfolios ADD COLUMN featured_at timestamptz;

-- Whether visitors can open the page right now.
CREATE FUNCTION public.portfolio_is_live(p public.coach_portfolios)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT p.is_published AND p.hidden_at IS NULL AND EXISTS (
    SELECT 1 FROM public.coach_access a WHERE a.coach_id = p.coach_id AND a.status = 'approved'
  );
$$;

-- Only what a card on the home page shows. A page that stops being public
-- leaves the home page too.
CREATE FUNCTION public.get_featured_portfolios()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'username', f.username,
    'name', f.name,
    'headline', f.headline,
    'city', f.city,
    'training', f.training,
    'yearsExperience', f.years_experience,
    'specialities', f.specialities[1:3],
    'photo', f.photo
  ) ORDER BY f.featured_at, f.coach_id), '[]')
  FROM (
    SELECT p.*
    FROM public.coach_portfolios p
    WHERE p.featured_at IS NOT NULL AND public.portfolio_is_live(p)
    ORDER BY p.featured_at, p.coach_id
    LIMIT 6
  ) f;
$$;

CREATE FUNCTION public.admin_set_portfolio_featured(p_coach_id uuid, p_featured boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.require_admin();

  IF p_featured AND (
    SELECT count(*) FROM public.coach_portfolios p
    WHERE p.featured_at IS NOT NULL AND p.coach_id <> p_coach_id AND public.portfolio_is_live(p)
  ) >= 6 THEN
    RAISE EXCEPTION 'the home page is full' USING ERRCODE = '54000';
  END IF;

  UPDATE public.coach_portfolios p
  SET featured_at = CASE WHEN p_featured THEN now() END
  WHERE p.coach_id = p_coach_id
    AND (p.featured_at IS NOT NULL) <> p_featured
    AND (NOT p_featured OR public.portfolio_is_live(p));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'portfolio has already changed' USING ERRCODE = '55000';
  END IF;

  INSERT INTO public.admin_actions (admin_id, action, target_id, reason)
  VALUES (
    auth.uid(),
    CASE WHEN p_featured THEN 'feature_portfolio' ELSE 'unfeature_portfolio' END,
    p_coach_id,
    ''
  );
END;
$$;

-- The same list, with whether each page is on the home page.
DROP FUNCTION public.admin_list_portfolios(text, text, integer, integer);
CREATE FUNCTION public.admin_list_portfolios(
  p_state text DEFAULT 'live',
  p_search text DEFAULT '',
  p_limit integer DEFAULT 25,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  coach_id uuid,
  name text,
  email text,
  username text,
  updated_at timestamptz,
  featured boolean,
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
  SELECT p.coach_id, p.name, c.email, p.username, p.updated_at, p.featured_at IS NOT NULL,
    count(*) OVER ()
  FROM public.coach_portfolios p
  JOIN public.profiles c ON c.id = p.coach_id
  JOIN public.coach_access a ON a.coach_id = p.coach_id
  WHERE p_state = CASE
      WHEN p.hidden_at IS NOT NULL THEN 'hidden'
      WHEN p.is_published AND a.status = 'approved' THEN 'live'
      ELSE 'draft'
    END
    AND (
      v_search = ''
      OR position(v_search IN lower(p.name)) > 0
      OR position(v_search IN p.username) > 0
      OR position(v_search IN lower(c.email)) > 0
    )
  ORDER BY p.updated_at DESC, p.coach_id
  LIMIT least(greatest(p_limit, 1), 100)
  OFFSET greatest(p_offset, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.portfolio_is_live(public.coach_portfolios) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_featured_portfolios() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_set_portfolio_featured(uuid, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_list_portfolios(text, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_featured_portfolios() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_portfolio_featured(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_portfolios(text, text, integer, integer) TO authenticated;
