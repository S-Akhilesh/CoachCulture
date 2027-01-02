-- Admin access, coach approval and the action log (pgTAP). See security_hardening.sql for setup.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
CREATE SCHEMA IF NOT EXISTS tests;
GRANT USAGE ON SCHEMA tests TO authenticated;

SELECT plan(46);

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
  ('admin', gen_random_uuid()), ('coach', gen_random_uuid()),
  ('client', gen_random_uuid()), ('other', gen_random_uuid());

INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data)
SELECT id, key || '@admin.test', 'authenticated', 'authenticated', '{}'::jsonb
FROM tests.ids;
INSERT INTO public.platform_admins (user_id) VALUES (tests.id('admin'));

SELECT tests.as_service();
SELECT public.admin_set_user_role(tests.id('coach'), 'coach');
SELECT is(
  (SELECT status::text FROM public.coach_access WHERE coach_id = tests.id('coach')),
  'pending', 'a new coach waits for approval');
SELECT is_empty(
  $$SELECT 1 FROM public.coach_access WHERE coach_id = tests.id('client')$$,
  'a client has no coach access');

-- While pending
SELECT throws_ok(
  $$INSERT INTO public.coach_clients (coach_id, client_id) VALUES (tests.id('coach'), tests.id('client'))$$,
  '42501', NULL, 'nobody can be linked to a pending coach');
SELECT throws_ok(
  $$INSERT INTO public.client_invitations (coach_id, email, full_name, token_hash, expires_at)
    VALUES (tests.id('coach'), 'x@admin.test', 'X', repeat('a', 64), now() + interval '1 day')$$,
  '42501', NULL, 'a pending coach cannot invite');
SELECT tests.login('coach');
SELECT ok(NOT public.is_coach(), 'a pending coach does not count as a coach');
SELECT throws_ok(
  $$SELECT public.save_workout_plan(NULL, tests.plan_json('First'), true)$$,
  NULL, NULL, 'a pending coach cannot save plans');
SELECT results_eq(
  $$SELECT status::text FROM public.coach_access$$, $$VALUES ('pending')$$,
  'a coach can read their own status');
SELECT throws_ok(
  $$UPDATE public.coach_access SET status = 'approved'$$,
  '42501', NULL, 'a coach cannot approve themselves');
SELECT throws_ok(
  $$SELECT public.admin_set_coach_status(tests.id('coach'), 'approved')$$,
  '42501', NULL, 'a coach cannot call the admin function');
SELECT throws_ok(
  $$SELECT public.admin_set_coach_status(tests.id('coach'), 'approved') /* aal2 */
    FROM (SELECT set_config('request.jwt.claims',
      json_build_object('sub', tests.id('coach'), 'role', 'authenticated', 'aal', 'aal2')::text, true)) s$$,
  '42501', NULL, 'an authenticator code alone does not make an admin');
SELECT throws_ok(
  $$INSERT INTO public.platform_admins (user_id) VALUES (tests.id('coach'))$$,
  '42501', NULL, 'nobody can make themselves an admin');
SELECT throws_ok($$SELECT public.save_heard_from('a bot')$$,
  '23514', NULL, 'how they heard about us is one of the choices');
SELECT public.save_heard_from('other', '  A gym poster ');
SELECT public.save_heard_from('instagram');
SELECT results_eq($$SELECT heard_from, heard_from_detail, status::text FROM public.coach_access$$,
  $$VALUES ('other', 'A gym poster', 'pending')$$, 'a waiting coach answers once, and nothing else changes');
RESET ROLE;

-- An admin with only a password
SELECT tests.login('admin');
SELECT ok(NOT public.is_admin(), 'a password alone is not admin access');
SELECT throws_ok($$SELECT * FROM public.admin_list_coaches()$$,
  '42501', NULL, 'no list without a code');
SELECT throws_ok($$SELECT * FROM public.admin_count_coaches()$$,
  '42501', NULL, 'no counts without a code');
SELECT throws_ok($$SELECT * FROM public.admin_list_actions()$$,
  '42501', NULL, 'no log without a code');
SELECT throws_ok($$SELECT * FROM public.admin_heard_from()$$,
  '42501', NULL, 'no answers without a code');
SELECT throws_ok($$SELECT public.admin_set_coach_status(tests.id('coach'), 'approved')$$,
  '42501', NULL, 'no approving without a code');
RESET ROLE;

-- An admin with a code
SELECT tests.login('admin', 'aal2');
SELECT ok(public.is_admin(), 'password and code give admin access');
SELECT results_eq(
  $$SELECT email, status::text, matches FROM public.admin_list_coaches('pending', 'COACH@admin')$$,
  $$VALUES ('coach@admin.test', 'pending', 1::bigint)$$, 'an admin finds the pending coach');
SELECT results_eq($$SELECT heard_from, heard_from_detail FROM public.admin_list_coaches('pending', 'coach@admin')$$,
  $$VALUES ('other', 'A gym poster')$$, 'with how they heard about us');
SELECT ok((SELECT total >= 1 FROM public.admin_heard_from() WHERE source = 'other'), 'which is counted');
SELECT is((SELECT count(*) FROM public.admin_heard_from()),
  (SELECT count(DISTINCT source) FROM public.admin_heard_from()), 'one row for each answer');
SELECT is_empty($$SELECT 1 FROM public.admin_list_coaches('pending', 'coach@admin', 25, 0, true)$$,
  'but not among those who have signed in');
SELECT isnt_empty($$SELECT 1 FROM public.admin_list_coaches('pending', 'coach@admin', 25, 0, false)$$,
  'only among those who never have');
SELECT ok((SELECT never_signed_in >= 1 AND never_signed_in <= total
  FROM public.admin_count_coaches() WHERE status = 'pending'), 'who are counted separately');
SELECT set_config('tests.waiting', coaches_waiting::text, true) FROM public.admin_overview();
RESET ROLE;
UPDATE auth.users SET last_sign_in_at = now() WHERE id = tests.id('coach');
SELECT tests.login('admin', 'aal2');
SELECT isnt_empty($$SELECT 1 FROM public.admin_list_coaches('pending', 'coach@admin', 25, 0, true)$$,
  'signing in moves them');
SELECT is((SELECT coaches_waiting FROM public.admin_overview()),
  current_setting('tests.waiting')::bigint + 1, 'and only then counts them as waiting');
SELECT is_empty($$SELECT 1 FROM public.admin_list_coaches('pending', 'coach@admin', 25, 0, false)$$,
  'for good');
SELECT is_empty($$SELECT 1 FROM public.admin_list_coaches(NULL, 'client@admin.test')$$,
  'clients are not listed as coaches');
SELECT throws_ok($$SELECT public.admin_set_coach_status(tests.id('coach'), 'suspended', 'x')$$,
  '55000', NULL, 'a pending coach cannot be suspended');
SELECT throws_ok($$SELECT public.admin_set_coach_status(tests.id('coach'), 'rejected', '  ')$$,
  '22023', NULL, 'rejecting needs a reason');
SELECT lives_ok($$SELECT public.admin_set_coach_status(tests.id('coach'), 'approved')$$,
  'an admin approves the coach');
SELECT is_empty($$SELECT 1 FROM public.progress_entries$$, 'an admin sees no client health data');
RESET ROLE;

-- Approved: work as usual, then get suspended
SELECT tests.as_service();
INSERT INTO public.coach_clients (coach_id, client_id) VALUES (tests.id('coach'), tests.id('client'));
SELECT tests.login('coach');
INSERT INTO tests.ids SELECT 'plan', public.save_workout_plan(NULL, tests.plan_json('First'), true);
SELECT public.set_workout_plan_clients(tests.id('plan'), ARRAY[tests.id('client')]);
RESET ROLE;
SELECT tests.login('client');
INSERT INTO public.progress_entries (client_id, recorded_at, body_weight)
VALUES (tests.id('client'), current_date, 70);
RESET ROLE;
SELECT tests.login('admin', 'aal2');
SELECT public.admin_set_coach_status(tests.id('coach'), 'suspended', 'Unpaid');
RESET ROLE;

SELECT tests.login('coach');
SELECT is_empty($$SELECT 1 FROM public.workout_plans$$, 'a suspended coach cannot read plans');
SELECT is_empty($$SELECT 1 FROM public.workout_plan_revisions$$, 'or their published versions');
SELECT is_empty($$SELECT 1 FROM public.progress_entries$$, 'or a client''s progress');
SELECT is_empty($$SELECT 1 FROM public.profiles WHERE id = tests.id('client')$$, 'or a client''s profile');
SELECT throws_ok($$SELECT public.publish_workout_plan(tests.id('plan'))$$,
  '42501', NULL, 'or publish');
SELECT throws_ok($$SELECT public.assign_latest_workout_plan(tests.id('plan'), tests.id('client'), current_date, NULL)$$,
  '42501', NULL, 'or assign');
RESET ROLE;

SELECT tests.login('client');
SELECT isnt_empty($$SELECT 1 FROM public.workout_revision_days$$, 'their client keeps the plan');
RESET ROLE;

-- Log
SELECT tests.login('admin', 'aal2');
SELECT public.admin_set_coach_status(tests.id('coach'), 'approved');
SELECT results_eq(
  $$SELECT action, reason, target_name FROM public.admin_list_actions(3)$$,
  $$VALUES ('reactivate_coach', '', 'coach@admin.test'), ('suspend_coach', 'Unpaid', 'coach@admin.test'),
           ('approve_coach', '', 'coach@admin.test')$$, 'every change is logged, newest first');
SELECT throws_ok($$SELECT * FROM public.admin_actions$$, '42501', NULL, 'the log is only read through the app');
RESET ROLE;
SELECT throws_ok($$DELETE FROM public.admin_actions$$, 'P0001', NULL, 'the log cannot be deleted from');
SELECT throws_ok($$UPDATE public.admin_actions SET reason = ''$$, 'P0001', NULL, 'or changed');

SELECT * FROM finish();
ROLLBACK;
