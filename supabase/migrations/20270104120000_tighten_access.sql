-- Closes ways around the app found in the December 2026 security review.
-- The apps already work within these rules, so this can go in before them.

-- ---------------------------------------------------------------------------
-- Coaches: clients are linked only by accepting an invitation (server code)
-- ---------------------------------------------------------------------------

DROP POLICY coach_clients_insert_coach ON public.coach_clients;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.coach_clients FROM authenticated;
GRANT UPDATE (status, fitness_goal, start_date) ON TABLE public.coach_clients TO authenticated;

-- Invitations are made by server code, which sets how long they last. All a
-- coach can do to one is cancel it while it is pending.
DROP POLICY client_invitations_insert_coach ON public.client_invitations;
DROP POLICY client_invitations_update_coach ON public.client_invitations;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.client_invitations FROM authenticated;
GRANT UPDATE (status, revoked_at) ON TABLE public.client_invitations TO authenticated;

CREATE POLICY client_invitations_cancel_coach
ON public.client_invitations FOR UPDATE TO authenticated
USING (public.is_coach() AND coach_id = auth.uid() AND status = 'pending')
WITH CHECK (public.is_coach() AND coach_id = auth.uid() AND status = 'revoked');

-- ---------------------------------------------------------------------------
-- Accounts without a coach can't store anything. Workouts and meals already
-- need an active assignment, and photos go through server code.
-- ---------------------------------------------------------------------------

DROP POLICY progress_entries_insert_client ON public.progress_entries;
CREATE POLICY progress_entries_insert_client
ON public.progress_entries FOR INSERT TO authenticated
WITH CHECK (
  public.is_client() AND client_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.coach_clients cc
    WHERE cc.client_id = auth.uid() AND cc.status = 'active'
  )
);

-- ---------------------------------------------------------------------------
-- Visitors who aren't signed in get public coach pages and nothing else.
-- Row-level security already hid every row; now they can't ask either.
-- ---------------------------------------------------------------------------

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon;

DO $$
DECLARE
  fn regprocedure;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure
    FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.proowner = current_user::regrole
      AND p.prokind = 'f'
      AND p.proname <> 'get_public_portfolio'
      AND has_function_privilege('anon', p.oid, 'EXECUTE')
      AND NOT EXISTS (
        SELECT 1 FROM pg_depend d
        WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e'
      )
  LOOP
    -- Signed-in people may only have this through PUBLIC, so keep theirs.
    IF has_function_privilege('authenticated', fn, 'EXECUTE') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', fn);
    END IF;
    IF has_function_privilege('service_role', fn, 'EXECUTE') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END IF;
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', fn);
  END LOOP;
END;
$$;
