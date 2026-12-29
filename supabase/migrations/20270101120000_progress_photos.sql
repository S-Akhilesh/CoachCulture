-- Progress photos: a client's dated front, side and back pictures.
--
-- Safe to apply while the previous apps are live. Apply it before deploying the
-- client and coach apps, which read this table.
--
-- The same people can see a photo as can see the client's weight entries.

CREATE TABLE public.progress_photos (
  -- The picture is <client_id>/<id>.jpg in the progress-photos bucket.
  id uuid PRIMARY KEY,
  client_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  -- The day the client picked, in their own time zone.
  taken_on date NOT NULL,
  angle text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT progress_photos_angle CHECK (angle IN ('front', 'side', 'back')),
  CONSTRAINT progress_photos_one_per_angle UNIQUE (client_id, taken_on, angle)
);

ALTER TABLE public.progress_photos ENABLE ROW LEVEL SECURITY;

-- Only the client app's server adds and removes them, so a row and its picture
-- stay together.
REVOKE ALL ON TABLE public.progress_photos FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.progress_photos TO authenticated;
GRANT ALL ON TABLE public.progress_photos TO service_role;

CREATE POLICY progress_photos_select ON public.progress_photos FOR SELECT TO authenticated
USING (
  client_id = auth.uid()
  OR public.coach_can_view_client_history(client_id)
);

-- Private, and with no storage policies: the pictures have no address of their
-- own. The apps hand one over after checking the row above.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('progress-photos', 'progress-photos', false, 1048576, ARRAY['image/jpeg']);
