-- FormFit: coach-only client notes, step 2 of 2 (contract)
--
-- Removes the copy of the notes that sits on coach_clients. Apply only after
-- the coach app that uses coach_client_notes is live in production: earlier
-- versions select this column and would fail. Dropping it can't be undone.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.coach_clients cc
    WHERE cc.notes <> ''
      AND NOT EXISTS (
        SELECT 1 FROM public.coach_client_notes n WHERE n.coach_client_id = cc.id
      )
  ) THEN
    RAISE EXCEPTION 'some coach notes were never copied to coach_client_notes';
  END IF;
END;
$$;

DROP TRIGGER coach_clients_mirror_notes ON public.coach_clients;
DROP FUNCTION public.mirror_coach_client_notes();

ALTER TABLE public.coach_clients DROP COLUMN notes;
