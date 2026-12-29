-- Exercise videos: the YouTube demo a coach picked for an exercise.
--
-- Safe to apply while the previous apps are live. Apply it before deploying the
-- client and coach apps, which read this table.
--
-- Separate from exercises because the shared library belongs to nobody: each
-- coach can have their own video for a shared exercise. It isn't part of a plan
-- version, so a new video shows in plans that are already assigned.

CREATE TABLE public.exercise_videos (
  coach_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  exercise_id uuid NOT NULL REFERENCES public.exercises (id) ON DELETE CASCADE,
  -- Only the video's id is kept, so a stored value can't point at another site.
  youtube_id text NOT NULL,
  start_seconds integer NOT NULL DEFAULT 0,
  PRIMARY KEY (coach_id, exercise_id),
  CONSTRAINT exercise_videos_youtube_id CHECK (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  CONSTRAINT exercise_videos_start CHECK (start_seconds BETWEEN 0 AND 86400)
);

CREATE INDEX exercise_videos_exercise_idx ON public.exercise_videos (exercise_id);

ALTER TABLE public.exercise_videos ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.exercise_videos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.exercise_videos TO authenticated;
GRANT ALL ON TABLE public.exercise_videos TO service_role;

CREATE POLICY exercise_videos_select ON public.exercise_videos FOR SELECT TO authenticated
USING (coach_id = auth.uid() OR public.is_my_active_coach(coach_id));

-- For exercises the coach can use: shared ones and their own.
CREATE POLICY exercise_videos_insert ON public.exercise_videos FOR INSERT TO authenticated
WITH CHECK (
  public.is_coach() AND coach_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.exercises e
    WHERE e.id = exercise_id AND (e.owner_coach_id IS NULL OR e.owner_coach_id = auth.uid())
  )
);

CREATE POLICY exercise_videos_update ON public.exercise_videos FOR UPDATE TO authenticated
USING (public.is_coach() AND coach_id = auth.uid())
WITH CHECK (
  public.is_coach() AND coach_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.exercises e
    WHERE e.id = exercise_id AND (e.owner_coach_id IS NULL OR e.owner_coach_id = auth.uid())
  )
);

CREATE POLICY exercise_videos_delete ON public.exercise_videos FOR DELETE TO authenticated
USING (public.is_coach() AND coach_id = auth.uid());
