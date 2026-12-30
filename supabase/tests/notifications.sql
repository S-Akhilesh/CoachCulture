-- Notifications for new messages (pgTAP). See security_hardening.sql for setup.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
CREATE SCHEMA IF NOT EXISTS tests;
GRANT USAGE ON SCHEMA tests TO authenticated, anon;

SELECT plan(33);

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
  ('client', gen_random_uuid());
INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data)
SELECT id, key || '@notifications.test', 'authenticated', 'authenticated',
  json_build_object('full_name', initcap(key))::jsonb FROM tests.ids;
INSERT INTO auth.sessions (id, user_id, created_at, updated_at)
SELECT session_id, id, now(), now() FROM tests.ids;
INSERT INTO public.platform_admins (user_id) VALUES (tests.id('admin'));

SELECT tests.as_service();
SELECT public.admin_set_user_role(tests.id(key), 'coach') FROM tests.ids WHERE key IN ('coach', 'rival');
UPDATE public.coach_access SET status = 'approved' WHERE coach_id IN (tests.id('coach'), tests.id('rival'));
INSERT INTO public.coach_clients (coach_id, client_id) VALUES (tests.id('coach'), tests.id('client'));

CREATE FUNCTION tests.device(p_endpoint text) RETURNS void
LANGUAGE sql AS $$ SELECT public.save_push_device(p_endpoint, repeat('p', 87), repeat('a', 22)) $$;
CREATE FUNCTION tests.owner(p_endpoint text) RETURNS text
LANGUAGE sql SECURITY DEFINER AS $$
  SELECT i.key FROM public.push_devices d JOIN tests.ids i ON i.id = d.user_id WHERE d.endpoint = p_endpoint $$;
CREATE FUNCTION tests.message(p_key text) RETURNS uuid
LANGUAGE sql IMMUTABLE AS $$ SELECT md5(p_key)::uuid $$;

-- Turning it on
SELECT tests.login('client');
SELECT lives_ok($$SELECT tests.device('https://fcm.googleapis.com/fcm/send/one')$$, 'Chrome on Android');
SELECT lives_ok($$SELECT tests.device('https://web.push.apple.com/two')$$, 'an iPhone');
SELECT lives_ok($$SELECT tests.device('https://updates.push.services.mozilla.com/wpush/v2/three')$$, 'Firefox');
SELECT lives_ok($$SELECT tests.device('https://wns2-pn1p.notify.windows.com/w/?token=four')$$, 'Edge');
SELECT is(tests.owner('https://web.push.apple.com/two'), 'client', 'the device is theirs');

-- Only real notification services
SELECT throws_ok($$SELECT tests.device('https://example.com/x')$$, '23514', NULL, 'not any website');
SELECT throws_ok($$SELECT tests.device('http://fcm.googleapis.com/x')$$, '23514', NULL, 'not without encryption');
SELECT throws_ok($$SELECT tests.device('https://fcm.googleapis.com.evil.test/x')$$, '23514', NULL, 'not a lookalike');
SELECT throws_ok($$SELECT tests.device('https://fcm.googleapis.com@evil.test/x')$$, '23514', NULL, 'not a disguised address');
SELECT throws_ok($$SELECT tests.device('https://evilpush.apple.com.test/x')$$, '23514', NULL, 'not an Apple lookalike');
SELECT throws_ok($$SELECT tests.device('https://169.254.169.254/x')$$, '23514', NULL, 'not an inside address');
SELECT throws_ok($$SELECT public.save_push_device('https://web.push.apple.com/x', 'short', repeat('a', 22))$$,
  '23514', NULL, 'not with a broken key');

-- Who can see and use it
SELECT throws_ok($$SELECT * FROM public.push_devices$$, '42501', NULL, 'nobody can list devices');
SELECT throws_ok($$SELECT * FROM public.claim_message_alert(gen_random_uuid(), tests.id('client'))$$,
  '42501', NULL, 'or ask for the devices to tell');
SELECT tests.login('rival');
SELECT public.remove_push_device('https://web.push.apple.com/two');
SELECT is(tests.owner('https://web.push.apple.com/two'), 'client', 'someone else can''t turn it off');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT throws_ok($$SELECT public.save_push_device('https://web.push.apple.com/x', repeat('p', 87), repeat('a', 22))$$,
  '42501', NULL, 'visitors can''t turn it on');
RESET ROLE;

-- Telling the other person
SELECT tests.login('coach');
SELECT tests.device('https://fcm.googleapis.com/fcm/send/coach');
SELECT public.send_message(tests.message('hello'), tests.id('client'), 'Hello');
SELECT tests.as_service();
SELECT is((SELECT count(*) FROM public.claim_message_alert(tests.message('hello'), tests.id('client'))), 0::bigint,
  'only for whoever sent it');
SELECT results_eq(
  $$SELECT DISTINCT sender_name, from_coach, client_id FROM public.claim_message_alert(tests.message('hello'), tests.id('coach'))$$,
  $$SELECT 'Coach'::text, true, tests.id('client')$$, 'says who wrote');
SELECT is((SELECT count(*) FROM public.claim_message_alert(tests.message('hello'), tests.id('coach'))), 0::bigint,
  'once per message');

SELECT tests.login('client');
SELECT public.send_message(tests.message('reply'), tests.id('client'), 'Hi');
SELECT public.send_message(tests.message('again'), tests.id('client'), 'One more');
SELECT public.send_message(tests.message('old'), tests.id('client'), 'Old');
SELECT public.send_message(tests.message('quiet'), tests.id('client'), 'Suspended');
SELECT tests.as_service();
SELECT results_eq(
  $$SELECT endpoint, sender_name FROM public.claim_message_alert(tests.message('reply'), tests.id('client'))$$,
  $$VALUES ('https://fcm.googleapis.com/fcm/send/coach'::text, 'Client'::text)$$, 'a client''s message goes to their coach');
UPDATE public.messages SET read_at = now() WHERE id = tests.message('again');
SELECT is((SELECT count(*) FROM public.claim_message_alert(tests.message('again'), tests.id('client'))), 0::bigint,
  'not once it has been read');
UPDATE public.messages SET created_at = now() - interval '1 hour' WHERE id = tests.message('old');
SELECT is((SELECT count(*) FROM public.claim_message_alert(tests.message('old'), tests.id('client'))), 0::bigint,
  'not long afterwards');
UPDATE public.coach_access SET status = 'suspended' WHERE coach_id = tests.id('coach');
SELECT is((SELECT count(*) FROM public.claim_message_alert(tests.message('quiet'), tests.id('client'))), 0::bigint,
  'not to a suspended coach');

-- Turning it off
SELECT tests.login('client');
SELECT public.remove_push_device('https://web.push.apple.com/two');
SELECT is(tests.owner('https://web.push.apple.com/two'), NULL, 'turned off by its owner');

-- Someone else signs in on the same device
SELECT tests.login('rival');
SELECT tests.device('https://fcm.googleapis.com/fcm/send/one');
SELECT is(tests.owner('https://fcm.googleapis.com/fcm/send/one'), 'rival', 'a device follows who is signed in on it');

-- Ten each
SELECT lives_ok($$SELECT tests.device('https://web.push.apple.com/' || n) FROM generate_series(1, 11) n$$, 'many devices');
RESET ROLE;
SELECT is((SELECT count(*) FROM public.push_devices WHERE user_id = tests.id('rival')), 10::bigint, 'up to ten');
SELECT is(tests.owner('https://web.push.apple.com/11'), 'rival', 'keeping the newest');

-- Signing out and deleting
DELETE FROM auth.sessions WHERE user_id = tests.id('rival');
SELECT is((SELECT count(*) FROM public.push_devices WHERE user_id = tests.id('rival')), 0::bigint,
  'signing out turns it off');
SELECT tests.login('rival');
SELECT throws_ok($$SELECT tests.device('https://web.push.apple.com/late')$$, '42501', NULL,
  'and an ended session can''t turn it back on');
RESET ROLE;
SELECT ok((SELECT count(*) FROM public.push_devices WHERE user_id = tests.id('client')) > 0, 'the client still has some');
DELETE FROM auth.users WHERE id = tests.id('client');
SELECT is((SELECT count(*) FROM public.push_devices WHERE user_id = tests.id('client')), 0::bigint,
  'deleting an account removes its devices');
SELECT is((SELECT count(*) FROM public.push_devices), 1::bigint, 'and nobody else''s');

SELECT * FROM finish();
ROLLBACK;
