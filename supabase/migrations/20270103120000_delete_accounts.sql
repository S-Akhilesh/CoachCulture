-- Deleting a client's or coach's account for good, from the admin app.
--
-- Safe to apply while the previous apps are live. Apply it before deploying the
-- admin app, which calls these functions.
--
-- The cleaning up is a trigger on profiles, so it is the same wherever the
-- account is deleted from, the Supabase dashboard included. Pictures are the
-- exception: SQL can't remove files from storage, so the admin app does that.

-- ---------------------------------------------------------------------------
-- What clients logged outlives the coach who planned it
-- ---------------------------------------------------------------------------

-- A log points at the plan version it was made for, so those versions stay
-- after their coach is gone. They keep the coach's id, which by then leads to
-- nobody, like the ids in admin_actions. Not NULL: an exercise or food without
-- an owner is in the shared library, and these must not end up there.
--
-- Triggers already check that these are coaches when a row is added, and
-- clean_up_account() below does what ON DELETE did.
ALTER TABLE public.exercises DROP CONSTRAINT exercises_owner_coach_id_fkey;
ALTER TABLE public.foods DROP CONSTRAINT foods_owner_coach_id_fkey;
ALTER TABLE public.workout_plans DROP CONSTRAINT workout_plans_coach_id_fkey;
ALTER TABLE public.diet_plans DROP CONSTRAINT diet_plans_coach_id_fkey;
ALTER TABLE public.workout_plan_revisions DROP CONSTRAINT workout_plan_revisions_published_by_fkey;
ALTER TABLE public.diet_plan_revisions DROP CONSTRAINT diet_plan_revisions_published_by_fkey;
ALTER TABLE public.workout_assignments DROP CONSTRAINT workout_assignments_coach_id_fkey;
ALTER TABLE public.diet_assignments DROP CONSTRAINT diet_assignments_coach_id_fkey;

-- A coach's own exercises and foods were readable only by their current
-- clients, so past workouts lost their names once a client moved on.
CREATE FUNCTION public.client_can_read_exercise(p_exercise_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workout_revision_exercises e
    JOIN public.workout_revision_days d ON d.id = e.revision_day_id
    WHERE e.exercise_id = p_exercise_id
      AND public.client_can_read_workout_revision(d.revision_id)
  );
$$;

CREATE FUNCTION public.client_can_read_food(p_food_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.diet_revision_food_items i
    JOIN public.diet_revision_meals m ON m.id = i.revision_meal_id
    WHERE i.food_id = p_food_id
      AND public.client_can_read_diet_revision(m.revision_id)
  );
$$;

REVOKE ALL ON FUNCTION public.client_can_read_exercise(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.client_can_read_food(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.client_can_read_exercise(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.client_can_read_food(uuid) TO authenticated;

ALTER POLICY exercises_select ON public.exercises USING (
  owner_coach_id IS NULL
  OR owner_coach_id = auth.uid()
  OR public.is_my_active_coach(owner_coach_id)
  OR public.client_can_read_exercise(id)
);

ALTER POLICY foods_select ON public.foods USING (
  owner_coach_id IS NULL
  OR owner_coach_id = auth.uid()
  OR public.is_my_active_coach(owner_coach_id)
  OR public.client_can_read_food(id)
);

-- ---------------------------------------------------------------------------
-- Cleaning up
-- ---------------------------------------------------------------------------

-- Published versions still can't change, but can go when an account does.
CREATE OR REPLACE FUNCTION public.prevent_revision_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF public.is_service_role() THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' AND current_setting('formfit.deleting_account', true) = '1' THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'published plan revisions are immutable';
END;
$$;

-- Everything a coach made, except what a client's log still needs.
CREATE FUNCTION public.delete_coach_work(p_coach_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM set_config('formfit.deleting_account', '1', true);

  DELETE FROM public.workout_assignments a
  WHERE a.coach_id = p_coach_id
    AND NOT EXISTS (SELECT 1 FROM public.workout_sessions s WHERE s.workout_assignment_id = a.id);
  DELETE FROM public.workout_plan_revisions r
  USING public.workout_plans p
  WHERE p.id = r.workout_plan_id AND p.coach_id = p_coach_id
    AND NOT EXISTS (
      SELECT 1 FROM public.workout_assignments a WHERE a.workout_plan_revision_id = r.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.workout_revision_days d
      JOIN public.workout_sessions s ON s.workout_revision_day_id = d.id
      WHERE d.revision_id = r.id
    );
  -- The editable copy is no use to anyone else.
  DELETE FROM public.workout_days d
  USING public.workout_plans p
  WHERE p.id = d.workout_plan_id AND p.coach_id = p_coach_id;
  DELETE FROM public.workout_plans p
  WHERE p.coach_id = p_coach_id
    AND NOT EXISTS (SELECT 1 FROM public.workout_plan_revisions r WHERE r.workout_plan_id = p.id);
  DELETE FROM public.exercises e
  WHERE e.owner_coach_id = p_coach_id
    AND NOT EXISTS (SELECT 1 FROM public.workout_revision_exercises r WHERE r.exercise_id = e.id);

  DELETE FROM public.diet_assignments a
  WHERE a.coach_id = p_coach_id
    AND NOT EXISTS (SELECT 1 FROM public.meal_logs l WHERE l.diet_assignment_id = a.id);
  DELETE FROM public.diet_plan_revisions r
  USING public.diet_plans p
  WHERE p.id = r.diet_plan_id AND p.coach_id = p_coach_id
    AND NOT EXISTS (
      SELECT 1 FROM public.diet_assignments a WHERE a.diet_plan_revision_id = r.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.diet_revision_meals m
      JOIN public.meal_logs l ON l.diet_revision_meal_id = m.id
      WHERE m.revision_id = r.id
    );
  DELETE FROM public.diet_meals m
  USING public.diet_plans p
  WHERE p.id = m.diet_plan_id AND p.coach_id = p_coach_id;
  DELETE FROM public.diet_plans p
  WHERE p.coach_id = p_coach_id
    AND NOT EXISTS (SELECT 1 FROM public.diet_plan_revisions r WHERE r.diet_plan_id = p.id);
  DELETE FROM public.foods f
  WHERE f.owner_coach_id = p_coach_id
    AND NOT EXISTS (SELECT 1 FROM public.diet_revision_food_items r WHERE r.food_id = f.id);

  PERFORM set_config('formfit.deleting_account', '', true);
END;
$$;

-- The rest goes with the profile: ON DELETE CASCADE.
CREATE FUNCTION public.clean_up_account()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_coaches uuid[];
  v_coach uuid;
BEGIN
  -- A client without a coach can't open the app, so nobody is left behind.
  IF EXISTS (SELECT 1 FROM public.coach_clients WHERE coach_id = OLD.id) THEN
    RAISE EXCEPTION 'move this coach''s clients to another coach first' USING ERRCODE = '23503';
  END IF;

  -- These hold a name and email, whether or not they were ever accepted.
  DELETE FROM public.client_invitations
  WHERE accepted_by = OLD.id OR lower(email) = lower(OLD.email);

  -- Coaches who left before this client did.
  SELECT array_agg(DISTINCT a.coach_id) INTO v_coaches
  FROM (
    SELECT coach_id FROM public.workout_assignments WHERE client_id = OLD.id
    UNION
    SELECT coach_id FROM public.diet_assignments WHERE client_id = OLD.id
  ) a
  WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = a.coach_id);

  -- In this order, because a log holds on to its assignment.
  DELETE FROM public.workout_sessions WHERE client_id = OLD.id;
  DELETE FROM public.meal_logs WHERE client_id = OLD.id;
  DELETE FROM public.workout_assignments WHERE client_id = OLD.id;
  DELETE FROM public.diet_assignments WHERE client_id = OLD.id;

  -- Plans kept only for this client's logs aren't needed any more.
  FOREACH v_coach IN ARRAY coalesce(v_coaches, '{}') LOOP
    PERFORM public.delete_coach_work(v_coach);
  END LOOP;

  PERFORM public.delete_coach_work(OLD.id);
  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_coach_work(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.clean_up_account() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER profiles_clean_up_account
BEFORE DELETE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.clean_up_account();

-- ---------------------------------------------------------------------------
-- What the admin app calls
-- ---------------------------------------------------------------------------

-- Raises unless this admin may delete this account now. The app asks before it
-- removes someone's pictures, which can't be undone. Admins, which includes
-- the one asking, are removed by hand first (docs/AUTH.md).
CREATE FUNCTION public.admin_check_delete_account(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.require_admin();

  -- Locked, so nobody can join this coach in the meantime.
  PERFORM 1 FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND
    OR EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = p_user_id) THEN
    RAISE EXCEPTION 'this account cannot be deleted' USING ERRCODE = '55000';
  END IF;

  IF EXISTS (SELECT 1 FROM public.coach_clients WHERE coach_id = p_user_id) THEN
    RAISE EXCEPTION 'move this coach''s clients to another coach first' USING ERRCODE = '23503';
  END IF;
END;
$$;

CREATE FUNCTION public.admin_delete_account(p_user_id uuid, p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reason text := trim(coalesce(p_reason, ''));
BEGIN
  PERFORM public.admin_check_delete_account(p_user_id);

  IF v_reason = '' THEN
    RAISE EXCEPTION 'a reason is required' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.admin_actions (admin_id, action, target_id, reason)
  SELECT auth.uid(), 'delete_' || role, id, v_reason FROM public.profiles WHERE id = p_user_id;

  DELETE FROM auth.users WHERE id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_check_delete_account(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_delete_account(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_check_delete_account(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_account(uuid, text) TO authenticated;
