-- What the December 2026 security review closed (pgTAP).
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
CREATE SCHEMA IF NOT EXISTS tests;
GRANT USAGE ON SCHEMA tests TO authenticated, anon;
SELECT plan(19);

CREATE TABLE tests.ids (name text PRIMARY KEY, id uuid NOT NULL);
GRANT SELECT ON tests.ids TO authenticated;
CREATE FUNCTION tests.id(p_name text) RETURNS uuid LANGUAGE sql STABLE AS
  $$SELECT id FROM tests.ids WHERE name = p_name$$;
CREATE FUNCTION tests.login(p_name text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', tests.id(p_name), 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', tests.id(p_name)::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
END;
$$;

INSERT INTO tests.ids SELECT n, gen_random_uuid()
FROM unnest(ARRAY['coach', 'client', 'loner', 'invite', 'used']) n;
INSERT INTO auth.users (id, instance_id, aud, role, email)
SELECT id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', name || '@tight.test'
FROM tests.ids WHERE name IN ('coach', 'client', 'loner');

SELECT set_config('request.jwt.claim.role', 'service_role', true),
       set_config('request.jwt.claims', '{"role":"service_role"}', true);
SELECT public.admin_set_user_role(tests.id('coach'), 'coach');
UPDATE public.coach_access SET status = 'approved' WHERE coach_id = tests.id('coach');
INSERT INTO public.coach_clients (coach_id, client_id) VALUES (tests.id('coach'), tests.id('client'));
INSERT INTO public.client_invitations
  (id, coach_id, email, token_hash, expires_at, status, accepted_at, accepted_by)
VALUES
  (tests.id('invite'), tests.id('coach'), 'new@tight.test', repeat('a', 64), now() + interval '7 days', 'pending', NULL, NULL),
  (tests.id('used'), tests.id('coach'), 'client@tight.test', repeat('b', 64), now() + interval '7 days', 'accepted', now(), tests.id('client'));

-- A coach
SELECT tests.login('coach');
SELECT throws_ok(
  $$INSERT INTO public.coach_clients (coach_id, client_id) VALUES (tests.id('coach'), tests.id('loner'))$$,
  '42501', NULL, 'a coach cannot link someone who never accepted an invitation');
SELECT is_empty($$SELECT 1 FROM public.profiles WHERE id = tests.id('loner')$$, 'so cannot see who they are');
SELECT throws_ok($$DELETE FROM public.coach_clients$$, '42501', NULL, 'or remove a link');
SELECT lives_ok(
  $$UPDATE public.coach_clients SET fitness_goal = 'Run', start_date = current_date, status = 'active'
    WHERE client_id = tests.id('client')$$, 'but still edits a client''s details');
SELECT is((SELECT fitness_goal FROM public.coach_clients), 'Run', 'which are saved');
SELECT throws_ok(
  $$INSERT INTO public.client_invitations (coach_id, email, token_hash, expires_at)
    VALUES (tests.id('coach'), 'x@tight.test', repeat('c', 64), now() + interval '20 years')$$,
  '42501', NULL, 'a coach cannot make an invitation outside the app');
SELECT throws_ok(
  $$UPDATE public.client_invitations SET expires_at = now() + interval '20 years'$$,
  '42501', NULL, 'or make one last longer');
SELECT throws_ok(
  $$UPDATE public.client_invitations SET email = 'other@tight.test'$$,
  '42501', NULL, 'or send it to someone else');
SELECT throws_ok(
  $$UPDATE public.client_invitations SET status = 'expired' WHERE id = tests.id('invite')$$,
  '42501', NULL, 'or change it to anything but cancelled');
SELECT is_empty(
  $$UPDATE public.client_invitations SET status = 'revoked' WHERE id = tests.id('used') RETURNING 1$$,
  'or cancel one that was used');
SELECT isnt_empty(
  $$UPDATE public.client_invitations SET status = 'revoked', revoked_at = now()
    WHERE id = tests.id('invite') RETURNING 1$$, 'but can cancel a pending one');
SELECT is_empty(
  $$UPDATE public.client_invitations SET status = 'revoked' WHERE id = tests.id('invite') RETURNING 1$$,
  'only once');
RESET ROLE;

-- Accounts with and without a coach
SELECT tests.login('client');
SELECT lives_ok(
  $$INSERT INTO public.progress_entries (client_id, body_weight) VALUES (tests.id('client'), 70)$$,
  'a client with a coach logs progress');
RESET ROLE;
SELECT tests.login('loner');
SELECT throws_ok(
  $$INSERT INTO public.progress_entries (client_id, body_weight) VALUES (tests.id('loner'), 70)$$,
  '42501', NULL, 'an account without a coach stores nothing');
RESET ROLE;

-- Visitors
SELECT is_empty(
  $$SELECT c.relname FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'v', 'm', 'p')
      AND has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')$$,
  'a visitor has no access to any table');
SELECT is(
  (SELECT string_agg(p.proname::text, ', ' ORDER BY p.proname) FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND has_function_privilege('anon', p.oid, 'EXECUTE')
      AND NOT EXISTS (SELECT 1 FROM pg_depend d
        WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')),
  'get_featured_portfolios, get_public_portfolio', 'and can only open public coach pages');
SET LOCAL ROLE anon;
SELECT lives_ok($$SELECT public.get_public_portfolio('nobody-here')$$, 'which still work');
SELECT throws_ok($$SELECT 1 FROM public.profiles$$, '42501', NULL, 'reading people is refused');
RESET ROLE;

-- The next table made should start closed too.
CREATE TABLE public.made_later (id integer);
SELECT ok(NOT has_table_privilege('anon', 'public.made_later', 'SELECT'), 'new tables start closed to visitors');

SELECT * FROM finish();
ROLLBACK;
