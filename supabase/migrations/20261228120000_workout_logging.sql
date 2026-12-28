-- FormFit: workout logging on real data (Phase 2.2)
--
-- Saving a published plan moves every active assignment to a new revision, but
-- a workout stays on the revision it was started from. Two rules written before
-- that assumed the assignment never moves:
--
-- 1. enforce_workout_session_integrity compared the session's day with the
--    assignment's *current* revision on every update, so a client couldn't
--    finish a workout after their coach edited the plan. The comparison now
--    runs only when a session is created or pointed somewhere else.
-- 2. client_can_read_workout_revision only covered revisions an assignment
--    points at now, so past workouts lost their day and exercise names. It now
--    also covers revisions the client has logged a workout against.
--
-- 3. A client has at most one unfinished workout per plan day, so a double tap
--    or a second device continues the same one.

CREATE OR REPLACE FUNCTION public.enforce_workout_session_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  assignment_client uuid;
  assignment_status public.assignment_status;
  assignment_revision uuid;
  day_revision uuid;
BEGIN
  SELECT client_id, status, workout_plan_revision_id
  INTO assignment_client, assignment_status, assignment_revision
  FROM public.workout_assignments
  WHERE id = NEW.workout_assignment_id;

  IF assignment_client IS NULL THEN
    RAISE EXCEPTION 'workout_assignment_id not found';
  END IF;

  IF assignment_client <> NEW.client_id THEN
    RAISE EXCEPTION 'workout session client must match assignment client';
  END IF;

  -- New sessions require an active assignment; existing ones may still be
  -- updated after the assignment is cancelled/completed.
  IF TG_OP = 'INSERT' AND assignment_status <> 'active' THEN
    RAISE EXCEPTION 'workout sessions require an active assignment';
  END IF;

  -- An existing session keeps the revision day it was started from.
  IF TG_OP = 'UPDATE'
     AND NEW.workout_assignment_id = OLD.workout_assignment_id
     AND NEW.workout_revision_day_id = OLD.workout_revision_day_id THEN
    RETURN NEW;
  END IF;

  SELECT revision_id INTO day_revision
  FROM public.workout_revision_days
  WHERE id = NEW.workout_revision_day_id;

  IF day_revision IS NULL THEN
    RAISE EXCEPTION 'workout_revision_day_id not found';
  END IF;

  IF day_revision <> assignment_revision THEN
    RAISE EXCEPTION 'workout day must belong to the assigned plan revision';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.client_can_read_workout_revision(p_revision_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workout_assignments wa
    WHERE wa.workout_plan_revision_id = p_revision_id
      AND wa.client_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1
    FROM public.workout_sessions ws
    JOIN public.workout_revision_days d ON d.id = ws.workout_revision_day_id
    WHERE d.revision_id = p_revision_id
      AND ws.client_id = auth.uid()
  );
$$;

CREATE UNIQUE INDEX workout_sessions_one_open_per_day
  ON public.workout_sessions (client_id, workout_revision_day_id)
  WHERE status = 'in_progress';

ALTER TABLE public.workout_sessions
  ADD CONSTRAINT workout_sessions_notes_length CHECK (char_length(notes) <= 2000);
