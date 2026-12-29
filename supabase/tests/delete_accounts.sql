-- Deleting accounts (pgTAP). See security_hardening.sql for setup.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
CREATE SCHEMA IF NOT EXISTS tests;
GRANT USAGE ON SCHEMA tests TO authenticated;

SELECT plan(33);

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

CREATE FUNCTION tests.workout_json(p_name text) RETURNS jsonb
LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object('name', p_name, 'days', jsonb_build_array(jsonb_build_object(
    'name', 'Day 1', 'exercises', jsonb_build_array(jsonb_build_object(
      'exerciseId', tests.id('exercise'), 'sets', 3, 'reps', '8-12')))))
$$;

CREATE FUNCTION tests.diet_json(p_name text) RETURNS jsonb
LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object('name', p_name, 'meals', jsonb_build_array(jsonb_build_object(
    'name', 'Breakfast', 'foods', jsonb_build_array(jsonb_build_object(
      'foodId', tests.id('food'), 'quantity', 2)))))
$$;

INSERT INTO tests.ids VALUES
  ('admin', gen_random_uuid()), ('admin2', gen_random_uuid()), ('coach', gen_random_uuid()),
  ('new', gen_random_uuid()), ('client', gen_random_uuid()), ('former', gen_random_uuid()),
  ('exercise', gen_random_uuid()), ('unused exercise', gen_random_uuid()), ('food', gen_random_uuid());

INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data)
SELECT id, key || '@delete.test', 'authenticated', 'authenticated', jsonb_build_object('full_name', key)
FROM tests.ids WHERE key NOT IN ('exercise', 'unused exercise', 'food');
INSERT INTO public.platform_admins (user_id) VALUES (tests.id('admin')), (tests.id('admin2'));

SELECT tests.as_service();
SELECT public.admin_set_user_role(tests.id(key), 'coach') FROM tests.ids WHERE key IN ('coach', 'new');
UPDATE public.coach_access SET status = 'approved' WHERE coach_id IN (tests.id('coach'), tests.id('new'));
INSERT INTO public.coach_clients (coach_id, client_id)
VALUES (tests.id('coach'), tests.id('client')), (tests.id('coach'), tests.id('former'));
INSERT INTO public.client_invitations
  (coach_id, email, full_name, token_hash, expires_at, status, accepted_at, accepted_by)
VALUES
  (tests.id('coach'), 'client@delete.test', 'client', repeat('a', 64), now() + interval '1 day',
   'accepted', now(), tests.id('client')),
  -- Joined with one address and changed it since.
  (tests.id('coach'), 'before@delete.test', 'client', repeat('b', 64), now() + interval '1 day',
   'accepted', now(), tests.id('client')),
  (tests.id('new'), 'Client@delete.test', 'client', repeat('c', 64), now() + interval '1 day',
   'pending', NULL, NULL),
  (tests.id('coach'), 'former@delete.test', 'former', repeat('d', 64), now() + interval '1 day',
   'accepted', now(), tests.id('former'));

-- The coach publishes plans with their own exercise and food. The clients log
-- the first version; the coach publishes two more, and one plan nobody uses.
SELECT tests.login('coach');
INSERT INTO public.exercises (id, owner_coach_id, name) VALUES
  (tests.id('exercise'), tests.id('coach'), 'Sled Push'),
  (tests.id('unused exercise'), tests.id('coach'), 'Never Used');
INSERT INTO public.foods (id, owner_coach_id, name, calories)
VALUES (tests.id('food'), tests.id('coach'), 'Ragi Dosa', 133);
INSERT INTO tests.ids SELECT 'workout', public.save_workout_plan(NULL, tests.workout_json('Logged'), true);
INSERT INTO tests.ids SELECT 'diet', public.save_diet_plan(NULL, tests.diet_json('Logged'), true);
INSERT INTO tests.ids SELECT 'unused', public.save_workout_plan(NULL, tests.workout_json('Unused'), true);
SELECT public.set_workout_plan_clients(tests.id('workout'), ARRAY[tests.id('client'), tests.id('former')]);
SELECT public.set_diet_plan_clients(tests.id('diet'), ARRAY[tests.id('client'), tests.id('former')]);
RESET ROLE;

CREATE FUNCTION tests.log_as(p_key text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_session uuid;
BEGIN
  PERFORM tests.login(p_key);
  INSERT INTO public.workout_sessions (client_id, workout_assignment_id, workout_revision_day_id)
  SELECT a.client_id, a.id, d.id
  FROM public.workout_assignments a
  JOIN public.workout_revision_days d ON d.revision_id = a.workout_plan_revision_id
  RETURNING id INTO v_session;
  INSERT INTO public.exercise_set_logs (workout_session_id, workout_revision_exercise_id, set_number, actual_reps)
  SELECT v_session, id, 1, 10 FROM public.workout_revision_exercises;
  PERFORM public.save_meal_log(id, (timezone('utc', now()))::date, true, '{}') FROM public.diet_revision_meals;
  INSERT INTO public.progress_entries (client_id, recorded_at, body_weight)
  VALUES (tests.id(p_key), current_date, 70);
  RESET ROLE;
END $$;
SELECT tests.log_as('client');
SELECT tests.log_as('former');
INSERT INTO public.progress_photos (id, client_id, taken_on, angle)
VALUES (gen_random_uuid(), tests.id('client'), current_date, 'front');

SELECT tests.login('coach');
SELECT public.save_workout_plan(tests.id('workout'), tests.workout_json('Second'), true);
SELECT public.save_workout_plan(tests.id('workout'), tests.workout_json('Third'), true);
RESET ROLE;

-- Only a fully signed-in admin, and never on an admin
SELECT tests.login('coach', 'aal2');
SELECT throws_ok(format('SELECT public.%s', call), '42501', NULL, 'a coach cannot call ' || call)
FROM unnest(ARRAY['admin_check_delete_account(tests.id(''client''))',
  'admin_delete_account(tests.id(''client''), ''x'')']) call;
SELECT throws_ok(format('SELECT public.%s', call), '42501', NULL, 'nobody can call ' || call)
FROM unnest(ARRAY['delete_coach_work(tests.id(''coach''))', 'clean_up_account()']) call;
RESET ROLE;
SELECT tests.login('admin');
SELECT throws_ok($$SELECT public.admin_delete_account(tests.id('client'), 'x')$$,
  '42501', NULL, 'no code, no deleting');
RESET ROLE;
SELECT tests.login('admin', 'aal2');
SELECT throws_ok(format('SELECT public.admin_check_delete_account(tests.id(%L))', key),
  '55000', NULL, 'an admin cannot start deleting ' || key) FROM unnest(ARRAY['admin', 'admin2']) key;
SELECT throws_ok(format('SELECT public.admin_delete_account(tests.id(%L), ''x'')', key),
  '55000', NULL, 'an admin cannot delete ' || key) FROM unnest(ARRAY['admin', 'admin2']) key;
SELECT throws_ok($$SELECT public.admin_delete_account(gen_random_uuid(), 'x')$$,
  '55000', NULL, 'or someone who does not exist');
SELECT throws_ok($$SELECT public.admin_delete_account(tests.id('client'), ' ')$$,
  '22023', NULL, 'deleting needs a reason');

-- A client
SELECT lives_ok($$SELECT public.admin_delete_account(tests.id('client'), 'They asked')$$,
  'a client with an accepted invitation, logs and photos is deleted');
RESET ROLE;
SELECT is_empty($$SELECT 1 FROM auth.users WHERE id = tests.id('client')$$, 'their sign-in is gone');
SELECT is_empty($$
  SELECT 1 FROM public.profiles WHERE id = tests.id('client')
  UNION ALL SELECT 1 FROM public.coach_clients WHERE client_id = tests.id('client')
  UNION ALL SELECT 1 FROM public.workout_sessions WHERE client_id = tests.id('client')
  UNION ALL SELECT 1 FROM public.meal_logs WHERE client_id = tests.id('client')
  UNION ALL SELECT 1 FROM public.workout_assignments WHERE client_id = tests.id('client')
  UNION ALL SELECT 1 FROM public.diet_assignments WHERE client_id = tests.id('client')
  UNION ALL SELECT 1 FROM public.progress_entries WHERE client_id = tests.id('client')
  UNION ALL SELECT 1 FROM public.progress_photos WHERE client_id = tests.id('client')$$,
  'and everything of theirs');
SELECT is_empty($$SELECT 1 FROM public.client_invitations WHERE full_name = 'client'$$,
  'with every invitation that names them');
SELECT isnt_empty($$SELECT 1 FROM public.client_invitations WHERE full_name = 'former'$$,
  'and nobody else''s');
SELECT is((SELECT count(*) FROM public.workout_plan_revisions WHERE published_by = tests.id('coach')),
  4::bigint, 'their coach keeps every plan');

-- A coach
SELECT tests.login('admin', 'aal2');
SELECT throws_ok($$SELECT public.admin_check_delete_account(tests.id('coach'))$$,
  '23503', NULL, 'a coach with a client is not deleted');
RESET ROLE;
UPDATE public.coach_clients SET status = 'inactive' WHERE client_id = tests.id('former');
SELECT tests.login('admin', 'aal2');
SELECT throws_ok($$SELECT public.admin_delete_account(tests.id('coach'), 'x')$$,
  '23503', NULL, 'even an inactive one');
RESET ROLE;
SELECT throws_ok($$DELETE FROM auth.users WHERE id = tests.id('coach')$$,
  '23503', NULL, 'or from outside the admin app');
SELECT tests.login('admin', 'aal2');
SELECT public.admin_move_client(tests.id('former'), tests.id('new'), 'Coach is leaving');
SELECT lives_ok($$SELECT public.admin_delete_account(tests.id('coach'), 'They asked')$$,
  'a coach with published plans is deleted once their clients have moved');
RESET ROLE;
SELECT is_empty($$SELECT 1 FROM auth.users WHERE id = tests.id('coach')
  UNION ALL SELECT 1 FROM public.profiles WHERE id = tests.id('coach')
  UNION ALL SELECT 1 FROM public.coach_access WHERE coach_id = tests.id('coach')
  UNION ALL SELECT 1 FROM public.client_invitations WHERE coach_id = tests.id('coach')$$,
  'nothing says who they were');
SELECT is_empty($$SELECT 1 FROM public.workout_plans WHERE id = tests.id('unused')
  UNION ALL SELECT 1 FROM public.workout_days WHERE workout_plan_id = tests.id('workout')
  UNION ALL SELECT 1 FROM public.exercises WHERE id = tests.id('unused exercise')$$,
  'work nobody logged is gone');
SELECT is_empty($$SELECT 1 FROM public.workout_plan_revisions WHERE name = 'Second'
  AND workout_plan_id = tests.id('workout')$$, 'with the versions nobody used');

SELECT tests.login('former');
SELECT results_eq(
  $$SELECT r.name, d.day_name, e.name, l.actual_reps
    FROM public.workout_sessions s
    JOIN public.workout_revision_days d ON d.id = s.workout_revision_day_id
    JOIN public.workout_plan_revisions r ON r.id = d.revision_id
    JOIN public.exercise_set_logs l ON l.workout_session_id = s.id
    JOIN public.workout_revision_exercises x ON x.id = l.workout_revision_exercise_id
    JOIN public.exercises e ON e.id = x.exercise_id$$,
  $$VALUES ('Logged', 'Day 1', 'Sled Push', 10)$$, 'their former client still sees the workout');
SELECT results_eq(
  $$SELECT m.name, f.name, i.actual_calories
    FROM public.meal_logs l
    JOIN public.diet_revision_meals m ON m.id = l.diet_revision_meal_id
    JOIN public.meal_log_items i ON i.meal_log_id = l.id
    JOIN public.foods f ON f.id = i.food_id$$,
  $$VALUES ('Breakfast', 'Ragi Dosa', 266.00)$$, 'and the meal');
RESET ROLE;
SELECT tests.login('new');
SELECT is_empty($$SELECT 1 FROM public.exercises WHERE id = tests.id('exercise')
  UNION ALL SELECT 1 FROM public.foods WHERE id = tests.id('food')$$,
  'the exercise and food do not join the shared library');
SELECT throws_ok(
  $$SELECT public.save_workout_plan(NULL, tests.workout_json('Mine'), true)$$,
  NULL, NULL, 'or become usable by other coaches');
RESET ROLE;

-- The last client who needed those plans
SELECT tests.login('admin', 'aal2');
SELECT public.admin_delete_account(tests.id('former'), 'They asked too');
SELECT results_eq(
  $$SELECT action, reason, admin_name, target_name FROM public.admin_list_actions(4)$$,
  $$VALUES ('delete_client', 'They asked too', 'admin', NULL),
           ('delete_coach', 'They asked', 'admin', NULL),
           ('move_client', 'Coach is leaving', 'admin', NULL),
           ('delete_client', 'They asked', 'admin', NULL)$$, 'all of it is logged, without names');
RESET ROLE;
SELECT is_empty($$SELECT 1 FROM public.workout_plans WHERE coach_id = tests.id('coach')
  UNION ALL SELECT 1 FROM public.workout_plan_revisions WHERE published_by = tests.id('coach')
  UNION ALL SELECT 1 FROM public.diet_plans WHERE coach_id = tests.id('coach')
  UNION ALL SELECT 1 FROM public.diet_plan_revisions WHERE published_by = tests.id('coach')
  UNION ALL SELECT 1 FROM public.exercises WHERE owner_coach_id = tests.id('coach')
  UNION ALL SELECT 1 FROM public.foods WHERE owner_coach_id = tests.id('coach')$$,
  'then the deleted coach''s plans, exercises and foods go too');

-- Deleting an account doesn't leave published versions open to change
SELECT tests.login('new');
INSERT INTO tests.ids SELECT 'mine', public.save_workout_plan(NULL,
  jsonb_set(tests.workout_json('Mine'), '{days,0,exercises,0,exerciseId}',
    to_jsonb((SELECT id FROM public.exercises WHERE owner_coach_id IS NULL ORDER BY name LIMIT 1))), true);
SELECT throws_ok($$DELETE FROM public.workout_plan_revisions$$,
  'P0001', 'published plan revisions are immutable', 'published versions are still immutable');
RESET ROLE;

-- From the Supabase dashboard
SELECT set_config('request.jwt.claims', '', true);
SELECT lives_ok($$DELETE FROM auth.users WHERE id = tests.id('new')$$,
  'a coach with published plans can also be deleted outside the admin app');
SELECT is_empty($$SELECT 1 FROM public.workout_plans WHERE coach_id = tests.id('new')$$,
  'with the same cleaning up');

SELECT * FROM finish();
ROLLBACK;
