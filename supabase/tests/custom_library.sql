-- FormFit custom exercises and foods tests (pgTAP). See security_hardening.sql for setup.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
CREATE SCHEMA IF NOT EXISTS tests;
GRANT USAGE ON SCHEMA tests TO authenticated;

SELECT plan(14);

CREATE TABLE tests.ids (key text PRIMARY KEY, id uuid NOT NULL);
GRANT SELECT ON tests.ids TO authenticated;

CREATE FUNCTION tests.id(p_key text) RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT id FROM tests.ids WHERE key = p_key $$;

CREATE FUNCTION tests.login(p_key text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', tests.id(p_key), 'role', 'authenticated')::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', tests.id(p_key)::text, true);
  SET LOCAL ROLE authenticated;
END $$;

INSERT INTO tests.ids VALUES
  ('coach', gen_random_uuid()), ('rival', gen_random_uuid()),
  ('client', gen_random_uuid()), ('stranger', gen_random_uuid());

INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data)
SELECT id, key || '@library.test', 'authenticated', 'authenticated', '{}'::jsonb
FROM tests.ids;

SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT public.admin_set_user_role(tests.id('coach'), 'coach');
SELECT public.admin_set_user_role(tests.id('rival'), 'coach');
UPDATE public.coach_access SET status = 'approved';
INSERT INTO public.coach_clients (coach_id, client_id)
VALUES (tests.id('coach'), tests.id('client')), (tests.id('rival'), tests.id('stranger'));
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

SELECT tests.login('coach');
SELECT lives_ok(
  $$INSERT INTO public.exercises (owner_coach_id, name, muscle_group)
    VALUES (tests.id('coach'), 'Sled Push', 'Conditioning')$$,
  'coach adds an exercise with a new category');
SELECT lives_ok(
  $$INSERT INTO public.foods (owner_coach_id, name, calories, micronutrients)
    VALUES (tests.id('coach'), 'Ragi Dosa', 133, '{"iron": 3.9}')$$,
  'coach adds a food with micronutrients');
SELECT throws_ok(
  $$INSERT INTO public.foods (owner_coach_id, name) VALUES (tests.id('coach'), 'RAGI dosa')$$,
  '23505', NULL, 'a coach cannot have the same food twice');
SELECT throws_ok(
  $$INSERT INTO public.exercises (owner_coach_id, name) VALUES (tests.id('coach'), 'sled push')$$,
  '23505', NULL, 'a coach cannot have the same exercise twice');
SELECT throws_ok(
  $$INSERT INTO public.foods (owner_coach_id, name, micronutrients)
    VALUES (tests.id('coach'), 'Bad', '[1]')$$,
  '23514', NULL, 'micronutrients must be an object');
SELECT throws_ok(
  $$INSERT INTO public.foods (owner_coach_id, name) VALUES (NULL, 'Shared by a coach')$$,
  '42501', NULL, 'a coach cannot add to the shared library');
SELECT is_empty(
  $$UPDATE public.foods SET calories = 1 WHERE owner_coach_id IS NULL RETURNING id$$,
  'a coach cannot change shared foods');
RESET ROLE;

SELECT tests.login('client');
SELECT results_eq(
  $$SELECT name FROM public.foods WHERE owner_coach_id IS NOT NULL$$,
  $$VALUES ('Ragi Dosa')$$, 'the coach''s client sees the food');
SELECT throws_ok(
  $$INSERT INTO public.foods (owner_coach_id, name) VALUES (tests.id('client'), 'Mine')$$,
  NULL, NULL, 'a client cannot add foods');
RESET ROLE;

SELECT tests.login('stranger');
SELECT is_empty(
  $$SELECT id FROM public.foods WHERE owner_coach_id IS NOT NULL$$,
  'another coach''s client does not see the food');
RESET ROLE;

SELECT tests.login('rival');
SELECT is_empty(
  $$SELECT id FROM public.exercises WHERE owner_coach_id IS NOT NULL$$,
  'another coach does not see the exercise');
SELECT is_empty(
  $$DELETE FROM public.foods WHERE owner_coach_id IS NOT NULL RETURNING id$$,
  'another coach cannot delete the food');
SELECT throws_ok(
  $$INSERT INTO public.foods (owner_coach_id, name) VALUES (tests.id('coach'), 'Planted')$$,
  NULL, NULL, 'a coach cannot add foods for another coach');
SELECT lives_ok(
  $$INSERT INTO public.foods (owner_coach_id, name) VALUES (tests.id('rival'), 'Ragi Dosa')$$,
  'two coaches can use the same name');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
