-- Weekly check-ins (pgTAP). See security_hardening.sql for setup.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
CREATE SCHEMA IF NOT EXISTS tests;
GRANT USAGE ON SCHEMA tests TO authenticated, anon;

SELECT plan(41);
CREATE TABLE tests.ids (key text PRIMARY KEY, id uuid NOT NULL, session_id uuid NOT NULL DEFAULT gen_random_uuid());
GRANT SELECT ON tests.ids TO authenticated, anon;

CREATE FUNCTION tests.id(p_key text) RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT id FROM tests.ids WHERE key = p_key $$;

CREATE FUNCTION tests.login(p_key text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', tests.id(p_key), 'role', 'authenticated', 'aal', 'aal2',
      'session_id', (SELECT session_id FROM tests.ids WHERE key = p_key))::text,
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
  ('client', gen_random_uuid()), ('quiet', gen_random_uuid()), ('new', gen_random_uuid());
INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data)
SELECT id, key || '@checkins.test', 'authenticated', 'authenticated',
  json_build_object('full_name', initcap(key))::jsonb FROM tests.ids;
INSERT INTO auth.sessions (id, user_id, created_at, updated_at)
SELECT session_id, id, now(), now() FROM tests.ids;
INSERT INTO public.platform_admins (user_id) VALUES (tests.id('admin'));

SELECT tests.as_service();
SELECT public.admin_set_user_role(tests.id(key), 'coach') FROM tests.ids WHERE key IN ('coach', 'rival');
UPDATE public.coach_access SET status = 'approved' WHERE coach_id IN (tests.id('coach'), tests.id('rival'));
INSERT INTO public.coach_clients (coach_id, client_id, created_at) VALUES
  (tests.id('coach'), tests.id('client'), now() - interval '30 days'),
  (tests.id('coach'), tests.id('quiet'), now() - interval '30 days'),
  (tests.id('coach'), tests.id('new'), now() + interval '30 days');

CREATE FUNCTION tests.check_in(p_notes text DEFAULT '', p_weight numeric DEFAULT NULL, p_training int DEFAULT 4)
RETURNS void LANGUAGE sql AS $$
  SELECT public.save_check_in(public.check_in_week(), p_training, 3, 2, 5, p_notes, p_weight) $$;

-- Which week. 2026-12-27 and 2027-01-03 are Sundays.
SELECT is(public.check_in_week('2027-01-01 12:00+05:30'), '2027-01-03'::date, 'opens on Friday');
SELECT is(public.check_in_week('2027-01-03 23:59+05:30'), '2027-01-03'::date, 'open on Sunday');
SELECT is(public.check_in_week('2027-01-07 23:59+05:30'), '2027-01-03'::date, 'until Thursday night');
SELECT is(public.check_in_week('2027-01-08 00:01+05:30'), '2027-01-10'::date, 'then the next one opens');
SELECT is(public.check_in_week('2026-12-31 18:31+00'), '2027-01-03'::date, 'by the clock in India');
SELECT ok(public.check_in_expected('2026-12-31 20:00+05:30', '2027-01-03'), 'someone who joined by Thursday is asked');
SELECT ok(NOT public.check_in_expected('2027-01-01 09:00+05:30', '2027-01-03'), 'someone who joined later is not');

-- Checking in
SELECT tests.login('client');
SELECT is((SELECT expected FROM public.my_check_in_week()), true, 'a client is asked');
SELECT lives_ok($$SELECT tests.check_in(E' Slept badly \n', 72.5)$$, 'and answers');
SELECT results_eq($$SELECT training::int, food::int, sleep::int, energy::int, notes FROM public.check_ins$$,
  $$VALUES (4, 3, 2, 5, 'Slept badly')$$, 'as they said it');
SELECT results_eq($$SELECT body_weight FROM public.progress_entries$$, $$VALUES (72.5::numeric)$$,
  'the weight goes with their other weights');
SELECT lives_ok($$SELECT tests.check_in('Better', 72, 5)$$, 'they can change it');
SELECT results_eq($$SELECT training::int, notes FROM public.check_ins$$, $$VALUES (5, 'Better')$$, 'which replaces it');
SELECT results_eq($$SELECT body_weight FROM public.progress_entries$$, $$VALUES (72::numeric)$$, 'and the weight');
SELECT tests.check_in('No weight');
SELECT is((SELECT count(*) FROM public.progress_entries), 0::bigint, 'or takes the weight back');
SELECT is((SELECT count(*) FROM public.check_ins), 1::bigint, 'keeping the check-in');
SELECT tests.check_in('With weight', 71);
SELECT throws_ok($$SELECT tests.check_in('', NULL, 6)$$, '23514', NULL, 'not off the scale');
SELECT throws_ok($$SELECT tests.check_in('', -1)$$, '23514', NULL, 'not an impossible weight');
SELECT throws_ok($$SELECT tests.check_in(repeat('a', 2001))$$, '23514', NULL, 'not endless notes');
SELECT throws_ok($$SELECT public.save_check_in(public.check_in_week() - 7, 3, 3, 3, 3, '', NULL)$$,
  '22023', NULL, 'not for a week that is over');
SELECT throws_ok($$INSERT INTO public.check_ins (client_id, week, training, food, sleep, energy)
  VALUES (tests.id('client'), '2020-01-05', 5, 5, 5, 5)$$, '42501', NULL, 'not around the rules');
SELECT tests.login('new');
SELECT is((SELECT expected FROM public.my_check_in_week()), false, 'someone new isn''t asked yet');
SELECT is((SELECT count(*) FROM public.check_ins), 0::bigint, 'and can''t see anyone else''s');

-- What coaches see
SELECT tests.login('coach');
SELECT results_eq($$SELECT full_name, training::int, weight FROM public.list_check_ins()$$,
  $$VALUES ('Client'::text, 4, 71::numeric), ('Quiet', NULL, NULL)$$, 'who answered and who hasn''t, but nobody new');
SELECT public.mark_check_ins_seen(ARRAY[tests.id('client')]);
SELECT isnt((SELECT seen_at FROM public.check_ins), NULL, 'it is seen');
SELECT throws_ok($$SELECT tests.check_in()$$, '42501', NULL, 'a coach can''t check in');
SELECT tests.login('client');
SELECT tests.check_in('Changed', 71);
SELECT is((SELECT seen_at FROM public.check_ins), NULL, 'a changed one is new again');
SELECT tests.login('rival');
SELECT is((SELECT count(*) FROM public.check_ins), 0::bigint, 'another coach sees nothing');
SELECT public.mark_check_ins_seen(ARRAY[tests.id('client')]);
RESET ROLE;
SELECT is((SELECT seen_at FROM public.check_ins), NULL, 'and marks nothing');
SET LOCAL ROLE anon;
SELECT throws_ok($$SELECT * FROM public.check_ins$$, '42501', NULL, 'visitors can''t ask');
RESET ROLE;

-- Reminders, on the Sunday after everyone but "new" joined
INSERT INTO public.push_devices (endpoint, p256dh, auth, user_id, session_id)
SELECT 'https://web.push.apple.com/' || key, repeat('p', 87), repeat('a', 22), id, session_id
FROM tests.ids WHERE key IN ('client', 'quiet', 'new');
CREATE FUNCTION tests.sunday(p_time time) RETURNS timestamptz LANGUAGE sql AS $$
  SELECT (public.check_in_week() + p_time) AT TIME ZONE 'Asia/Kolkata' $$;
CREATE FUNCTION tests.reminded(p_at timestamptz) RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.claim_check_in_reminders(p_at) $$;
SELECT tests.login('client');
SELECT throws_ok($$SELECT * FROM public.claim_check_in_reminders()$$, '42501', NULL, 'nobody can send them from an app');
SELECT tests.as_service();
SELECT is(tests.reminded(tests.sunday('08:00')), 0::bigint, 'not early on Sunday');
SELECT is(tests.reminded(tests.sunday('10:00') + interval '2 days'), 0::bigint, 'not on Tuesday');
UPDATE public.coach_access SET status = 'suspended' WHERE coach_id = tests.id('coach');
SELECT is(tests.reminded(tests.sunday('10:00')), 0::bigint, 'not for a suspended coach');
UPDATE public.coach_access SET status = 'approved' WHERE coach_id = tests.id('coach');
SELECT results_eq($$SELECT endpoint FROM public.claim_check_in_reminders(tests.sunday('10:00'))$$,
  $$VALUES ('https://web.push.apple.com/quiet'::text)$$, 'only who was asked and hasn''t answered');
SELECT is(tests.reminded(tests.sunday('10:01')), 0::bigint, 'once');
SELECT is(tests.reminded(tests.sunday('10:00') + interval '1 day'), 0::bigint, 'not again on Monday');
SELECT is(tests.reminded(tests.sunday('10:00') + interval '7 days'), 2::bigint, 'and the week after');

-- Moving and deleting
UPDATE public.coach_clients SET coach_id = tests.id('rival') WHERE client_id = tests.id('client');
SELECT tests.login('coach');
SELECT is((SELECT count(*) FROM public.check_ins), 0::bigint, 'the old coach can''t see them after a move');
SELECT tests.login('rival');
SELECT is((SELECT count(*) FROM public.check_ins), 1::bigint, 'the new one can');
RESET ROLE;
DELETE FROM auth.users WHERE id = tests.id('client');
SELECT is((SELECT count(*) FROM public.check_ins), 0::bigint, 'they go with the account');

SELECT * FROM finish();
ROLLBACK;
