-- FormFit: diet plans on real data (Phase 1.5)
--
-- Mirrors 20261203120000_workout_plan_save for the diet tables:
-- 1. Columns the coach builder already uses: free-text meal "timing"
--    ("8:00 AM", "Post-workout"), a stable order for foods within a meal,
--    and archived_at for plans that can no longer be deleted.
-- 2. publish_diet_plan copies timing and item order into revisions.
-- 3. save_diet_plan: one atomic save of the whole plan. Published plans always
--    publish a new revision and move every active assignment to it.
-- 4. set_diet_plan_clients: one active diet plan per client.
-- 5. delete_diet_plan: hard-delete untouched drafts, archive the rest.
--
-- The new functions are SECURITY INVOKER: row-level security still applies.

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------

ALTER TABLE public.diet_plans
  ADD COLUMN archived_at timestamptz,
  ADD CONSTRAINT diet_plans_name_length CHECK (char_length(name) <= 120),
  ADD CONSTRAINT diet_plans_goal_length CHECK (char_length(goal) <= 60),
  ADD CONSTRAINT diet_plans_description_length CHECK (char_length(description) <= 2000),
  ADD CONSTRAINT diet_plans_calories_max CHECK (daily_calories IS NULL OR daily_calories <= 20000),
  ADD CONSTRAINT diet_plans_macros_max CHECK (
    coalesce(protein_target, 0) <= 2000
    AND coalesce(carbs_target, 0) <= 2000
    AND coalesce(fat_target, 0) <= 2000
  );

CREATE INDEX diet_plans_coach_live_idx
  ON public.diet_plans (coach_id, updated_at DESC)
  WHERE archived_at IS NULL;

ALTER TABLE public.diet_meals
  ADD COLUMN timing text NOT NULL DEFAULT '',
  ADD CONSTRAINT diet_meals_timing_length CHECK (char_length(timing) <= 40),
  ADD CONSTRAINT diet_meals_name_length CHECK (char_length(name) <= 60),
  ADD CONSTRAINT diet_meals_notes_length CHECK (char_length(notes) <= 1000);

ALTER TABLE public.diet_revision_meals
  ADD COLUMN timing text NOT NULL DEFAULT '';

ALTER TABLE public.diet_food_items
  ADD COLUMN item_order integer NOT NULL DEFAULT 1,
  ADD CONSTRAINT diet_food_items_order_positive CHECK (item_order >= 1),
  ADD CONSTRAINT diet_food_items_quantity_max CHECK (quantity <= 100),
  ADD CONSTRAINT diet_food_items_notes_length CHECK (char_length(coach_notes) <= 500);

ALTER TABLE public.diet_revision_food_items
  ADD COLUMN item_order integer NOT NULL DEFAULT 1;

-- ---------------------------------------------------------------------------
-- publish_diet_plan: same as before, plus timing and item order
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.publish_diet_plan(p_plan_id uuid)
RETURNS public.diet_plan_revisions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  plan_row public.diet_plans;
  new_revision integer;
  rev public.diet_plan_revisions;
  meal_row public.diet_meals;
  new_meal_id uuid;
  item_row public.diet_food_items;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication required';
  END IF;

  SELECT * INTO plan_row
  FROM public.diet_plans
  WHERE id = p_plan_id
  FOR UPDATE;

  IF plan_row.id IS NULL THEN
    RAISE EXCEPTION 'diet plan not found';
  END IF;

  IF plan_row.coach_id <> auth.uid() THEN
    RAISE EXCEPTION 'only the owning coach can publish this plan';
  END IF;

  PERFORM set_config('formfit.publishing', '1', true);

  new_revision := plan_row.current_revision + 1;

  INSERT INTO public.diet_plan_revisions (
    diet_plan_id, revision, name, goal, description,
    daily_calories, protein_target, carbs_target, fat_target, published_by
  )
  VALUES (
    plan_row.id, new_revision, plan_row.name, plan_row.goal, plan_row.description,
    plan_row.daily_calories, plan_row.protein_target, plan_row.carbs_target,
    plan_row.fat_target, auth.uid()
  )
  RETURNING * INTO rev;

  FOR meal_row IN
    SELECT * FROM public.diet_meals
    WHERE diet_plan_id = plan_row.id
    ORDER BY meal_order
  LOOP
    INSERT INTO public.diet_revision_meals (
      revision_id, name, meal_order, meal_time, notes, timing
    )
    VALUES (
      rev.id, meal_row.name, meal_row.meal_order, meal_row.meal_time, meal_row.notes,
      meal_row.timing
    )
    RETURNING id INTO new_meal_id;

    FOR item_row IN
      SELECT * FROM public.diet_food_items
      WHERE diet_meal_id = meal_row.id
      ORDER BY item_order, created_at
    LOOP
      INSERT INTO public.diet_revision_food_items (
        revision_meal_id, food_id, quantity, serving_multiplier, coach_notes, item_order
      )
      VALUES (
        new_meal_id, item_row.food_id, item_row.quantity,
        item_row.serving_multiplier, item_row.coach_notes, item_row.item_order
      );
    END LOOP;
  END LOOP;

  PERFORM set_config('formfit.publishing', '0', true);

  UPDATE public.diet_plans
  SET current_revision = new_revision,
      status = 'active',
      updated_at = timezone('utc', now())
  WHERE id = plan_row.id;

  RETURN rev;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_diet_plan(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.publish_diet_plan(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- save_diet_plan
--
-- p_plan shape:
-- { "name", "goal", "description",
--   "calorieTarget", "proteinTarget", "carbsTarget", "fatTarget",
--   "meals": [ { "name", "timing", "notes",
--                "foods": [ { "foodId", "quantity", "notes" } ] } ] }
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.save_diet_plan(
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
  v_meal jsonb;
  v_meal_id uuid;
  v_meal_order integer := 0;
  v_food jsonb;
  v_item_order integer;
  v_food_id uuid;
  v_rev public.diet_plan_revisions;
BEGIN
  IF v_coach IS NULL OR NOT public.is_coach() THEN
    RAISE EXCEPTION 'only coaches can save diet plans';
  END IF;

  IF jsonb_typeof(p_plan) IS DISTINCT FROM 'object'
     OR jsonb_typeof(coalesce(p_plan -> 'meals', '[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION 'invalid diet plan payload';
  END IF;

  IF p_plan_id IS NULL THEN
    INSERT INTO public.diet_plans (
      coach_id, name, goal, description,
      daily_calories, protein_target, carbs_target, fat_target
    )
    VALUES (
      v_coach,
      coalesce(p_plan ->> 'name', ''),
      coalesce(p_plan ->> 'goal', ''),
      coalesce(p_plan ->> 'description', ''),
      (p_plan ->> 'calorieTarget')::numeric,
      (p_plan ->> 'proteinTarget')::numeric,
      (p_plan ->> 'carbsTarget')::numeric,
      (p_plan ->> 'fatTarget')::numeric
    )
    RETURNING id, current_revision INTO v_plan_id, v_current;
  ELSE
    UPDATE public.diet_plans
    SET name = coalesce(p_plan ->> 'name', ''),
        goal = coalesce(p_plan ->> 'goal', ''),
        description = coalesce(p_plan ->> 'description', ''),
        daily_calories = (p_plan ->> 'calorieTarget')::numeric,
        protein_target = (p_plan ->> 'proteinTarget')::numeric,
        carbs_target = (p_plan ->> 'carbsTarget')::numeric,
        fat_target = (p_plan ->> 'fatTarget')::numeric
    WHERE id = p_plan_id
      AND coach_id = v_coach
      AND archived_at IS NULL
    RETURNING id, current_revision INTO v_plan_id, v_current;

    IF v_plan_id IS NULL THEN
      RAISE EXCEPTION 'diet plan not found';
    END IF;

    -- Workspace rows are rebuilt from the payload; revisions keep history.
    DELETE FROM public.diet_meals WHERE diet_plan_id = v_plan_id;
  END IF;

  -- Once published, every save publishes (see save_workout_plan).
  IF v_current >= 1 THEN
    v_publish := true;
  END IF;

  FOR v_meal IN
    SELECT value FROM jsonb_array_elements(coalesce(p_plan -> 'meals', '[]'::jsonb))
  LOOP
    v_meal_order := v_meal_order + 1;

    INSERT INTO public.diet_meals (diet_plan_id, name, meal_order, timing, notes)
    VALUES (
      v_plan_id,
      coalesce(nullif(trim(v_meal ->> 'name'), ''), 'Meal ' || v_meal_order),
      v_meal_order,
      coalesce(v_meal ->> 'timing', ''),
      coalesce(v_meal ->> 'notes', '')
    )
    RETURNING id INTO v_meal_id;

    v_item_order := 0;
    FOR v_food IN
      SELECT value FROM jsonb_array_elements(coalesce(v_meal -> 'foods', '[]'::jsonb))
    LOOP
      v_item_order := v_item_order + 1;
      v_food_id := (v_food ->> 'foodId')::uuid;

      -- Only the global library or this coach's own foods.
      IF NOT EXISTS (
        SELECT 1 FROM public.foods f
        WHERE f.id = v_food_id
          AND (f.owner_coach_id IS NULL OR f.owner_coach_id = v_coach)
      ) THEN
        RAISE EXCEPTION 'unknown food in diet plan';
      END IF;

      INSERT INTO public.diet_food_items (
        diet_meal_id, food_id, item_order, quantity, serving_multiplier, coach_notes
      )
      VALUES (
        v_meal_id,
        v_food_id,
        v_item_order,
        coalesce((v_food ->> 'quantity')::numeric, 1),
        1,
        coalesce(v_food ->> 'notes', '')
      );
    END LOOP;
  END LOOP;

  IF v_publish THEN
    v_rev := public.publish_diet_plan(v_plan_id);

    UPDATE public.diet_assignments
    SET diet_plan_revision_id = v_rev.id
    WHERE diet_plan_id = v_plan_id
      AND status = 'active';
  END IF;

  RETURN v_plan_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_diet_plan(uuid, jsonb, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_diet_plan(uuid, jsonb, boolean) TO authenticated;

-- ---------------------------------------------------------------------------
-- set_diet_plan_clients
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_diet_plan_clients(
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
  v_plan public.diet_plans;
  v_ids uuid[] := coalesce(p_client_ids, '{}');
  v_rev_id uuid;
  v_client uuid;
BEGIN
  IF v_coach IS NULL OR NOT public.is_coach() THEN
    RAISE EXCEPTION 'only coaches can assign diet plans';
  END IF;

  SELECT * INTO v_plan
  FROM public.diet_plans
  WHERE id = p_plan_id
    AND coach_id = v_coach
    AND archived_at IS NULL;

  IF v_plan.id IS NULL THEN
    RAISE EXCEPTION 'diet plan not found';
  END IF;

  UPDATE public.diet_assignments
  SET status = 'cancelled'
  WHERE diet_plan_id = p_plan_id
    AND status = 'active'
    AND NOT (client_id = ANY (v_ids));

  IF cardinality(v_ids) = 0 THEN
    RETURN;
  END IF;

  IF v_plan.current_revision < 1 THEN
    RAISE EXCEPTION 'publish the plan before assigning it';
  END IF;

  SELECT id INTO v_rev_id
  FROM public.diet_plan_revisions
  WHERE diet_plan_id = p_plan_id
    AND revision = v_plan.current_revision;

  FOREACH v_client IN ARRAY v_ids
  LOOP
    IF EXISTS (
      SELECT 1 FROM public.diet_assignments
      WHERE diet_plan_id = p_plan_id
        AND client_id = v_client
        AND status = 'active'
    ) THEN
      CONTINUE;
    END IF;

    IF NOT public.coach_owns_client(v_client) THEN
      RAISE EXCEPTION 'client is not on your active roster';
    END IF;

    -- One active diet plan per client: this one replaces the old one.
    UPDATE public.diet_assignments
    SET status = 'cancelled'
    WHERE client_id = v_client
      AND coach_id = v_coach
      AND status = 'active';

    INSERT INTO public.diet_assignments (
      diet_plan_id, diet_plan_revision_id, coach_id, client_id, start_date, status
    )
    VALUES (
      p_plan_id, v_rev_id, v_coach, v_client, (timezone('utc', now()))::date, 'active'
    );
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.set_diet_plan_clients(uuid, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_diet_plan_clients(uuid, uuid[]) TO authenticated;

-- ---------------------------------------------------------------------------
-- delete_diet_plan: returns 'deleted' or 'archived'
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.delete_diet_plan(p_plan_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_coach uuid := auth.uid();
  v_plan public.diet_plans;
BEGIN
  IF v_coach IS NULL OR NOT public.is_coach() THEN
    RAISE EXCEPTION 'only coaches can delete diet plans';
  END IF;

  SELECT * INTO v_plan
  FROM public.diet_plans
  WHERE id = p_plan_id
    AND coach_id = v_coach
    AND archived_at IS NULL;

  IF v_plan.id IS NULL THEN
    RAISE EXCEPTION 'diet plan not found';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.diet_assignments
    WHERE diet_plan_id = p_plan_id AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'unassign every client before deleting this plan';
  END IF;

  IF v_plan.current_revision = 0 AND NOT EXISTS (
    SELECT 1 FROM public.diet_assignments WHERE diet_plan_id = p_plan_id
  ) THEN
    DELETE FROM public.diet_plans WHERE id = p_plan_id;
    RETURN 'deleted';
  END IF;

  UPDATE public.diet_plans
  SET archived_at = timezone('utc', now())
  WHERE id = p_plan_id;

  RETURN 'archived';
END;
$$;

REVOKE ALL ON FUNCTION public.delete_diet_plan(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_diet_plan(uuid) TO authenticated;
