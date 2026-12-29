-- Exercise videos (pgTAP). See security_hardening.sql for setup.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
CREATE SCHEMA IF NOT EXISTS tests;
GRANT USAGE ON SCHEMA tests TO authenticated, anon;

SELECT plan(14);

CREATE TABLE tests.ids (key text PRIMARY KEY, id uuid NOT NULL);
GRANT SELECT ON tests.ids TO authenticated, anon;

CREATE FUNCTION tests.id(p_key text) RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT id FROM tests.ids WHERE key = p_key $$;

CREATE FUNCTION tests.login(p_key text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', tests.id(p_key), 'role', 'authenticated', 'aal', 'aal2')::text,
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

INSERT INTO tests.ids VALUES
  ('admin', gen_random_uuid()), ('coach', gen_random_uuid()), ('rival', gen_random_uuid()),
  ('client', gen_random_uuid()), ('other', gen_random_uuid());
INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data)
SELECT id, key || '@videos.test', 'authenticated', 'authenticated', '{}'::jsonb FROM tests.ids;
INSERT INTO public.platform_admins (user_id) VALUES (tests.id('admin'));

SELECT tests.as_service();
SELECT public.admin_set_user_role(tests.id(key), 'coach') FROM tests.ids WHERE key IN ('coach', 'rival');
UPDATE public.coach_access SET status = 'approved' WHERE coach_id IN (tests.id('coach'), tests.id('rival'));
INSERT INTO public.coach_clients (coach_id, client_id) VALUES
  (tests.id('coach'), tests.id('client')), (tests.id('rival'), tests.id('other'));
INSERT INTO tests.ids VALUES ('shared', gen_random_uuid()), ('own', gen_random_uuid()), ('theirs', gen_random_uuid());
INSERT INTO public.exercises (id, owner_coach_id, name) VALUES
  (tests.id('shared'), NULL, 'Test shared lift'),
  (tests.id('own'), tests.id('coach'), 'Test own lift'),
  (tests.id('theirs'), tests.id('rival'), 'Test rival lift');

CREATE FUNCTION tests.add(p_coach text, p_exercise text, p_video text DEFAULT 'aqz-KE-bpKQ') RETURNS void
LANGUAGE sql AS $$
  INSERT INTO public.exercise_videos (coach_id, exercise_id, youtube_id)
  VALUES (tests.id(p_coach), tests.id(p_exercise), p_video)
$$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests TO authenticated, anon;

SELECT tests.login('coach');
SELECT lives_ok($$SELECT tests.add('coach', 'shared')$$, 'a coach adds a video to a shared exercise');
SELECT lives_ok($$SELECT tests.add('coach', 'own')$$, 'and to their own');
SELECT throws_ok($$SELECT tests.add('coach', 'theirs')$$, '42501', NULL, 'but not to another coach''s');
SELECT throws_ok($$SELECT tests.add('rival', 'shared')$$, '42501', NULL, 'or in another coach''s name');
SELECT throws_ok($$UPDATE public.exercise_videos SET youtube_id = 'https://x.y'$$, '23514', NULL,
  'only a YouTube id is stored');
SELECT throws_ok($$UPDATE public.exercise_videos SET exercise_id = tests.id('theirs')
  WHERE exercise_id = tests.id('own')$$, '42501', NULL, 'and it can''t be moved to another coach''s exercise');

SELECT tests.as_service();
SELECT tests.login('rival');
SELECT is((SELECT count(*) FROM public.exercise_videos), 0::bigint, 'another coach doesn''t see them');
DELETE FROM public.exercise_videos;

SELECT tests.as_service();
SELECT tests.login('client');
SELECT is((SELECT count(*) FROM public.exercise_videos), 2::bigint, 'the client does');
SELECT throws_ok($$SELECT tests.add('client', 'shared')$$, '42501', NULL, 'but can''t add one');
DELETE FROM public.exercise_videos;

SELECT tests.as_service();
SELECT is((SELECT count(*) FROM public.exercise_videos), 2::bigint, 'nobody else could delete them');
SELECT tests.login('other');
SELECT is((SELECT count(*) FROM public.exercise_videos), 0::bigint, 'another coach''s client doesn''t see them');

SELECT tests.as_service();
UPDATE public.coach_access SET status = 'suspended' WHERE coach_id = tests.id('coach');
SELECT tests.login('coach');
SELECT throws_ok($$UPDATE public.exercise_videos SET start_seconds = -1; SELECT tests.add('coach', 'own')$$,
  '42501', NULL, 'a suspended coach can''t add videos');

SELECT tests.as_service();
SET LOCAL ROLE anon;
SELECT throws_ok($$SELECT * FROM public.exercise_videos$$, '42501', NULL, 'signed-out visitors can''t read them');
RESET ROLE;

DELETE FROM public.exercises WHERE id = tests.id('own');
SELECT is((SELECT count(*) FROM public.exercise_videos), 1::bigint, 'deleting an exercise takes its video along');

SELECT * FROM finish();
ROLLBACK;
