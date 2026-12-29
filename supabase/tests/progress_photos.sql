-- Progress photos (pgTAP). See security_hardening.sql for setup.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
CREATE SCHEMA IF NOT EXISTS tests;
GRANT USAGE ON SCHEMA tests TO authenticated, anon;

SELECT plan(16);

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
SELECT id, key || '@photos.test', 'authenticated', 'authenticated', '{}'::jsonb FROM tests.ids;
INSERT INTO public.platform_admins (user_id) VALUES (tests.id('admin'));

SELECT tests.as_service();
SELECT public.admin_set_user_role(tests.id(key), 'coach') FROM tests.ids WHERE key IN ('coach', 'rival');
UPDATE public.coach_access SET status = 'approved' WHERE coach_id IN (tests.id('coach'), tests.id('rival'));
INSERT INTO public.coach_clients (coach_id, client_id) VALUES
  (tests.id('coach'), tests.id('client')), (tests.id('rival'), tests.id('other'));
INSERT INTO public.progress_photos (id, client_id, taken_on, angle)
VALUES (gen_random_uuid(), tests.id('client'), '2026-01-05', 'front');
INSERT INTO storage.objects (bucket_id, name)
VALUES ('progress-photos', tests.id('client') || '/a.jpg');

SELECT throws_ok($$INSERT INTO public.progress_photos (id, client_id, taken_on, angle)
  VALUES (gen_random_uuid(), tests.id('client'), '2026-01-05', 'front')$$,
  '23505', NULL, 'one photo per angle and day');
SELECT throws_ok($$INSERT INTO public.progress_photos (id, client_id, taken_on, angle)
  VALUES (gen_random_uuid(), tests.id('client'), '2026-01-05', 'top')$$,
  '23514', NULL, 'known angles only');
SELECT is((SELECT public FROM storage.buckets WHERE id = 'progress-photos'), false, 'the bucket is private');

-- Who sees them
SELECT tests.login('client');
SELECT is((SELECT count(*) FROM public.progress_photos), 1::bigint, 'the client sees their photo');
SELECT is((SELECT count(*) FROM storage.objects WHERE bucket_id = 'progress-photos'), 0::bigint,
  'but not the stored file directly');
SELECT throws_ok($$INSERT INTO public.progress_photos (id, client_id, taken_on, angle)
  VALUES (gen_random_uuid(), auth.uid(), '2026-01-06', 'front')$$,
  '42501', NULL, 'and adds them only through the app');
SELECT throws_ok($$DELETE FROM public.progress_photos$$, '42501', NULL, 'or removes them');
RESET ROLE;

SELECT tests.login('coach');
SELECT is((SELECT count(*) FROM public.progress_photos), 1::bigint, 'their coach sees it');
SELECT is((SELECT count(*) FROM storage.objects WHERE bucket_id = 'progress-photos'), 0::bigint,
  'also not the stored file');
RESET ROLE;

SELECT tests.login('rival');
SELECT is((SELECT count(*) FROM public.progress_photos), 0::bigint, 'another coach does not');
RESET ROLE;
SELECT tests.login('other');
SELECT is((SELECT count(*) FROM public.progress_photos), 0::bigint, 'nor another client');
RESET ROLE;
SELECT tests.login('admin');
SELECT is((SELECT count(*) FROM public.progress_photos), 0::bigint, 'nor an admin');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT throws_ok($$SELECT * FROM public.progress_photos$$, '42501', NULL, 'nor anyone signed out');
RESET ROLE;

-- Losing access
SELECT tests.as_service();
UPDATE public.coach_access SET status = 'suspended' WHERE coach_id = tests.id('coach');
SELECT tests.login('coach');
SELECT is((SELECT count(*) FROM public.progress_photos), 0::bigint, 'a suspended coach loses access');
RESET ROLE;
SELECT tests.as_service();
UPDATE public.coach_access SET status = 'approved' WHERE coach_id = tests.id('coach');
UPDATE public.coach_clients SET coach_id = tests.id('rival') WHERE client_id = tests.id('client');
SELECT tests.login('coach');
SELECT is((SELECT count(*) FROM public.progress_photos), 0::bigint, 'so does one whose client moved');
RESET ROLE;
SELECT tests.login('rival');
SELECT is((SELECT count(*) FROM public.progress_photos), 1::bigint, 'and the new coach gains it');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
