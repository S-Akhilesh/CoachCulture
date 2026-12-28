-- FormFit: coach-only client notes, step 1 of 2 (expand)
--
-- Coaches and clients can both read a coach_clients row, and row-level security
-- works on whole rows, so the coach's private notes need a table of their own.
--
-- Safe to apply while the previous coach app is live: coach_clients.notes stays
-- in place, and edits made there are mirrored into the new table. Apply
-- 20261222130000 only once the coach app that uses this table is in production.

CREATE TABLE public.coach_client_notes (
  coach_client_id uuid PRIMARY KEY REFERENCES public.coach_clients (id) ON DELETE CASCADE,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT coach_client_notes_reasonable CHECK (char_length(notes) <= 5000)
);

CREATE TRIGGER coach_client_notes_set_updated_at
BEFORE UPDATE ON public.coach_client_notes
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.coach_client_notes ENABLE ROW LEVEL SECURITY;

-- Supabase's default privileges grant everything to anon and authenticated.
REVOKE ALL ON TABLE public.coach_client_notes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.coach_client_notes TO authenticated;
GRANT ALL ON TABLE public.coach_client_notes TO service_role;

-- Only the coach in the relationship. There is deliberately no client policy.
CREATE POLICY coach_client_notes_select_coach
ON public.coach_client_notes FOR SELECT TO authenticated
USING (
  public.is_coach()
  AND EXISTS (
    SELECT 1 FROM public.coach_clients cc
    WHERE cc.id = coach_client_id AND cc.coach_id = auth.uid()
  )
);

CREATE POLICY coach_client_notes_insert_coach
ON public.coach_client_notes FOR INSERT TO authenticated
WITH CHECK (
  public.is_coach()
  AND EXISTS (
    SELECT 1 FROM public.coach_clients cc
    WHERE cc.id = coach_client_id AND cc.coach_id = auth.uid()
  )
);

CREATE POLICY coach_client_notes_update_coach
ON public.coach_client_notes FOR UPDATE TO authenticated
USING (
  public.is_coach()
  AND EXISTS (
    SELECT 1 FROM public.coach_clients cc
    WHERE cc.id = coach_client_id AND cc.coach_id = auth.uid()
  )
)
WITH CHECK (
  public.is_coach()
  AND EXISTS (
    SELECT 1 FROM public.coach_clients cc
    WHERE cc.id = coach_client_id AND cc.coach_id = auth.uid()
  )
);

-- Mirror edits from the previous coach app until the old column is dropped.
-- Only real changes are copied, so re-saving a client there with its notes
-- untouched can't overwrite newer notes written by the new app.
CREATE FUNCTION public.mirror_coach_client_notes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.notes IS DISTINCT FROM OLD.notes THEN
    INSERT INTO public.coach_client_notes (coach_client_id, notes)
    VALUES (NEW.id, NEW.notes)
    ON CONFLICT (coach_client_id) DO UPDATE SET notes = EXCLUDED.notes;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.mirror_coach_client_notes() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER coach_clients_mirror_notes
AFTER UPDATE OF notes ON public.coach_clients
FOR EACH ROW
EXECUTE FUNCTION public.mirror_coach_client_notes();

INSERT INTO public.coach_client_notes (coach_client_id, notes)
SELECT id, notes FROM public.coach_clients WHERE notes <> '';
