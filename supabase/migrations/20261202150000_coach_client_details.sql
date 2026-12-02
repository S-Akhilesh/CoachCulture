-- FormFit: coach-owned details on the coach–client relationship (Phase 1.2)
--
-- The coach dashboard tracks a goal, start date and private notes per client.
-- These belong to the relationship (the coach's view of the client), not to the
-- client's own profile, so they live on coach_clients and are covered by its
-- existing RLS (coach may read/update only their own rows).
--
-- Also closes a gap: coach_clients_update_coach let a coach rewrite client_id
-- (or coach_id) on their own row, which could attach them to an unrelated
-- client. The pair is now immutable outside service_role.

ALTER TABLE public.coach_clients
  ADD COLUMN fitness_goal text NOT NULL DEFAULT '',
  ADD COLUMN start_date date NOT NULL DEFAULT (timezone('utc', now()))::date,
  ADD COLUMN notes text NOT NULL DEFAULT '',
  ADD CONSTRAINT coach_clients_fitness_goal_reasonable CHECK (char_length(fitness_goal) <= 100),
  ADD CONSTRAINT coach_clients_notes_reasonable CHECK (char_length(notes) <= 5000);

-- Existing rows: start date = when the relationship was created.
UPDATE public.coach_clients SET start_date = (created_at AT TIME ZONE 'utc')::date;

CREATE OR REPLACE FUNCTION public.protect_coach_client_pair()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (NEW.coach_id IS DISTINCT FROM OLD.coach_id
      OR NEW.client_id IS DISTINCT FROM OLD.client_id)
     AND NOT public.is_service_role() THEN
    RAISE EXCEPTION 'coach_clients.coach_id and client_id cannot be changed';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_coach_client_pair() FROM PUBLIC;

CREATE TRIGGER coach_clients_protect_pair
BEFORE UPDATE OF coach_id, client_id ON public.coach_clients
FOR EACH ROW
EXECUTE FUNCTION public.protect_coach_client_pair();

-- Coaches can revoke their own pending invitations (status -> 'revoked').
-- The existing client_invitations UPDATE policy already scopes rows to the coach.
