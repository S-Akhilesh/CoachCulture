-- Coach portfolio pages (pgTAP). See security_hardening.sql for setup.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
CREATE SCHEMA IF NOT EXISTS tests;
GRANT USAGE ON SCHEMA tests TO authenticated;

SELECT plan(44);

CREATE TABLE tests.ids (key text PRIMARY KEY, id uuid NOT NULL);
GRANT SELECT, INSERT ON tests.ids TO authenticated;

CREATE FUNCTION tests.id(p_key text) RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT id FROM tests.ids WHERE key = p_key $$;

-- aal2 means they also entered an authenticator code.
CREATE FUNCTION tests.login(p_key text, p_aal text DEFAULT 'aal1') RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', tests.id(p_key), 'role', 'authenticated', 'aal', p_aal)::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', tests.id(p_key)::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
END $$;

CREATE FUNCTION tests.as_service() RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
END $$;

CREATE FUNCTION tests.plan_json(p_name text) RETURNS jsonb
LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object('name', p_name, 'days', jsonb_build_array(jsonb_build_object(
    'name', p_name, 'exercises', jsonb_build_array(jsonb_build_object(
      'exerciseId', (SELECT id FROM public.exercises WHERE owner_coach_id IS NULL ORDER BY name LIMIT 1),
      'sets', 3, 'reps', '8-12')))))
$$;

INSERT INTO tests.ids VALUES
  ('admin', gen_random_uuid()), ('coach', gen_random_uuid()), ('rival', gen_random_uuid()),
  ('waiting', gen_random_uuid()), ('client', gen_random_uuid());

INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data)
SELECT id, key || '@page.test', 'authenticated', 'authenticated', '{}'::jsonb FROM tests.ids;
INSERT INTO public.platform_admins (user_id) VALUES (tests.id('admin'));

SELECT tests.as_service();
SELECT public.admin_set_user_role(tests.id(key), 'coach') FROM tests.ids WHERE key IN ('coach', 'rival', 'waiting');
UPDATE public.coach_access SET status = 'approved' WHERE coach_id IN (tests.id('coach'), tests.id('rival'));

CREATE FUNCTION tests.page(p_username text, p_more jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'username', p_username, 'name', 'Asha Test', 'headline', 'Strength coach',
    'languages', '["Hindi"]'::jsonb, 'specialities', '["Fat loss"]'::jsonb,
    'certifications', '[{"name": "CPT", "issuer": "ACE", "year": "2020", "extra": "x"}]'::jsonb,
    'services', '[]'::jsonb, 'faqs', '[]'::jsonb, 'gallery', '[]'::jsonb
  ) || p_more
$$;
CREATE FUNCTION tests.visit(p_username text) RETURNS text LANGUAGE sql AS $$
  SELECT public.get_public_portfolio(p_username) ->> 'username'
$$;
CREATE FUNCTION tests.featured() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(array_agg(card ->> 'username'), '{}')::text
  FROM jsonb_array_elements(public.get_featured_portfolios()) card
  WHERE card ->> 'username' LIKE 'page-%'
$$;
GRANT USAGE ON SCHEMA tests TO anon;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests TO anon, authenticated;

-- Who can save
SELECT tests.login('client');
SELECT throws_ok($$SELECT public.save_coach_portfolio(tests.page('page-client'), true)$$,
  '42501', NULL, 'a client has no portfolio');
RESET ROLE;
SELECT tests.login('waiting');
SELECT throws_ok($$SELECT public.save_coach_portfolio(tests.page('page-waiting'), true)$$,
  '42501', NULL, 'nor does a coach who is not approved');
RESET ROLE;

-- Drafts
SELECT tests.login('coach');
SELECT is(public.get_own_portfolio(), NULL, 'nothing before the first save');
SELECT lives_ok($$SELECT public.save_coach_portfolio(tests.page('page-draft'), false)$$, 'a coach saves a draft');
SELECT is(public.get_own_portfolio() ->> 'isPublished', 'false', 'and sees it');
SELECT is(tests.visit('page-draft'), NULL, 'but nobody can visit it');
SELECT lives_ok($$SELECT public.save_coach_portfolio(tests.page('Page-One'), true)$$, 'then publishes under another name');
SELECT is(tests.visit('PAGE-one'), 'page-one', 'which works in any case');
SELECT is(public.get_own_portfolio() -> 'certifications',
  '[{"name": "CPT", "year": "2020", "issuer": "ACE"}]'::jsonb, 'unknown keys are dropped');
SELECT throws_ok($$SELECT * FROM public.coach_portfolios$$, '42501', NULL, 'the table is closed');
SELECT throws_ok($$SELECT * FROM public.coach_usernames$$, '42501', NULL, 'so are the names');
RESET ROLE;

-- Names
SELECT tests.login('rival');
SELECT throws_ok($$SELECT public.save_coach_portfolio(tests.page('page-one'), true)$$,
  '23505', NULL, 'a name belongs to one coach');
SELECT throws_ok($$SELECT public.save_coach_portfolio(tests.page('pricing'), true)$$,
  '23514', NULL, 'site pages are reserved');
SELECT throws_ok($$SELECT public.save_coach_portfolio(tests.page('a/b'), true)$$,
  '23514', NULL, 'and names are plain');
SELECT lives_ok($$SELECT public.save_coach_portfolio(tests.page('page-draft'), true)$$,
  'a name that was never public is free again');
SELECT is(public.get_own_portfolio() ->> 'username', 'page-draft', 'each coach sees their own page');
RESET ROLE;

-- Bad content
SELECT tests.login('coach');
SELECT throws_ok(format('SELECT public.save_coach_portfolio(tests.page(''page-one'', %L), true)', more),
  '23514', NULL, 'refused: ' || left(more, 40))
FROM unnest(ARRAY[
  jsonb_build_object('photo', tests.id('rival') || '/a.jpg')::text,
  jsonb_build_object('photo', 'https://evil.test/a.jpg')::text,
  jsonb_build_object('gallery', jsonb_build_array(tests.id('coach') || '/a.jpg', 'x/../a.jpg'))::text,
  jsonb_build_object('whatsapp', 'javascript:1')::text,
  jsonb_build_object('instagram', 'a/b')::text,
  jsonb_build_object('bio', repeat('x', 1501))::text
]) more;
SELECT lives_ok(format('SELECT public.save_coach_portfolio(tests.page(''page-two'', %L), true)',
  jsonb_build_object('photo', tests.id('coach') || '/a.jpg', 'gallery',
    jsonb_build_array(tests.id('coach') || '/b.jpg', tests.id('coach') || '/c.jpg'))),
  'their own pictures are fine');
RESET ROLE;

-- Visitors
SET LOCAL ROLE anon;
SELECT is(tests.visit('page-one'), 'page-two', 'a shared link survives a new name');
SELECT is(public.get_public_portfolio('page-two') ? 'isPublished', false, 'visitors get the page only');
SELECT throws_ok($$SELECT public.get_own_portfolio()$$, '42501', NULL, 'signed-out people have no page');
RESET ROLE;

-- Admins
SELECT tests.login('coach', 'aal2');
SELECT throws_ok($$SELECT public.admin_set_portfolio_hidden(tests.id('coach'), false)$$,
  '42501', NULL, 'a coach cannot unhide a page');
RESET ROLE;
SELECT tests.login('admin', 'aal2');
SELECT throws_ok($$SELECT public.admin_set_portfolio_hidden(tests.id('coach'), true, ' ')$$,
  '22023', NULL, 'hiding needs a reason');
SELECT public.admin_set_portfolio_hidden(tests.id('coach'), true, 'Fake certificate');
SELECT is(tests.visit('page-two'), NULL, 'a hidden page is gone');
SELECT results_eq($$SELECT username FROM public.admin_list_portfolios('hidden', '@page.test')$$,
  $$VALUES ('page-two')$$, 'and listed as hidden');
RESET ROLE;
SELECT tests.login('coach');
SELECT public.save_coach_portfolio(tests.page('page-two'), true);
SELECT is(tests.visit('page-two'), NULL, 'saving again does not bring it back');
RESET ROLE;
SELECT tests.login('admin', 'aal2');
SELECT public.admin_set_portfolio_hidden(tests.id('coach'), false);
SELECT is(tests.visit('page-two'), 'page-two', 'an admin does');
SELECT public.admin_set_coach_status(tests.id('coach'), 'suspended', 'Test');
SELECT is(tests.visit('page-two'), NULL, 'a suspended coach has no page');
RESET ROLE;

-- The home page
SELECT tests.login('coach', 'aal2');
SELECT throws_ok($$SELECT public.admin_set_portfolio_featured(tests.id('coach'), true)$$,
  '42501', NULL, 'a coach cannot put themselves on the home page');
RESET ROLE;
SELECT tests.login('admin', 'aal2');
SELECT throws_ok($$SELECT public.admin_set_portfolio_featured(tests.id('coach'), true)$$,
  '55000', NULL, 'only a page visitors can open goes on the home page');
SELECT public.admin_set_coach_status(tests.id('coach'), 'approved', 'Test');
SELECT is(tests.featured(), '{}', 'nobody is there unless chosen');
SELECT public.admin_set_portfolio_featured(tests.id('coach'), true);
SELECT throws_ok($$SELECT public.admin_set_portfolio_featured(tests.id('coach'), true)$$,
  '55000', NULL, 'choosing twice changes nothing');
SELECT results_eq($$SELECT username, featured FROM public.admin_list_portfolios('live', '@page.test') ORDER BY 1$$,
  $$VALUES ('page-draft', false), ('page-two', true)$$, 'the list says who is there');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT is(
  (SELECT array_agg(key ORDER BY key) FROM jsonb_object_keys((SELECT card
    FROM jsonb_array_elements(public.get_featured_portfolios()) card
    WHERE card ->> 'username' = 'page-two')) key),
  ARRAY['city', 'headline', 'name', 'photo', 'specialities', 'training', 'username', 'yearsExperience'],
  'visitors get only what the card shows');
RESET ROLE;
SELECT tests.login('coach');
SELECT public.save_coach_portfolio(tests.page('page-two'), false);
SELECT is(tests.featured(), '{}', 'an unpublished page leaves the home page');
SELECT public.save_coach_portfolio(tests.page('page-two'), true);
SELECT is(tests.featured(), '{page-two}', 'and returns with the page');
RESET ROLE;
SELECT tests.login('admin', 'aal2');
SELECT public.admin_set_portfolio_hidden(tests.id('coach'), true, 'Test');
SELECT is(tests.featured(), '{}', 'so does a hidden one');
SELECT public.admin_set_portfolio_hidden(tests.id('coach'), false);
SELECT public.admin_set_portfolio_featured(tests.id('coach'), false);
SELECT is(tests.featured(), '{}', 'an admin takes them off');
SELECT is(tests.visit('page-two'), 'page-two', 'and their page stays up');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
