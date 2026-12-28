-- Public portfolio pages for coaches: <site>/<username>.
--
-- Safe to apply while the previous apps are live. Apply it before deploying the
-- coach, landing and admin apps, which call these functions.
--
-- Nobody reads or writes the tables directly. Coaches save through
-- save_coach_portfolio, and visitors only get what get_public_portfolio returns.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- Every name a coach's page has had, so links they already shared keep working.
CREATE TABLE public.coach_usernames (
  username text PRIMARY KEY,
  coach_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT coach_usernames_format CHECK (username ~ '^[a-z][a-z0-9_-]{2,29}$'),
  -- Pages the site has or may want. Keep in step with packages/shared/src/portfolio.ts.
  CONSTRAINT coach_usernames_not_reserved CHECK (username <> ALL (ARRAY[
    'about', 'account', 'admin', 'administrator', 'api', 'app', 'apps', 'auth', 'billing',
    'blog', 'careers', 'client', 'clients', 'coach', 'coachculture', 'coaches', 'contact',
    'dashboard', 'demo', 'docs', 'download', 'explore', 'faq', 'features', 'formfit', 'help',
    'home', 'icon', 'invite', 'legal', 'login', 'logout', 'manifest', 'news', 'official',
    'portfolio', 'pricing', 'privacy', 'product', 'profile', 'robots', 'search', 'security',
    'settings', 'signin', 'signup', 'sitemap', 'static', 'status', 'support', 'team', 'terms',
    'undefined', 'www'
  ]))
);

CREATE INDEX coach_usernames_coach_idx ON public.coach_usernames (coach_id);

CREATE TABLE public.coach_portfolios (
  coach_id uuid PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  username text NOT NULL UNIQUE REFERENCES public.coach_usernames (username) ON DELETE CASCADE,
  name text NOT NULL,
  headline text NOT NULL DEFAULT '',
  bio text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  training text NOT NULL DEFAULT '',
  years_experience smallint,
  languages text[] NOT NULL DEFAULT '{}',
  specialities text[] NOT NULL DEFAULT '{}',
  whatsapp text NOT NULL DEFAULT '',
  instagram text NOT NULL DEFAULT '',
  certifications jsonb NOT NULL DEFAULT '[]',
  services jsonb NOT NULL DEFAULT '[]',
  faqs jsonb NOT NULL DEFAULT '[]',
  photo text,
  gallery text[] NOT NULL DEFAULT '{}',
  is_published boolean NOT NULL DEFAULT false,
  first_published_at timestamptz,
  -- Set by an admin. The coach can't undo it.
  hidden_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT coach_portfolios_text_lengths CHECK (
    char_length(name) BETWEEN 1 AND 80
    AND char_length(headline) <= 120
    AND char_length(bio) <= 1500
    AND char_length(city) <= 80
  ),
  CONSTRAINT coach_portfolios_training CHECK (training IN ('', 'online', 'in_person', 'both')),
  CONSTRAINT coach_portfolios_years CHECK (years_experience BETWEEN 0 AND 70),
  CONSTRAINT coach_portfolios_tags CHECK (
    cardinality(languages) <= 10 AND char_length(array_to_string(languages, '')) <= 400
    AND cardinality(specialities) <= 12 AND char_length(array_to_string(specialities, '')) <= 480
  ),
  CONSTRAINT coach_portfolios_contact CHECK (
    whatsapp ~ '^([1-9][0-9]{7,14})?$' AND instagram ~ '^[A-Za-z0-9._]{0,30}$'
  ),
  CONSTRAINT coach_portfolios_lists CHECK (
    jsonb_array_length(certifications) <= 12 AND char_length(certifications::text) <= 6000
    AND jsonb_array_length(services) <= 8 AND char_length(services::text) <= 6000
    AND jsonb_array_length(faqs) <= 10 AND char_length(faqs::text) <= 12000
  ),
  -- Only pictures from the coach's own folder.
  CONSTRAINT coach_portfolios_pictures CHECK (
    (photo IS NULL OR photo ~ ('^' || coach_id || '/[a-z0-9-]+\.jpg$'))
    AND cardinality(gallery) <= 6
    AND array_to_string(gallery, ',', '?') ~
      ('^(' || coach_id || '/[a-z0-9-]+\.jpg(,|$))*$')
  )
);

CREATE TRIGGER coach_portfolios_set_updated_at
BEFORE UPDATE ON public.coach_portfolios
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.coach_usernames ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coach_portfolios ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.coach_usernames, public.coach_portfolios FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.coach_usernames, public.coach_portfolios TO service_role;

-- ---------------------------------------------------------------------------
-- Pictures
-- ---------------------------------------------------------------------------

-- Anyone can open a picture whose address they know. Only the coach app's
-- server, with the service role, adds or removes them.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('portfolio', 'portfolio', true, 1048576, ARRAY['image/jpeg'])
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------

-- Everything a visitor may see, and nothing else.
CREATE FUNCTION public.portfolio_content(p public.coach_portfolios)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'username', p.username,
    'name', p.name,
    'headline', p.headline,
    'bio', p.bio,
    'city', p.city,
    'training', p.training,
    'yearsExperience', p.years_experience,
    'languages', p.languages,
    'specialities', p.specialities,
    'whatsapp', p.whatsapp,
    'instagram', p.instagram,
    'certifications', p.certifications,
    'services', p.services,
    'faqs', p.faqs,
    'photo', p.photo,
    'gallery', p.gallery
  );
$$;

-- An old username gives the page too, with the current name in it.
CREATE FUNCTION public.get_public_portfolio(p_username text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.portfolio_content(p)
  FROM public.coach_usernames u
  JOIN public.coach_portfolios p ON p.coach_id = u.coach_id
  JOIN public.coach_access a ON a.coach_id = u.coach_id AND a.status = 'approved'
  WHERE u.username = lower(p_username)
    AND p.is_published
    AND p.hidden_at IS NULL;
$$;

-- The signed-in coach's own page, published or not. Null before the first save.
CREATE FUNCTION public.get_own_portfolio()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.portfolio_content(p) || jsonb_build_object(
    'isPublished', p.is_published,
    'isHidden', p.hidden_at IS NOT NULL
  )
  FROM public.coach_portfolios p
  WHERE p.coach_id = auth.uid() AND public.is_coach();
$$;

-- ---------------------------------------------------------------------------
-- Saving
-- ---------------------------------------------------------------------------

CREATE FUNCTION public.save_coach_portfolio(p_portfolio jsonb, p_publish boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_coach uuid := auth.uid();
  v_username text := lower(trim(coalesce(p_portfolio ->> 'username', '')));
  v_old public.coach_portfolios;
BEGIN
  IF NOT public.is_coach() THEN
    RAISE EXCEPTION 'coach access required' USING ERRCODE = '42501';
  END IF;

  -- One save at a time for each coach.
  PERFORM 1 FROM public.profiles WHERE id = v_coach FOR UPDATE;
  SELECT * INTO v_old FROM public.coach_portfolios WHERE coach_id = v_coach;

  INSERT INTO public.coach_usernames (username, coach_id)
  VALUES (v_username, v_coach)
  ON CONFLICT (username) DO NOTHING;
  IF NOT EXISTS (
    SELECT 1 FROM public.coach_usernames WHERE username = v_username AND coach_id = v_coach
  ) THEN
    RAISE EXCEPTION 'username is taken' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.coach_portfolios AS p (
    coach_id, username, name, headline, bio, city, training, years_experience,
    languages, specialities, whatsapp, instagram, certifications, services, faqs,
    photo, gallery, is_published, first_published_at
  )
  SELECT
    v_coach,
    v_username,
    trim(coalesce(p_portfolio ->> 'name', '')),
    trim(coalesce(p_portfolio ->> 'headline', '')),
    trim(coalesce(p_portfolio ->> 'bio', '')),
    trim(coalesce(p_portfolio ->> 'city', '')),
    coalesce(p_portfolio ->> 'training', ''),
    (p_portfolio ->> 'yearsExperience')::smallint,
    ARRAY(SELECT jsonb_array_elements_text(p_portfolio -> 'languages')),
    ARRAY(SELECT jsonb_array_elements_text(p_portfolio -> 'specialities')),
    coalesce(p_portfolio ->> 'whatsapp', ''),
    coalesce(p_portfolio ->> 'instagram', ''),
    -- Rebuilt key by key, so nothing unexpected is stored or shown.
    (SELECT coalesce(jsonb_agg(jsonb_build_object(
        'name', coalesce(item ->> 'name', ''),
        'issuer', coalesce(item ->> 'issuer', ''),
        'year', coalesce(item ->> 'year', '')) ORDER BY n), '[]')
      FROM jsonb_array_elements(p_portfolio -> 'certifications') WITH ORDINALITY AS t (item, n)),
    (SELECT coalesce(jsonb_agg(jsonb_build_object(
        'name', coalesce(item ->> 'name', ''),
        'description', coalesce(item ->> 'description', ''),
        'price', coalesce(item ->> 'price', '')) ORDER BY n), '[]')
      FROM jsonb_array_elements(p_portfolio -> 'services') WITH ORDINALITY AS t (item, n)),
    (SELECT coalesce(jsonb_agg(jsonb_build_object(
        'question', coalesce(item ->> 'question', ''),
        'answer', coalesce(item ->> 'answer', '')) ORDER BY n), '[]')
      FROM jsonb_array_elements(p_portfolio -> 'faqs') WITH ORDINALITY AS t (item, n)),
    p_portfolio ->> 'photo',
    ARRAY(SELECT jsonb_array_elements_text(p_portfolio -> 'gallery')),
    coalesce(p_publish, false),
    CASE WHEN p_publish THEN now() END
  ON CONFLICT (coach_id) DO UPDATE SET
    username = excluded.username,
    name = excluded.name,
    headline = excluded.headline,
    bio = excluded.bio,
    city = excluded.city,
    training = excluded.training,
    years_experience = excluded.years_experience,
    languages = excluded.languages,
    specialities = excluded.specialities,
    whatsapp = excluded.whatsapp,
    instagram = excluded.instagram,
    certifications = excluded.certifications,
    services = excluded.services,
    faqs = excluded.faqs,
    photo = excluded.photo,
    gallery = excluded.gallery,
    is_published = excluded.is_published,
    first_published_at = coalesce(p.first_published_at, excluded.first_published_at);

  -- A name nobody ever saw goes back in the pool. The others stay theirs, up to
  -- a point: this isn't a way to collect names.
  IF v_old.username <> v_username AND v_old.first_published_at IS NULL THEN
    DELETE FROM public.coach_usernames WHERE username = v_old.username;
  END IF;
  IF (SELECT count(*) FROM public.coach_usernames WHERE coach_id = v_coach) > 5 THEN
    RAISE EXCEPTION 'too many usernames' USING ERRCODE = '55000';
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- Admins
-- ---------------------------------------------------------------------------

-- p_state: live, hidden (by an admin) or draft.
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
  SELECT p.coach_id, p.name, c.email, p.username, p.updated_at, count(*) OVER ()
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

CREATE FUNCTION public.admin_set_portfolio_hidden(
  p_coach_id uuid,
  p_hidden boolean,
  p_reason text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reason text := trim(coalesce(p_reason, ''));
BEGIN
  PERFORM public.require_admin();

  IF p_hidden AND v_reason = '' THEN
    RAISE EXCEPTION 'a reason is required' USING ERRCODE = '22023';
  END IF;

  UPDATE public.coach_portfolios
  SET hidden_at = CASE WHEN p_hidden THEN now() END
  WHERE coach_id = p_coach_id AND (hidden_at IS NOT NULL) <> p_hidden;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'portfolio has already changed' USING ERRCODE = '55000';
  END IF;

  INSERT INTO public.admin_actions (admin_id, action, target_id, reason)
  VALUES (
    auth.uid(),
    CASE WHEN p_hidden THEN 'hide_portfolio' ELSE 'show_portfolio' END,
    p_coach_id,
    v_reason
  );
END;
$$;

-- Supabase's default privileges let anon and authenticated run new functions.
REVOKE ALL ON FUNCTION public.portfolio_content(public.coach_portfolios) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_public_portfolio(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_own_portfolio() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.save_coach_portfolio(jsonb, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_list_portfolios(text, text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_set_portfolio_hidden(uuid, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_portfolio(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_own_portfolio() TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_coach_portfolio(jsonb, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_portfolios(text, text, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_portfolio_hidden(uuid, boolean, text) TO authenticated;
