-- FormFit: workout plans on real data (Phase 1.4)
--
-- 1. Columns the coach builder already uses: a day "focus", the plan's target
--    days per week, and archived_at for plans that can no longer be deleted
--    (published revisions are immutable, and assignments reference them).
-- 2. publish_workout_plan copies the new focus column into revisions.
-- 3. save_workout_plan: one atomic save of the whole plan (details, days,
--    exercises). Published plans always publish a new revision on save and
--    move every active assignment to it ("plan edits move everyone").
-- 4. set_workout_plan_clients: make the plan's active assignments match a
--    list of clients. A client has one active workout plan, so assigning
--    replaces whatever plan they were on.
-- 5. delete_workout_plan: hard-delete untouched drafts, archive the rest.
--
-- All three new functions are SECURITY INVOKER: row-level security still
-- applies to every read and write they make.

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------

ALTER TABLE public.workout_plans
  ADD COLUMN days_per_week smallint NOT NULL DEFAULT 3,
  ADD COLUMN archived_at timestamptz,
  ADD CONSTRAINT workout_plans_days_per_week_range CHECK (days_per_week BETWEEN 1 AND 7),
  ADD CONSTRAINT workout_plans_name_length CHECK (char_length(name) <= 120),
  ADD CONSTRAINT workout_plans_goal_length CHECK (char_length(goal) <= 60),
  ADD CONSTRAINT workout_plans_description_length CHECK (char_length(description) <= 2000);

CREATE INDEX workout_plans_coach_live_idx
  ON public.workout_plans (coach_id, updated_at DESC)
  WHERE archived_at IS NULL;

ALTER TABLE public.workout_days
  ADD COLUMN focus text NOT NULL DEFAULT '',
  ADD CONSTRAINT workout_days_focus_length CHECK (char_length(focus) <= 60),
  ADD CONSTRAINT workout_days_name_length CHECK (char_length(day_name) <= 60);

ALTER TABLE public.workout_revision_days
  ADD COLUMN focus text NOT NULL DEFAULT '';

ALTER TABLE public.workout_exercises
  ADD CONSTRAINT workout_exercises_sets_max CHECK (sets <= 50),
  ADD CONSTRAINT workout_exercises_reps_length CHECK (char_length(reps) <= 40),
  ADD CONSTRAINT workout_exercises_rest_max CHECK (rest_seconds IS NULL OR rest_seconds <= 3600),
  ADD CONSTRAINT workout_exercises_notes_length CHECK (char_length(coach_notes) <= 1000);

-- ---------------------------------------------------------------------------
-- publish_workout_plan: same as before, plus focus
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.publish_workout_plan(p_plan_id uuid)
RETURNS public.workout_plan_revisions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  plan_row public.workout_plans;
  new_revision integer;
  rev public.workout_plan_revisions;
  day_row public.workout_days;
  new_day_id uuid;
  ex_row public.workout_exercises;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication required';
  END IF;

  SELECT * INTO plan_row
  FROM public.workout_plans
  WHERE id = p_plan_id
  FOR UPDATE;

  IF plan_row.id IS NULL THEN
    RAISE EXCEPTION 'workout plan not found';
  END IF;

  IF plan_row.coach_id <> auth.uid() THEN
    RAISE EXCEPTION 'only the owning coach can publish this plan';
  END IF;

  PERFORM set_config('formfit.publishing', '1', true);

  new_revision := plan_row.current_revision + 1;

  INSERT INTO public.workout_plan_revisions (
    workout_plan_id, revision, name, goal, description, published_by
  )
  VALUES (
    plan_row.id, new_revision, plan_row.name, plan_row.goal, plan_row.description, auth.uid()
  )
  RETURNING * INTO rev;

  FOR day_row IN
    SELECT * FROM public.workout_days
    WHERE workout_plan_id = plan_row.id
    ORDER BY day_order
  LOOP
    INSERT INTO public.workout_revision_days (
      revision_id, day_name, day_order, is_rest_day, focus
    )
    VALUES (rev.id, day_row.day_name, day_row.day_order, day_row.is_rest_day, day_row.focus)
    RETURNING id INTO new_day_id;

    FOR ex_row IN
      SELECT * FROM public.workout_exercises
      WHERE workout_day_id = day_row.id
      ORDER BY exercise_order
    LOOP
      INSERT INTO public.workout_revision_exercises (
        revision_day_id, exercise_id, exercise_order, sets, reps,
        prescribed_weight, rest_seconds, coach_notes
      )
      VALUES (
        new_day_id, ex_row.exercise_id, ex_row.exercise_order, ex_row.sets,
        ex_row.reps, ex_row.prescribed_weight, ex_row.rest_seconds, ex_row.coach_notes
      );
    END LOOP;
  END LOOP;

  PERFORM set_config('formfit.publishing', '0', true);

  UPDATE public.workout_plans
  SET current_revision = new_revision,
      status = 'active',
      updated_at = timezone('utc', now())
  WHERE id = plan_row.id;

  RETURN rev;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_workout_plan(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.publish_workout_plan(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- save_workout_plan
--
-- p_plan shape:
-- { "name", "goal", "description", "daysPerWeek",
--   "days": [ { "name", "focus", "isRestDay",
--               "exercises": [ { "exerciseId", "sets", "reps", "restSeconds", "notes" } ] } ] }
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.save_workout_plan(
  p_plan_id uuid,
  p_plan jsonb,
  p_publish boolean
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_coach uuid := auth.uid();
  v_plan_id uuid;
  v_current integer;
  v_publish boolean := coalesce(p_publish, false);
  v_day jsonb;
  v_day_id uuid;
  v_day_order integer := 0;
  v_is_rest boolean;
  v_ex jsonb;
  v_ex_order integer;
  v_exercise_id uuid;
  v_rev public.workout_plan_revisions;
BEGIN
  IF v_coach IS NULL OR NOT public.is_coach() THEN
    RAISE EXCEPTION 'only coaches can save workout plans';
  END IF;

  IF jsonb_typeof(p_plan) IS DISTINCT FROM 'object'
     OR jsonb_typeof(coalesce(p_plan -> 'days', '[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION 'invalid workout plan payload';
  END IF;

  IF p_plan_id IS NULL THEN
    INSERT INTO public.workout_plans (coach_id, name, goal, description, days_per_week)
    VALUES (
      v_coach,
      coalesce(p_plan ->> 'name', ''),
      coalesce(p_plan ->> 'goal', ''),
      coalesce(p_plan ->> 'description', ''),
      coalesce((p_plan ->> 'daysPerWeek')::smallint, 3)
    )
    RETURNING id, current_revision INTO v_plan_id, v_current;
  ELSE
    UPDATE public.workout_plans
    SET name = coalesce(p_plan ->> 'name', ''),
        goal = coalesce(p_plan ->> 'goal', ''),
        description = coalesce(p_plan ->> 'description', ''),
        days_per_week = coalesce((p_plan ->> 'daysPerWeek')::smallint, 3)
    WHERE id = p_plan_id
      AND coach_id = v_coach
      AND archived_at IS NULL
    RETURNING id, current_revision INTO v_plan_id, v_current;

    IF v_plan_id IS NULL THEN
      RAISE EXCEPTION 'workout plan not found';
    END IF;

    -- Workspace rows are rebuilt from the payload; revisions keep history.
    DELETE FROM public.workout_days WHERE workout_plan_id = v_plan_id;
  END IF;

  -- Once published, every save publishes: clients never see a half-edited plan
  -- and the workspace never drifts from what assigned clients follow.
  IF v_current >= 1 THEN
    v_publish := true;
  END IF;

  FOR v_day IN
    SELECT value FROM jsonb_array_elements(coalesce(p_plan -> 'days', '[]'::jsonb))
  LOOP
    v_day_order := v_day_order + 1;
    v_is_rest := coalesce((v_day ->> 'isRestDay')::boolean, false);

    INSERT INTO public.workout_days (workout_plan_id, day_name, day_order, is_rest_day, focus)
    VALUES (
      v_plan_id,
      coalesce(nullif(trim(v_day ->> 'name'), ''), 'Day ' || v_day_order),
      v_day_order,
      v_is_rest,
      coalesce(v_day ->> 'focus', '')
    )
    RETURNING id INTO v_day_id;

    IF v_is_rest THEN
      CONTINUE;
    END IF;

    v_ex_order := 0;
    FOR v_ex IN
      SELECT value FROM jsonb_array_elements(coalesce(v_day -> 'exercises', '[]'::jsonb))
    LOOP
      v_ex_order := v_ex_order + 1;
      v_exercise_id := (v_ex ->> 'exerciseId')::uuid;

      -- Only the global library or this coach's own exercises.
      IF NOT EXISTS (
        SELECT 1 FROM public.exercises e
        WHERE e.id = v_exercise_id
          AND (e.owner_coach_id IS NULL OR e.owner_coach_id = v_coach)
      ) THEN
        RAISE EXCEPTION 'unknown exercise in workout plan';
      END IF;

      INSERT INTO public.workout_exercises (
        workout_day_id, exercise_id, exercise_order, sets, reps, rest_seconds, coach_notes
      )
      VALUES (
        v_day_id,
        v_exercise_id,
        v_ex_order,
        coalesce((v_ex ->> 'sets')::integer, 1),
        coalesce(v_ex ->> 'reps', ''),
        (v_ex ->> 'restSeconds')::integer,
        coalesce(v_ex ->> 'notes', '')
      );
    END LOOP;
  END LOOP;

  IF v_publish THEN
    v_rev := public.publish_workout_plan(v_plan_id);

    UPDATE public.workout_assignments
    SET workout_plan_revision_id = v_rev.id
    WHERE workout_plan_id = v_plan_id
      AND status = 'active';
  END IF;

  RETURN v_plan_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_workout_plan(uuid, jsonb, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_workout_plan(uuid, jsonb, boolean) TO authenticated;

-- ---------------------------------------------------------------------------
-- set_workout_plan_clients
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_workout_plan_clients(
  p_plan_id uuid,
  p_client_ids uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_coach uuid := auth.uid();
  v_plan public.workout_plans;
  v_ids uuid[] := coalesce(p_client_ids, '{}');
  v_rev_id uuid;
  v_client uuid;
BEGIN
  IF v_coach IS NULL OR NOT public.is_coach() THEN
    RAISE EXCEPTION 'only coaches can assign workout plans';
  END IF;

  SELECT * INTO v_plan
  FROM public.workout_plans
  WHERE id = p_plan_id
    AND coach_id = v_coach
    AND archived_at IS NULL;

  IF v_plan.id IS NULL THEN
    RAISE EXCEPTION 'workout plan not found';
  END IF;

  -- Unassign clients no longer in the list.
  UPDATE public.workout_assignments
  SET status = 'cancelled'
  WHERE workout_plan_id = p_plan_id
    AND status = 'active'
    AND NOT (client_id = ANY (v_ids));

  IF cardinality(v_ids) = 0 THEN
    RETURN;
  END IF;

  IF v_plan.current_revision < 1 THEN
    RAISE EXCEPTION 'publish the plan before assigning it';
  END IF;

  SELECT id INTO v_rev_id
  FROM public.workout_plan_revisions
  WHERE workout_plan_id = p_plan_id
    AND revision = v_plan.current_revision;

  FOREACH v_client IN ARRAY v_ids
  LOOP
    IF EXISTS (
      SELECT 1 FROM public.workout_assignments
      WHERE workout_plan_id = p_plan_id
        AND client_id = v_client
        AND status = 'active'
    ) THEN
      CONTINUE;
    END IF;

    IF NOT public.coach_owns_client(v_client) THEN
      RAISE EXCEPTION 'client is not on your active roster';
    END IF;

    -- One active workout plan per client: this one replaces the old one.
    UPDATE public.workout_assignments
    SET status = 'cancelled'
    WHERE client_id = v_client
      AND coach_id = v_coach
      AND status = 'active';

    INSERT INTO public.workout_assignments (
      workout_plan_id, workout_plan_revision_id, coach_id, client_id, start_date, status
    )
    VALUES (
      p_plan_id, v_rev_id, v_coach, v_client, (timezone('utc', now()))::date, 'active'
    );
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.set_workout_plan_clients(uuid, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_workout_plan_clients(uuid, uuid[]) TO authenticated;

-- ---------------------------------------------------------------------------
-- delete_workout_plan: returns 'deleted' or 'archived'
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.delete_workout_plan(p_plan_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_coach uuid := auth.uid();
  v_plan public.workout_plans;
BEGIN
  IF v_coach IS NULL OR NOT public.is_coach() THEN
    RAISE EXCEPTION 'only coaches can delete workout plans';
  END IF;

  SELECT * INTO v_plan
  FROM public.workout_plans
  WHERE id = p_plan_id
    AND coach_id = v_coach
    AND archived_at IS NULL;

  IF v_plan.id IS NULL THEN
    RAISE EXCEPTION 'workout plan not found';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.workout_assignments
    WHERE workout_plan_id = p_plan_id AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'unassign every client before deleting this plan';
  END IF;

  -- Never published and never assigned: nothing references it.
  IF v_plan.current_revision = 0 AND NOT EXISTS (
    SELECT 1 FROM public.workout_assignments WHERE workout_plan_id = p_plan_id
  ) THEN
    DELETE FROM public.workout_plans WHERE id = p_plan_id;
    RETURN 'deleted';
  END IF;

  -- Published revisions are immutable and may back client history.
  UPDATE public.workout_plans
  SET archived_at = timezone('utc', now())
  WHERE id = p_plan_id;

  RETURN 'archived';
END;
$$;

REVOKE ALL ON FUNCTION public.delete_workout_plan(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_workout_plan(uuid) TO authenticated;
