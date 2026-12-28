-- FormFit: meal logging on real data (Phase 2.3)
--
-- 1. meal_logs.log_date: the client's own calendar day. "Today" depends on
--    their time zone, so it can't be worked out from logged_at. One log per
--    client, meal and day.
-- 2. The same two fixes workouts got in 20261228120000: a coach's plan edit
--    must not block updates to an existing log or hide the meal it was for.
-- 3. save_meal_log: one atomic save of a meal and what was eaten, with
--    nutrition worked out here from the food library.

ALTER TABLE public.meal_logs
  ADD COLUMN log_date date NOT NULL DEFAULT (timezone('utc', now()))::date,
  ADD CONSTRAINT meal_logs_notes_length CHECK (char_length(notes) <= 2000),
  ADD CONSTRAINT meal_logs_one_per_day UNIQUE (client_id, diet_revision_meal_id, log_date);

CREATE INDEX meal_logs_client_date_idx ON public.meal_logs (client_id, log_date DESC);

CREATE OR REPLACE FUNCTION public.enforce_meal_log_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  assignment_client uuid;
  assignment_status public.assignment_status;
  assignment_revision uuid;
  meal_revision uuid;
BEGIN
  SELECT client_id, status, diet_plan_revision_id
  INTO assignment_client, assignment_status, assignment_revision
  FROM public.diet_assignments
  WHERE id = NEW.diet_assignment_id;

  IF assignment_client IS NULL THEN
    RAISE EXCEPTION 'diet_assignment_id not found';
  END IF;

  IF assignment_client <> NEW.client_id THEN
    RAISE EXCEPTION 'meal log client must match assignment client';
  END IF;

  IF TG_OP = 'INSERT' AND assignment_status <> 'active' THEN
    RAISE EXCEPTION 'meal logs require an active diet assignment';
  END IF;

  -- An existing log keeps the revision meal it was made for.
  IF TG_OP = 'UPDATE'
     AND NEW.diet_assignment_id = OLD.diet_assignment_id
     AND NEW.diet_revision_meal_id = OLD.diet_revision_meal_id THEN
    RETURN NEW;
  END IF;

  SELECT revision_id INTO meal_revision
  FROM public.diet_revision_meals
  WHERE id = NEW.diet_revision_meal_id;

  IF meal_revision IS NULL THEN
    RAISE EXCEPTION 'diet_revision_meal_id not found';
  END IF;

  IF meal_revision <> assignment_revision THEN
    RAISE EXCEPTION 'meal must belong to the assigned diet plan revision';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.client_can_read_diet_revision(p_revision_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.diet_assignments da
    WHERE da.diet_plan_revision_id = p_revision_id
      AND da.client_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1
    FROM public.meal_logs ml
    JOIN public.diet_revision_meals m ON m.id = ml.diet_revision_meal_id
    WHERE m.revision_id = p_revision_id
      AND ml.client_id = auth.uid()
  );
$$;

-- p_quantities maps a revision food item id to the servings eaten; foods left
-- out count as eaten as prescribed. SECURITY INVOKER: row-level security still
-- applies to every read and write.
CREATE OR REPLACE FUNCTION public.save_meal_log(
  p_meal_id uuid,
  p_date date,
  p_eaten boolean,
  p_quantities jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_client uuid := auth.uid();
  v_status public.meal_log_status :=
    CASE WHEN p_eaten THEN 'completed' ELSE 'pending' END;
  v_log_id uuid;
  v_assignment uuid;
BEGIN
  IF v_client IS NULL OR NOT public.is_client() THEN
    RAISE EXCEPTION 'only clients can log meals';
  END IF;

  -- Time zones put a client's day at most one off from UTC's.
  IF p_date IS NULL
     OR abs(p_date - (timezone('utc', now()))::date) > 1 THEN
    RAISE EXCEPTION 'meals can only be logged for today';
  END IF;

  IF jsonb_typeof(coalesce(p_quantities, '{}'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION 'invalid meal quantities';
  END IF;

  -- A log made before the coach edited the plan can still be corrected.
  UPDATE public.meal_logs
  SET logged_at = CASE
        WHEN v_status = 'completed' AND status <> 'completed'
        THEN timezone('utc', now()) ELSE logged_at END,
      status = v_status
  WHERE client_id = v_client
    AND diet_revision_meal_id = p_meal_id
    AND log_date = p_date
  RETURNING id INTO v_log_id;

  IF v_log_id IS NULL THEN
    SELECT a.id INTO v_assignment
    FROM public.diet_assignments a
    JOIN public.diet_revision_meals m ON m.revision_id = a.diet_plan_revision_id
    WHERE a.client_id = v_client
      AND a.status = 'active'
      AND m.id = p_meal_id;

    IF v_assignment IS NULL THEN
      RAISE EXCEPTION 'meal is not in your current plan';
    END IF;

    INSERT INTO public.meal_logs (
      client_id, diet_assignment_id, diet_revision_meal_id, log_date, status
    )
    VALUES (v_client, v_assignment, p_meal_id, p_date, v_status)
    ON CONFLICT ON CONSTRAINT meal_logs_one_per_day
      DO UPDATE SET status = EXCLUDED.status
    RETURNING id INTO v_log_id;
  END IF;

  INSERT INTO public.meal_log_items (
    meal_log_id, diet_revision_food_item_id, food_id,
    actual_quantity, actual_calories, actual_protein, actual_carbs, actual_fat
  )
  SELECT
    v_log_id, eaten.id, f.id, eaten.quantity,
    round(f.calories * eaten.quantity, 2),
    round(f.protein * eaten.quantity, 2),
    round(f.carbohydrates * eaten.quantity, 2),
    round(f.fat * eaten.quantity, 2)
  FROM (
    SELECT fi.id, fi.food_id,
           round(coalesce((p_quantities ->> fi.id::text)::numeric, fi.quantity), 2) AS quantity
    FROM public.diet_revision_food_items fi
    WHERE fi.revision_meal_id = p_meal_id
  ) eaten
  JOIN public.foods f ON f.id = eaten.food_id
  ON CONFLICT ON CONSTRAINT meal_log_items_log_prescribed_unique
    DO UPDATE SET
      actual_quantity = EXCLUDED.actual_quantity,
      actual_calories = EXCLUDED.actual_calories,
      actual_protein = EXCLUDED.actual_protein,
      actual_carbs = EXCLUDED.actual_carbs,
      actual_fat = EXCLUDED.actual_fat;

  RETURN v_log_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_meal_log(uuid, date, boolean, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_meal_log(uuid, date, boolean, jsonb) TO authenticated;
