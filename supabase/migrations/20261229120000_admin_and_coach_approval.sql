-- Platform admins, coach approval and suspension, and a log of admin actions.
--
-- New coaches wait for an admin. Until they are approved, and while they are
-- suspended, every rule built on is_coach() turns them away. Their clients are
-- unaffected: they keep their plans and history.
--
-- Safe to apply while the previous apps are live: existing coaches start out
-- approved. Apply it before deploying the apps, which read coach_access.

-- ---------------------------------------------------------------------------
-- Admins
-- ---------------------------------------------------------------------------

-- Rows are only ever added by hand in the SQL editor. An admin can be a coach too.
CREATE TABLE public.platform_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_admins FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.platform_admins TO authenticated;
GRANT ALL ON TABLE public.platform_admins TO service_role;

-- Lets the admin app tell whether to ask for a code. It grants nothing.
CREATE POLICY platform_admins_select_own
ON public.platform_admins FOR SELECT TO authenticated
USING (user_id = auth.uid());

-- An admin who has also entered their authenticator code (aal2). A password
-- alone opens nothing here, whichever app or API it is used with.
CREATE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    AND EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = auth.uid());
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- ---------------------------------------------------------------------------
-- Coach access
-- ---------------------------------------------------------------------------

CREATE TYPE public.coach_access_status AS ENUM ('pending', 'approved', 'rejected', 'suspended');

-- Not a column on profiles, which people can edit and their clients can read.
CREATE TABLE public.coach_access (
  coach_id uuid PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  status public.coach_access_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX coach_access_status_idx ON public.coach_access (status);

CREATE TRIGGER coach_access_set_updated_at
BEFORE UPDATE ON public.coach_access
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.coach_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.coach_access FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.coach_access TO authenticated;
GRANT ALL ON TABLE public.coach_access TO service_role;

CREATE POLICY coach_access_select_own
ON public.coach_access FOR SELECT TO authenticated
USING (coach_id = auth.uid());

INSERT INTO public.coach_access (coach_id, status, created_at)
SELECT id, 'approved', created_at FROM public.profiles WHERE role = 'coach';

CREATE FUNCTION public.start_coach_access()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.coach_access (coach_id) VALUES (NEW.id)
  ON CONFLICT (coach_id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.start_coach_access() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER profiles_start_coach_access
AFTER INSERT OR UPDATE OF role ON public.profiles
FOR EACH ROW
WHEN (NEW.role = 'coach')
EXECUTE FUNCTION public.start_coach_access();

-- ---------------------------------------------------------------------------
-- What an unapproved coach can't do
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_coach()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.coach_access a ON a.coach_id = p.id
    WHERE p.id = auth.uid() AND p.role = 'coach' AND a.status = 'approved'
  );
$$;

-- These helpers only looked at ownership, and some rules rely on them alone.
CREATE OR REPLACE FUNCTION public.coach_owns_client(p_client_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_coach() AND EXISTS (
    SELECT 1
    FROM public.coach_clients
    WHERE coach_id = auth.uid()
      AND client_id = p_client_id
      AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.coach_can_view_client_history(p_client_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_coach() AND (
    EXISTS (
      SELECT 1
      FROM public.coach_clients
      WHERE coach_id = auth.uid()
        AND client_id = p_client_id
    )
    OR EXISTS (
      SELECT 1 FROM public.workout_assignments
      WHERE coach_id = auth.uid() AND client_id = p_client_id
    )
    OR EXISTS (
      SELECT 1 FROM public.diet_assignments
      WHERE coach_id = auth.uid() AND client_id = p_client_id
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.owns_workout_plan(p_plan_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_coach() AND EXISTS (
    SELECT 1 FROM public.workout_plans
    WHERE id = p_plan_id AND coach_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.owns_diet_plan(p_plan_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_coach() AND EXISTS (
    SELECT 1 FROM public.diet_plans
    WHERE id = p_plan_id AND coach_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.coach_owns_workout_revision(p_revision_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_coach() AND EXISTS (
    SELECT 1
    FROM public.workout_plan_revisions r
    JOIN public.workout_plans p ON p.id = r.workout_plan_id
    WHERE r.id = p_revision_id AND p.coach_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.coach_owns_diet_revision(p_revision_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_coach() AND EXISTS (
    SELECT 1
    FROM public.diet_plan_revisions r
    JOIN public.diet_plans p ON p.id = r.diet_plan_id
    WHERE r.id = p_revision_id AND p.coach_id = auth.uid()
  );
$$;

-- The publish_* and assign_latest_* functions skip row-level security, so stop
-- an unapproved coach where those write.
CREATE FUNCTION public.block_unapproved_coach()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.coach_access
    WHERE coach_id = auth.uid() AND status <> 'approved'
  ) THEN
    RAISE EXCEPTION 'coach account is not approved' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.block_unapproved_coach() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER workout_plan_revisions_block_unapproved_coach
BEFORE INSERT ON public.workout_plan_revisions
FOR EACH ROW EXECUTE FUNCTION public.block_unapproved_coach();

CREATE TRIGGER diet_plan_revisions_block_unapproved_coach
BEFORE INSERT ON public.diet_plan_revisions
FOR EACH ROW EXECUTE FUNCTION public.block_unapproved_coach();

CREATE TRIGGER workout_assignments_block_unapproved_coach
BEFORE INSERT OR UPDATE ON public.workout_assignments
FOR EACH ROW EXECUTE FUNCTION public.block_unapproved_coach();

CREATE TRIGGER diet_assignments_block_unapproved_coach
BEFORE INSERT OR UPDATE ON public.diet_assignments
FOR EACH ROW EXECUTE FUNCTION public.block_unapproved_coach();

-- No new clients or invitations for them either. Accepting an invitation runs
-- as service_role, so this looks at the coach in the row, not at who is asking.
CREATE FUNCTION public.require_approved_coach()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.coach_access
    WHERE coach_id = NEW.coach_id AND status = 'approved'
  ) THEN
    RAISE EXCEPTION 'coach account is not approved' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.require_approved_coach() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER coach_clients_require_approved_coach
BEFORE INSERT OR UPDATE OF coach_id ON public.coach_clients
FOR EACH ROW EXECUTE FUNCTION public.require_approved_coach();

CREATE TRIGGER client_invitations_require_approved_coach
BEFORE INSERT ON public.client_invitations
FOR EACH ROW EXECUTE FUNCTION public.require_approved_coach();

-- ---------------------------------------------------------------------------
-- Log of admin actions
-- ---------------------------------------------------------------------------

-- Holds ids rather than names, so deleting someone's account also removes them
-- from here while the record that something happened stays.
CREATE TABLE public.admin_actions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id uuid NOT NULL,
  action text NOT NULL,
  target_id uuid NOT NULL,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT admin_actions_reason_reasonable CHECK (char_length(reason) <= 500)
);

CREATE INDEX admin_actions_target_idx ON public.admin_actions (target_id, id DESC);

ALTER TABLE public.admin_actions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_actions FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.admin_actions TO service_role;

CREATE FUNCTION public.keep_admin_actions()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'admin_actions is append-only';
END;
$$;

REVOKE ALL ON FUNCTION public.keep_admin_actions() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER admin_actions_append_only
BEFORE UPDATE OR DELETE OR TRUNCATE ON public.admin_actions
FOR EACH STATEMENT EXECUTE FUNCTION public.keep_admin_actions();

-- ---------------------------------------------------------------------------
-- What the admin app calls
-- ---------------------------------------------------------------------------

CREATE FUNCTION public.require_admin()
RETURNS void
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'admin access required' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.require_admin() FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.admin_count_coaches()
RETURNS TABLE (status public.coach_access_status, total bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.require_admin();
  RETURN QUERY SELECT a.status, count(*) FROM public.coach_access a GROUP BY a.status;
END;
$$;

-- Counts and dates only: no plans, notes, logs or measurements.
CREATE FUNCTION public.admin_list_coaches(
  p_status public.coach_access_status DEFAULT NULL,
  p_search text DEFAULT '',
  p_limit integer DEFAULT 25,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  full_name text,
  email text,
  email_confirmed boolean,
  status public.coach_access_status,
  joined_at timestamptz,
  last_sign_in_at timestamptz,
  active_clients bigint,
  plans bigint,
  matches bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_search text := lower(trim(coalesce(p_search, '')));
BEGIN
  PERFORM public.require_admin();

  RETURN QUERY
  SELECT
    p.id,
    p.full_name,
    p.email,
    u.email_confirmed_at IS NOT NULL,
    a.status,
    p.created_at,
    u.last_sign_in_at,
    (SELECT count(*) FROM public.coach_clients cc
      WHERE cc.coach_id = p.id AND cc.status = 'active'),
    (SELECT count(*) FROM public.workout_plans w
      WHERE w.coach_id = p.id AND w.archived_at IS NULL)
    + (SELECT count(*) FROM public.diet_plans d
      WHERE d.coach_id = p.id AND d.archived_at IS NULL),
    count(*) OVER ()
  FROM public.coach_access a
  JOIN public.profiles p ON p.id = a.coach_id
  JOIN auth.users u ON u.id = a.coach_id
  WHERE (p_status IS NULL OR a.status = p_status)
    AND (
      v_search = ''
      OR position(v_search IN lower(p.full_name)) > 0
      OR position(v_search IN lower(p.email)) > 0
    )
  ORDER BY p.created_at DESC, p.id
  LIMIT least(greatest(p_limit, 1), 100)
  OFFSET greatest(p_offset, 0);
END;
$$;

-- The change and its log entry are one transaction: neither happens alone.
CREATE FUNCTION public.admin_set_coach_status(
  p_coach_id uuid,
  p_status public.coach_access_status,
  p_reason text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_from public.coach_access_status;
  v_action text;
  v_reason text := trim(coalesce(p_reason, ''));
BEGIN
  PERFORM public.require_admin();

  SELECT status INTO v_from FROM public.coach_access
  WHERE coach_id = p_coach_id
  FOR UPDATE;

  v_action := CASE
    WHEN v_from IN ('pending', 'rejected') AND p_status = 'approved' THEN 'approve_coach'
    WHEN v_from = 'pending' AND p_status = 'rejected' THEN 'reject_coach'
    WHEN v_from = 'approved' AND p_status = 'suspended' THEN 'suspend_coach'
    WHEN v_from = 'suspended' AND p_status = 'approved' THEN 'reactivate_coach'
  END;

  IF v_action IS NULL THEN
    RAISE EXCEPTION 'coach cannot go from % to %', coalesce(v_from::text, 'missing'), p_status
      USING ERRCODE = '55000';
  END IF;

  IF p_status IN ('rejected', 'suspended') AND v_reason = '' THEN
    RAISE EXCEPTION 'a reason is required' USING ERRCODE = '22023';
  END IF;

  UPDATE public.coach_access SET status = p_status WHERE coach_id = p_coach_id;

  INSERT INTO public.admin_actions (admin_id, action, target_id, reason)
  VALUES (auth.uid(), v_action, p_coach_id, v_reason);
END;
$$;

CREATE FUNCTION public.admin_list_actions(
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id bigint,
  action text,
  reason text,
  created_at timestamptz,
  admin_name text,
  target_name text,
  matches bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.require_admin();

  RETURN QUERY
  SELECT
    l.id,
    l.action,
    l.reason,
    l.created_at,
    coalesce(nullif(ap.full_name, ''), ap.email),
    coalesce(nullif(tp.full_name, ''), tp.email),
    count(*) OVER ()
  FROM public.admin_actions l
  LEFT JOIN public.profiles ap ON ap.id = l.admin_id
  LEFT JOIN public.profiles tp ON tp.id = l.target_id
  ORDER BY l.id DESC
  LIMIT least(greatest(p_limit, 1), 100)
  OFFSET greatest(p_offset, 0);
END;
$$;

-- Supabase's default privileges let anon and authenticated run new functions.
REVOKE ALL ON FUNCTION public.admin_count_coaches() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_list_coaches(public.coach_access_status, text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_set_coach_status(uuid, public.coach_access_status, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_list_actions(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_count_coaches() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_coaches(public.coach_access_status, text, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_coach_status(uuid, public.coach_access_status, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_actions(integer, integer) TO authenticated;
