-- Admin overview, clients, invitations and password help (pgTAP). See security_hardening.sql for setup.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
CREATE SCHEMA IF NOT EXISTS tests;
GRANT USAGE ON SCHEMA tests TO authenticated;

SELECT plan(37);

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
  ('admin', gen_random_uuid()), ('old', gen_random_uuid()), ('new', gen_random_uuid()),
  ('waiting', gen_random_uuid()), ('client', gen_random_uuid()), ('loner', gen_random_uuid()),
  ('invite', gen_random_uuid()), ('late', gen_random_uuid());

INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data)
SELECT id, key || '@move.test', 'authenticated', 'authenticated', '{}'::jsonb
FROM tests.ids WHERE key NOT IN ('invite', 'late');
INSERT INTO public.platform_admins (user_id) VALUES (tests.id('admin'));
UPDATE auth.users SET last_sign_in_at = now() WHERE id = tests.id('waiting');

SELECT tests.as_service();
SELECT public.admin_set_user_role(tests.id(key), 'coach') FROM tests.ids WHERE key IN ('old', 'new', 'waiting');
UPDATE public.coach_access SET status = 'approved' WHERE coach_id IN (tests.id('old'), tests.id('new'));
INSERT INTO public.coach_clients (coach_id, client_id, fitness_goal)
VALUES (tests.id('old'), tests.id('client'), 'Strength');
INSERT INTO public.client_invitations (id, coach_id, email, full_name, token_hash, created_at, expires_at)
VALUES
  (tests.id('invite'), tests.id('old'), 'invited@move.test', 'Invited', repeat('a', 64), now(), now() + interval '1 day'),
  (tests.id('late'), tests.id('old'), 'late@move.test', 'Late', repeat('b', 64), now() - interval '9 days', now() - interval '2 days');

-- The old coach works with the client
SELECT tests.login('old');
INSERT INTO public.coach_client_notes (coach_client_id, notes)
SELECT id, 'Private to the old coach' FROM public.coach_clients;
INSERT INTO tests.ids SELECT 'plan', public.save_workout_plan(NULL, tests.plan_json('First'), true);
SELECT public.set_workout_plan_clients(tests.id('plan'), ARRAY[tests.id('client')]);
RESET ROLE;
SELECT tests.login('client');
INSERT INTO public.progress_entries (client_id, recorded_at, body_weight)
VALUES (tests.id('client'), current_date, 70);
RESET ROLE;

-- Only a fully signed-in admin gets anything
SELECT tests.login('old', 'aal2');
SELECT throws_ok(format('SELECT * FROM public.%s', call), '42501', NULL, 'a coach cannot call ' || call)
FROM unnest(ARRAY[
  'admin_overview()', 'admin_quiet_coaches()', 'admin_list_clients()', 'admin_list_invitations()',
  'admin_move_client(tests.id(''client''), tests.id(''new''), ''x'')',
  'admin_cancel_invitation(tests.id(''invite''))',
  'admin_request_password_reset(tests.id(''client''))'
]) call;
SELECT throws_ok($$SELECT public.last_active_at(tests.id('client'))$$,
  '42501', NULL, 'a coach cannot look up when someone was active');
RESET ROLE;
SELECT tests.login('admin');
SELECT throws_ok(format('SELECT * FROM public.%s', call), '42501', NULL, 'no code, no ' || call)
FROM unnest(ARRAY[
  'admin_overview()', 'admin_list_clients()', 'admin_list_invitations()',
  'admin_move_client(tests.id(''client''), tests.id(''new''), ''x'')',
  'admin_request_password_reset(tests.id(''client''))'
]) call;
RESET ROLE;

-- Lists
SELECT tests.login('admin', 'aal2');
SELECT ok((SELECT coaches >= 2 AND coaches_waiting >= 1 AND clients >= 2 AND clients_new >= 2
  AND invitations_pending >= 1 FROM public.admin_overview()), 'the overview counts everyone');
SELECT results_eq(
  $$SELECT email, status, coach_name, matches FROM public.admin_list_clients('active', 'old@move')$$,
  $$VALUES ('client@move.test', 'active', 'old@move.test', 1::bigint)$$, 'clients can be found by their coach');
SELECT results_eq(
  $$SELECT email, coach_id FROM public.admin_list_clients('none', 'loner@move')$$,
  $$VALUES ('loner@move.test', NULL::uuid)$$, 'and people without a coach are listed');
SELECT results_eq(
  $$SELECT email FROM public.admin_list_invitations(false, '@move.test')$$,
  $$VALUES ('invited@move.test')$$, 'open invitations');
SELECT results_eq(
  $$SELECT email FROM public.admin_list_invitations(true, '@move.test')$$,
  $$VALUES ('late@move.test')$$, 'an unused invitation expires by its date');

-- Moving
SELECT throws_ok($$SELECT public.admin_move_client(tests.id('client'), tests.id('new'), ' ')$$,
  '22023', NULL, 'moving needs a reason');
SELECT throws_ok($$SELECT public.admin_move_client(tests.id('client'), tests.id('waiting'), 'x')$$,
  '55000', NULL, 'nobody moves to a coach who is not approved');
SELECT throws_ok($$SELECT public.admin_move_client(tests.id('client'), tests.id('old'), 'x')$$,
  '55000', NULL, 'or to the coach they already have');
SELECT throws_ok($$SELECT public.admin_move_client(tests.id('old'), tests.id('new'), 'x')$$,
  '55000', NULL, 'and coaches are not clients');
SELECT lives_ok($$SELECT public.admin_move_client(tests.id('client'), tests.id('new'), 'Asked to switch')$$,
  'a client moves');
SELECT lives_ok($$SELECT public.admin_move_client(tests.id('loner'), tests.id('new'), 'Signed up alone')$$,
  'someone without a coach gets one');
RESET ROLE;

SELECT tests.login('client');
SELECT results_eq($$SELECT status::text FROM public.workout_assignments$$, $$VALUES ('cancelled')$$,
  'their old plan stops');
SELECT isnt_empty($$SELECT 1 FROM public.progress_entries$$, 'their progress stays');
INSERT INTO public.progress_entries (client_id, recorded_at, body_weight)
VALUES (tests.id('client'), current_date, 71);
RESET ROLE;

SELECT tests.login('old');
SELECT is_empty($$SELECT 1 FROM public.coach_clients$$, 'the old coach no longer has them');
SELECT is_empty($$SELECT 1 FROM public.progress_entries$$, 'or sees their progress');
SELECT is_empty($$SELECT 1 FROM public.profiles WHERE id = tests.id('client')$$, 'or their profile');
SELECT lives_ok($$SELECT public.save_workout_plan(tests.id('plan'), tests.plan_json('Second'), true)$$,
  'but can still edit the plan');
RESET ROLE;

SELECT tests.login('new');
SELECT results_eq(
  $$SELECT status::text, fitness_goal FROM public.coach_clients WHERE client_id = tests.id('client')$$,
  $$VALUES ('active', 'Strength')$$, 'the new coach has them, with their goal');
SELECT is((SELECT count(*) FROM public.progress_entries), 2::bigint, 'and sees their progress');
RESET ROLE;
SELECT is_empty(
  $$SELECT 1 FROM public.coach_client_notes WHERE notes = 'Private to the old coach'$$,
  'the old coach''s notes are gone');

-- Invitations and passwords
SELECT tests.login('admin', 'aal2');
SELECT public.admin_cancel_invitation(tests.id('invite'));
SELECT throws_ok($$SELECT public.admin_cancel_invitation(tests.id('invite'))$$,
  '55000', NULL, 'an invitation is cancelled once');
SELECT results_eq(
  $$SELECT email, role::text FROM public.admin_request_password_reset(tests.id('client'))$$,
  $$VALUES ('client@move.test', 'client')$$, 'a reset says where to send the link');
SELECT throws_ok($$SELECT * FROM public.admin_request_password_reset(tests.id('admin'))$$,
  '55000', NULL, 'admins cannot be reset this way');
SELECT results_eq(
  $$SELECT action, target_name, from_coach_name, to_coach_name FROM public.admin_list_actions(4)$$,
  $$VALUES ('request_password_reset', 'client@move.test', NULL, NULL),
           ('cancel_invitation', 'Invited', NULL, NULL),
           ('move_client', 'loner@move.test', NULL, 'new@move.test'),
           ('move_client', 'client@move.test', 'old@move.test', 'new@move.test')$$, 'all of it is logged');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
