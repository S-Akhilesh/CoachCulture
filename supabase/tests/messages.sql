-- Messages between a client and their coach (pgTAP). See security_hardening.sql for setup.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
CREATE SCHEMA IF NOT EXISTS tests;
GRANT USAGE ON SCHEMA tests TO authenticated, anon;

SELECT plan(35);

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
SELECT id, key || '@messages.test', 'authenticated', 'authenticated', '{}'::jsonb FROM tests.ids;
INSERT INTO public.platform_admins (user_id) VALUES (tests.id('admin'));

SELECT tests.as_service();
SELECT public.admin_set_user_role(tests.id(key), 'coach') FROM tests.ids WHERE key IN ('coach', 'rival');
UPDATE public.coach_access SET status = 'approved' WHERE coach_id IN (tests.id('coach'), tests.id('rival'));
INSERT INTO public.coach_clients (coach_id, client_id) VALUES
  (tests.id('coach'), tests.id('client')), (tests.id('rival'), tests.id('other'));
CREATE FUNCTION tests.send(p_client text, p_body text) RETURNS void
LANGUAGE sql AS $$ SELECT public.send_message(gen_random_uuid(), tests.id(p_client), p_body) $$;

-- Sending
SELECT tests.login('client');
SELECT lives_ok($$SELECT tests.send('client', E'  Hello coach\n')$$, 'a client writes to their coach');
SELECT is((SELECT body FROM public.messages), 'Hello coach', 'without stray spaces around it');
SELECT is((SELECT from_coach FROM public.messages), false, 'marked as from the client');
SELECT is((SELECT coach_id FROM public.messages), tests.id('coach'), 'and to their own coach');
SELECT throws_ok($$SELECT tests.send('client', E' \n ')$$, '23514', NULL, 'not an empty one');
SELECT throws_ok($$SELECT tests.send('client', repeat('a', 2001))$$, '23514', NULL, 'nor one that is too long');
SELECT throws_ok($$SELECT tests.send('other', 'Hi')$$, '42501', NULL, 'nor in someone else''s chat');
SELECT throws_ok($$INSERT INTO public.messages (id, coach_id, client_id, from_coach, body)
  VALUES (gen_random_uuid(), tests.id('coach'), tests.id('client'), true, 'Fake')$$,
  '42501', NULL, 'nor pretending to be the coach');
SELECT throws_ok($$UPDATE public.messages SET body = 'Changed'$$, '42501', NULL, 'and cannot rewrite one');
SELECT throws_ok($$DELETE FROM public.messages$$, '42501', NULL, 'or remove one');
SELECT is(public.unread_message_count(), 0::bigint, 'their own message is not unread to them');
RESET ROLE;

-- The same message twice
SELECT tests.login('coach');
SELECT public.send_message('00000000-0000-4000-8000-000000000001', tests.id('client'), 'Hi!');
SELECT lives_ok($$SELECT public.send_message('00000000-0000-4000-8000-000000000001', tests.id('client'), 'Hi!')$$,
  'sending again after a lost reply is harmless');
SELECT is((SELECT count(*) FROM public.messages), 2::bigint, 'and adds nothing');
SELECT throws_ok($$SELECT tests.send('other', 'Hi')$$, '42501', NULL,
  'a coach cannot write to another coach''s client');

-- Reading
SELECT is(public.unread_message_count(), 1::bigint, 'the coach has one unread');
SELECT is((SELECT unread FROM public.list_conversations()), 1::bigint, 'shown on that chat');
SELECT is((SELECT last_body FROM public.list_conversations()), 'Hi!', 'with the last thing said');
SELECT public.mark_messages_read(tests.id('client'), 9223372036854775807);
SELECT is(public.unread_message_count(), 0::bigint, 'until they read it');
SELECT is((SELECT read_at FROM public.messages WHERE from_coach), NULL, 'which leaves their own message alone');
RESET ROLE;

SELECT tests.login('client');
SELECT is(public.unread_message_count(), 1::bigint, 'the client has the reply to read');
SELECT is_empty($$SELECT * FROM public.list_conversations()$$, 'and has no list of clients');
RESET ROLE;

-- Everyone else
SELECT tests.login('rival');
SELECT is((SELECT count(*) FROM public.messages), 0::bigint, 'another coach sees nothing');
SELECT public.mark_messages_read(tests.id('client'), 9223372036854775807);
RESET ROLE;
SELECT is((SELECT count(*) FROM public.messages WHERE read_at IS NULL), 1::bigint, 'and cannot mark it read');
SELECT tests.login('other');
SELECT is((SELECT count(*) FROM public.messages), 0::bigint, 'nor does another client');
RESET ROLE;
SELECT tests.login('admin');
SELECT is((SELECT count(*) FROM public.messages), 0::bigint, 'nor an admin');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT throws_ok($$SELECT * FROM public.messages$$, '42501', NULL, 'nor anyone signed out');
RESET ROLE;

-- Too many at once
SELECT tests.as_service();
INSERT INTO public.messages (id, coach_id, client_id, from_coach, body)
SELECT gen_random_uuid(), tests.id('rival'), tests.id('other'), false, 'Hi' FROM generate_series(1, 30);
SELECT tests.login('other');
SELECT throws_ok($$SELECT tests.send('other', 'Hi')$$, '54000', NULL, 'thirty a minute is the limit');
RESET ROLE;

-- An inactive client, then a suspended coach
SELECT tests.as_service();
UPDATE public.coach_clients SET status = 'inactive' WHERE client_id = tests.id('client');
SELECT tests.login('coach');
SELECT is((SELECT count(*) FROM public.messages), 2::bigint, 'the chat with an inactive client can still be read');
SELECT throws_ok($$SELECT tests.send('client', 'Hi')$$, '42501', NULL, 'but not added to');
RESET ROLE;
SELECT tests.as_service();
UPDATE public.coach_clients SET status = 'active' WHERE client_id = tests.id('client');
UPDATE public.coach_access SET status = 'suspended' WHERE coach_id = tests.id('coach');
SELECT tests.login('coach');
SELECT is((SELECT count(*) FROM public.messages), 0::bigint, 'a suspended coach loses access');
SELECT throws_ok($$SELECT tests.send('client', 'Hi')$$, '42501', NULL, 'and cannot write');
RESET ROLE;

-- Moving to another coach
SELECT tests.as_service();
UPDATE public.coach_access SET status = 'approved' WHERE coach_id = tests.id('coach');
UPDATE public.coach_clients SET coach_id = tests.id('rival') WHERE client_id = tests.id('client');
SELECT tests.login('coach');
SELECT is((SELECT count(*) FROM public.messages), 0::bigint, 'the old coach can no longer open the chat');
RESET ROLE;
SELECT tests.login('rival');
SELECT is((SELECT count(*) FROM public.messages WHERE client_id = tests.id('client')), 0::bigint,
  'and the new coach never sees it');
RESET ROLE;
SELECT tests.login('client');
SELECT is(public.unread_message_count(), 0::bigint, 'nothing from the old coach is left unread');
RESET ROLE;

-- Deleting an account
SELECT tests.as_service();
DELETE FROM auth.users WHERE id = tests.id('client');
SELECT is((SELECT count(*) FROM public.messages WHERE client_id = tests.id('client')), 0::bigint,
  'messages go with the account');

SELECT * FROM finish();
ROLLBACK;
