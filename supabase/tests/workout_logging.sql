-- FormFit workout logging tests (pgTAP). See security_hardening.sql for setup.
--
-- Covers what 20261228120000 fixed: a workout started before the coach edits
-- the plan must stay readable and finishable afterwards.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
CREATE SCHEMA IF NOT EXISTS tests;
GRANT USAGE ON SCHEMA tests TO authenticated;

SELECT plan(12);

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
SELECT id, key || '@logging.test', 'authenticated', 'authenticated', '{}'::jsonb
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
  SELECT jsonb_build_object('name', p_name, 'days', jsonb_build_array(jsonb_build_object(
    'name', p_name, 'exercises', jsonb_build_array(jsonb_build_object(
      'exerciseId', (SELECT id FROM public.exercises WHERE owner_coach_id IS NULL ORDER BY name LIMIT 1),
      'sets', 3, 'reps', '8-12')))))
$$;

SELECT tests.login('coach');
INSERT INTO tests.ids SELECT 'plan', public.save_workout_plan(NULL, tests.plan_json('First'), true);
SELECT public.set_workout_plan_clients(tests.id('plan'), ARRAY[tests.id('client')]);
RESET ROLE;

INSERT INTO tests.ids
SELECT 'assignment', id FROM public.workout_assignments WHERE client_id = tests.id('client');
INSERT INTO tests.ids
SELECT 'day', d.id FROM public.workout_revision_days d
JOIN public.workout_assignments a ON a.workout_plan_revision_id = d.revision_id
WHERE a.id = tests.id('assignment');
INSERT INTO tests.ids
SELECT 'exercise', id FROM public.workout_revision_exercises WHERE revision_day_id = tests.id('day');
INSERT INTO tests.ids VALUES ('session', gen_random_uuid());

SELECT tests.login('client');
SELECT lives_ok(
  $$INSERT INTO public.workout_sessions (id, client_id, workout_assignment_id, workout_revision_day_id)
    VALUES (tests.id('session'), tests.id('client'), tests.id('assignment'), tests.id('day'))$$,
  'client starts a workout');
SELECT throws_ok(
  $$INSERT INTO public.workout_sessions (client_id, workout_assignment_id, workout_revision_day_id)
    VALUES (tests.id('client'), tests.id('assignment'), tests.id('day'))$$,
  '23505', NULL, 'only one open workout per day');
RESET ROLE;

SELECT tests.login('coach');
SELECT public.save_workout_plan(tests.id('plan'), tests.plan_json('Second'), true);
RESET ROLE;

SELECT isnt(
  (SELECT workout_plan_revision_id FROM public.workout_assignments WHERE id = tests.id('assignment')),
  (SELECT revision_id FROM public.workout_revision_days WHERE id = tests.id('day')),
  'the coach edit moved the assignment to a new revision');

SELECT tests.login('client');
SELECT is(
  (SELECT day_name FROM public.workout_revision_days WHERE id = tests.id('day')),
  'First', 'client still reads the day they are training');
SELECT is(
  (SELECT count(*)::int FROM public.workout_revision_exercises WHERE id = tests.id('exercise')),
  1, 'client still reads its exercises');
SELECT lives_ok(
  $$INSERT INTO public.exercise_set_logs
      (workout_session_id, workout_revision_exercise_id, set_number, actual_reps, actual_weight, is_completed)
    VALUES (tests.id('session'), tests.id('exercise'), 1, 10, 42.5, true)$$,
  'client logs a set after the edit');
SELECT lives_ok(
  $$UPDATE public.workout_sessions SET status = 'completed', completed_at = now()
    WHERE id = tests.id('session')$$,
  'client finishes the workout after the edit');
SELECT throws_ok(
  $$INSERT INTO public.workout_sessions (client_id, workout_assignment_id, workout_revision_day_id)
    VALUES (tests.id('client'), tests.id('assignment'), tests.id('day'))$$,
  'P0001', 'workout day must belong to the assigned plan revision',
  'a new workout cannot use the old revision');
RESET ROLE;

SELECT tests.login('other');
SELECT is((SELECT count(*)::int FROM public.workout_sessions), 0, 'another client sees no sessions');
SELECT is((SELECT count(*)::int FROM public.exercise_set_logs), 0, 'another client sees no sets');
SELECT is(
  (SELECT count(*)::int FROM public.workout_revision_days WHERE id = tests.id('day')),
  0, 'another client cannot read the plan day');
RESET ROLE;

SELECT tests.login('coach');
SELECT is(
  (SELECT actual_weight FROM public.exercise_set_logs WHERE workout_session_id = tests.id('session')),
  42.5, 'the coach sees the logged set');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
