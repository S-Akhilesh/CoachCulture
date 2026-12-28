-- FormFit meal logging tests (pgTAP). See security_hardening.sql for setup.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
CREATE SCHEMA IF NOT EXISTS tests;
GRANT USAGE ON SCHEMA tests TO authenticated;

SELECT plan(14);

CREATE TABLE tests.ids (key text PRIMARY KEY, id uuid NOT NULL);
GRANT SELECT, INSERT ON tests.ids TO authenticated;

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
  ('coach', gen_random_uuid()), ('client', gen_random_uuid()), ('other', gen_random_uuid());

INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data)
SELECT id, key || '@meals.test', 'authenticated', 'authenticated', '{}'::jsonb
FROM tests.ids;

SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT public.admin_set_user_role(tests.id('coach'), 'coach');
UPDATE public.coach_access SET status = 'approved';
INSERT INTO public.coach_clients (coach_id, client_id)
VALUES (tests.id('coach'), tests.id('client')), (tests.id('coach'), tests.id('other'));
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

CREATE FUNCTION tests.plan_json(p_name text) RETURNS jsonb
LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object('name', p_name, 'meals', jsonb_build_array(jsonb_build_object(
    'name', p_name, 'foods', (
      SELECT jsonb_agg(jsonb_build_object('foodId', id, 'quantity', 2))
      FROM (SELECT id FROM public.foods WHERE owner_coach_id IS NULL AND calories > 0 ORDER BY name LIMIT 2) f))))
$$;

CREATE FUNCTION tests.today() RETURNS date
LANGUAGE sql STABLE AS $$ SELECT (timezone('utc', now()))::date $$;

SELECT tests.login('coach');
INSERT INTO tests.ids SELECT 'plan', public.save_diet_plan(NULL, tests.plan_json('First'), true);
SELECT public.set_diet_plan_clients(tests.id('plan'), ARRAY[tests.id('client')]);
RESET ROLE;

INSERT INTO tests.ids
SELECT 'meal', m.id FROM public.diet_revision_meals m
JOIN public.diet_assignments a ON a.diet_plan_revision_id = m.revision_id
WHERE a.client_id = tests.id('client');
INSERT INTO tests.ids
SELECT 'food', id FROM public.diet_revision_food_items
WHERE revision_meal_id = tests.id('meal') ORDER BY item_order LIMIT 1;

SELECT tests.login('client');
SELECT lives_ok(
  $$SELECT public.save_meal_log(tests.id('meal'), tests.today(), true,
      jsonb_build_object(tests.id('food')::text, 0.5))$$,
  'client logs a meal');
SELECT results_eq(
  $$SELECT actual_quantity FROM public.meal_log_items ORDER BY actual_quantity$$,
  $$VALUES (0.5::numeric), (2::numeric)$$,
  'changed quantity is kept and the other food is as prescribed');
SELECT ok(
  (SELECT bool_and(i.actual_calories = round(f.calories * i.actual_quantity, 2))
   FROM public.meal_log_items i JOIN public.foods f ON f.id = i.food_id),
  'calories come from the food library');
SELECT public.save_meal_log(tests.id('meal'), tests.today(), true, '{}');
SELECT is((SELECT count(*)::int FROM public.meal_logs), 1, 'saving again updates the same log');
SELECT throws_ok(
  $$SELECT public.save_meal_log(tests.id('meal'), tests.today() - 5, true, '{}')$$,
  'P0001', 'meals can only be logged for today', 'client cannot backfill old days');
SELECT throws_ok(
  $$SELECT public.save_meal_log(tests.id('meal'), tests.today(), true,
      jsonb_build_object(tests.id('food')::text, -1))$$,
  '23514', NULL, 'negative quantities are rejected');
RESET ROLE;

SELECT tests.login('other');
SELECT throws_ok(
  $$SELECT public.save_meal_log(tests.id('meal'), tests.today(), true, '{}')$$,
  'P0001', 'meal is not in your current plan', 'another client cannot log this meal');
SELECT is((SELECT count(*)::int FROM public.meal_logs), 0, 'another client sees no meal logs');
RESET ROLE;

SELECT tests.login('coach');
SELECT is((SELECT count(*)::int FROM public.meal_log_items), 2, 'the coach sees what was eaten');
SELECT throws_ok(
  $$SELECT public.save_meal_log(tests.id('meal'), tests.today(), true, '{}')$$,
  'P0001', 'only clients can log meals', 'a coach cannot log for a client');
SELECT public.save_diet_plan(tests.id('plan'), tests.plan_json('Second'), true);
RESET ROLE;

SELECT tests.login('client');
SELECT is(
  (SELECT name FROM public.diet_revision_meals WHERE id = tests.id('meal')),
  'First', 'client still reads the meal they logged after a coach edit');
SELECT lives_ok(
  $$SELECT public.save_meal_log(tests.id('meal'), tests.today(), false, '{}')$$,
  'client can still correct that log');
SELECT is((SELECT status::text FROM public.meal_logs), 'pending', 'and it is no longer marked eaten');
SELECT throws_ok(
  $$SELECT public.save_meal_log(tests.id('meal'), tests.today() + 1, true, '{}')$$,
  'P0001', 'meal is not in your current plan', 'a new log needs the current plan');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
