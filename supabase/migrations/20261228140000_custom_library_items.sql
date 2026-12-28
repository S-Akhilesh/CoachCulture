-- Coaches' own exercises and foods (rows with owner_coach_id set).
-- The tables and their access rules already exist; this adds micronutrients
-- and stops a coach from having two items with the same name.

-- Per serving, e.g. {"fiber": 4, "iron": 1.2}. A key that's missing is unknown,
-- not zero. The app defines the keys and units (packages/shared/src/library-items.ts).
ALTER TABLE public.foods
  ADD COLUMN micronutrients jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD CONSTRAINT foods_micronutrients_object CHECK (
    jsonb_typeof(micronutrients) = 'object'
    AND length(micronutrients::text) <= 2000
  );

CREATE UNIQUE INDEX exercises_coach_name_key
  ON public.exercises (owner_coach_id, lower(name)) WHERE owner_coach_id IS NOT NULL;

CREATE UNIQUE INDEX foods_coach_name_key
  ON public.foods (owner_coach_id, lower(name)) WHERE owner_coach_id IS NOT NULL;
