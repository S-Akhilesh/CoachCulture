-- Weekly check-ins: how a client's week went, for their coach.
--
-- Safe to apply while the previous apps are live. Apply it before deploying the
-- client and coach apps, which use this.

-- The Sunday a check-in is for. Each one is open from Friday to the Thursday
-- after, in India, so there is always exactly one to fill in.
CREATE FUNCTION public.check_in_week(p_at timestamptz DEFAULT now())
RETURNS date
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT day - (extract(isodow FROM day)::int + 2) % 7 + 2
  FROM (SELECT (p_at AT TIME ZONE 'Asia/Kolkata')::date AS day) today;
$$;

CREATE TABLE public.check_ins (
  client_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  -- From check_in_week().
  week date NOT NULL,
  -- 1 is very poor and 5 is great.
  training smallint NOT NULL CHECK (training BETWEEN 1 AND 5),
  food smallint NOT NULL CHECK (food BETWEEN 1 AND 5),
  sleep smallint NOT NULL CHECK (sleep BETWEEN 1 AND 5),
  energy smallint NOT NULL CHECK (energy BETWEEN 1 AND 5),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
  -- The weight given with it lives with the client's other weights.
  progress_entry_id uuid REFERENCES public.progress_entries (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- When a coach first had it on screen, as it is now.
  seen_at timestamptz,
  PRIMARY KEY (client_id, week)
);

CREATE INDEX check_ins_progress_entry_idx ON public.check_ins (progress_entry_id);

ALTER TABLE public.check_ins ENABLE ROW LEVEL SECURITY;

-- Written only through the functions below.
REVOKE ALL ON TABLE public.check_ins FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.check_ins TO authenticated;
GRANT ALL ON TABLE public.check_ins TO service_role;

-- Like the rest of a client's progress, it follows them to a new coach.
CREATE POLICY check_ins_select ON public.check_ins FOR SELECT TO authenticated
USING (client_id = auth.uid() OR public.coach_can_view_client_history(client_id));

-- Which clients were reminded, so nobody is twice.
CREATE TABLE public.check_in_reminders (
  client_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  week date NOT NULL,
  PRIMARY KEY (client_id, week)
);
ALTER TABLE public.check_in_reminders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.check_in_reminders FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.check_in_reminders TO service_role;

-- Whether someone who joined then had enough of that week to say how it went:
-- they joined by its Thursday.
CREATE FUNCTION public.check_in_expected(p_joined timestamptz, p_week date)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT (p_joined AT TIME ZONE 'Asia/Kolkata')::date <= p_week - 3;
$$;

-- This week's check-in for whoever is signed in. Saving again changes it.
CREATE FUNCTION public.save_check_in(
  p_week date,
  p_training int,
  p_food int,
  p_sleep int,
  p_energy int,
  p_notes text,
  p_weight numeric
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me uuid := auth.uid();
  v_entry uuid;
BEGIN
  IF NOT public.is_client() OR NOT EXISTS (
    SELECT 1 FROM public.coach_clients WHERE client_id = v_me AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'no active coach' USING ERRCODE = '42501';
  END IF;
  IF p_week IS DISTINCT FROM public.check_in_week() THEN
    RAISE EXCEPTION 'that week is closed' USING ERRCODE = '22023';
  END IF;
  IF p_weight <= 0 OR p_weight > 500 THEN
    RAISE EXCEPTION 'weight out of range' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.check_ins (client_id, week, training, food, sleep, energy, notes)
  VALUES (v_me, p_week, p_training, p_food, p_sleep, p_energy, btrim(p_notes, E' \t\r\n'))
  ON CONFLICT (client_id, week) DO UPDATE SET
    training = excluded.training, food = excluded.food, sleep = excluded.sleep,
    energy = excluded.energy, notes = excluded.notes, seen_at = NULL
  RETURNING progress_entry_id INTO v_entry;

  IF p_weight IS NULL THEN
    DELETE FROM public.progress_entries WHERE id = v_entry AND client_id = v_me;
  ELSIF v_entry IS NOT NULL THEN
    UPDATE public.progress_entries SET body_weight = p_weight
    WHERE id = v_entry AND client_id = v_me;
  ELSE
    -- Noon UTC on the client's day, like entries from the Progress page.
    INSERT INTO public.progress_entries (client_id, recorded_at, body_weight)
    VALUES (v_me, ((now() AT TIME ZONE 'Asia/Kolkata')::date + time '12:00') AT TIME ZONE 'UTC', p_weight)
    RETURNING id INTO v_entry;
    UPDATE public.check_ins SET progress_entry_id = v_entry
    WHERE client_id = v_me AND week = p_week;
  END IF;
END;
$$;

-- This week for each of the coach's active clients, answered or not. Runs as
-- the caller, so the rules on each table apply.
CREATE FUNCTION public.list_check_ins()
RETURNS TABLE (
  client_id uuid,
  full_name text,
  email text,
  week date,
  training smallint,
  food smallint,
  sleep smallint,
  energy smallint,
  notes text,
  weight numeric,
  created_at timestamptz,
  seen_at timestamptz
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT cc.client_id, p.full_name, p.email, w.week, c.training, c.food, c.sleep, c.energy,
    c.notes, e.body_weight, c.created_at, c.seen_at
  FROM (SELECT public.check_in_week() AS week) w
  JOIN public.coach_clients cc ON cc.coach_id = auth.uid() AND cc.status = 'active'
  JOIN public.profiles p ON p.id = cc.client_id
  LEFT JOIN public.check_ins c ON c.client_id = cc.client_id AND c.week = w.week
  LEFT JOIN public.progress_entries e ON e.id = c.progress_entry_id
  WHERE c.client_id IS NOT NULL OR public.check_in_expected(cc.created_at, w.week)
  ORDER BY c.created_at DESC NULLS LAST, p.full_name;
$$;

-- This week for the client signed in: whether to ask them.
CREATE FUNCTION public.my_check_in_week()
RETURNS TABLE (week date, expected boolean)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT w.week, EXISTS (
    SELECT 1 FROM public.coach_clients cc
    WHERE cc.client_id = auth.uid() AND cc.status = 'active'
      AND public.check_in_expected(cc.created_at, w.week)
  )
  FROM (SELECT public.check_in_week() AS week) w;
$$;

CREATE FUNCTION public.mark_check_ins_seen(p_client_ids uuid[])
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.check_ins SET seen_at = now()
  WHERE client_id = ANY (p_client_ids)
    AND week = public.check_in_week()
    AND seen_at IS NULL
    AND public.coach_can_view_client_history(client_id);
$$;

-- The devices of clients to remind, from Sunday 9:00 to Monday 21:00 in India.
-- Each client is answered for once a week, however often this is called. For
-- the server only.
CREATE FUNCTION public.claim_check_in_reminders(p_now timestamptz DEFAULT now())
RETURNS TABLE (client_id uuid, endpoint text, p256dh text, auth text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  WITH this AS (SELECT public.check_in_week(p_now) AS week),
  claimed AS (
    INSERT INTO public.check_in_reminders (client_id, week)
    SELECT cc.client_id, this.week
    FROM public.coach_clients cc
    CROSS JOIN this
    JOIN public.coach_access a ON a.coach_id = cc.coach_id AND a.status = 'approved'
    WHERE cc.status = 'active'
      AND p_now AT TIME ZONE 'Asia/Kolkata' BETWEEN this.week + time '09:00' AND this.week + 1 + time '21:00'
      AND public.check_in_expected(cc.created_at, this.week)
      AND EXISTS (SELECT 1 FROM public.push_devices d WHERE d.user_id = cc.client_id)
      AND NOT EXISTS (
        SELECT 1 FROM public.check_ins c WHERE c.client_id = cc.client_id AND c.week = this.week
      )
    ON CONFLICT DO NOTHING
    RETURNING check_in_reminders.client_id
  )
  SELECT d.user_id, d.endpoint, d.p256dh, d.auth
  FROM claimed JOIN public.push_devices d ON d.user_id = claimed.client_id;
$$;

REVOKE ALL ON FUNCTION public.check_in_week(timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_in_expected(timestamptz, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.save_check_in(date, int, int, int, int, text, numeric) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.list_check_ins() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.my_check_in_week() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mark_check_ins_seen(uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_check_in_reminders(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_in_week(timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.check_in_expected(timestamptz, date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_check_in(date, int, int, int, int, text, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_check_ins() TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_check_in_week() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_check_ins_seen(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_check_in_reminders(timestamptz) TO service_role;
