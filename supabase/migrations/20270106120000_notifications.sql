-- Notifications for new messages, on phones and computers that turned them on.
--
-- Safe to apply while the previous apps are live. Apply it before deploying the
-- client and coach apps, which use these functions.

CREATE TABLE public.push_devices (
  -- Where the browser's maker takes notifications for this one device. Only the
  -- real services: our server sends to this address, and the browser chose it.
  endpoint text PRIMARY KEY CHECK (
    char_length(endpoint) <= 1000
    AND endpoint ~ '^https://(fcm\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)/[!-~]+$'
  ),
  -- What the notification is locked with, so only this device can read it.
  p256dh text NOT NULL CHECK (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text NOT NULL CHECK (auth ~ '^[A-Za-z0-9_-]{22}$'),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  -- Signing out, by any route, ends the session and with it the notifications.
  session_id uuid NOT NULL REFERENCES auth.sessions (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX push_devices_user_idx ON public.push_devices (user_id, created_at);
CREATE INDEX push_devices_session_idx ON public.push_devices (session_id);

-- Nobody reads it from an app. No policies, on purpose.
ALTER TABLE public.push_devices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.push_devices FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.push_devices TO service_role;

-- Set once the other person's devices were told, so sending the same message
-- again can't notify them again.
ALTER TABLE public.messages ADD COLUMN alerted_at timestamptz;

-- Turns notifications on for the device asking. A device belongs to whoever
-- signed in on it last. Ten each: the oldest goes when there are more.
CREATE FUNCTION public.save_push_device(p_endpoint text, p_p256dh text, p_auth text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me uuid := auth.uid();
  v_session uuid;
BEGIN
  SELECT s.id INTO v_session FROM auth.sessions s
  WHERE s.id = (auth.jwt() ->> 'session_id')::uuid AND s.user_id = v_me;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.push_devices (endpoint, p256dh, auth, user_id, session_id)
  VALUES (p_endpoint, p_p256dh, p_auth, v_me, v_session)
  ON CONFLICT (endpoint) DO UPDATE SET
    p256dh = excluded.p256dh, auth = excluded.auth, user_id = excluded.user_id,
    session_id = excluded.session_id, created_at = clock_timestamp();

  DELETE FROM public.push_devices
  WHERE user_id = v_me AND endpoint NOT IN (
    SELECT d.endpoint FROM public.push_devices d
    WHERE d.user_id = v_me ORDER BY d.created_at DESC, d.endpoint = p_endpoint DESC LIMIT 10
  );
END;
$$;

CREATE FUNCTION public.remove_push_device(p_endpoint text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.push_devices WHERE endpoint = p_endpoint AND user_id = auth.uid();
$$;

-- The devices to tell about a message its sender just sent. Answers once per
-- message, and not at all if it has been read. For the server only.
CREATE FUNCTION public.claim_message_alert(p_id uuid, p_sender_id uuid)
RETURNS TABLE (
  sender_name text,
  from_coach boolean,
  client_id uuid,
  endpoint text,
  p256dh text,
  auth text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  WITH claimed AS (
    UPDATE public.messages m
    SET alerted_at = now()
    WHERE m.id = p_id
      AND CASE WHEN m.from_coach THEN m.coach_id ELSE m.client_id END = p_sender_id
      AND m.alerted_at IS NULL
      AND m.read_at IS NULL
      AND m.created_at > now() - interval '5 minutes'
    RETURNING m.coach_id, m.client_id, m.from_coach
  )
  SELECT p.full_name, c.from_coach, c.client_id, d.endpoint, d.p256dh, d.auth
  FROM claimed c
  JOIN public.profiles p ON p.id = p_sender_id
  JOIN public.push_devices d
    ON d.user_id = CASE WHEN c.from_coach THEN c.client_id ELSE c.coach_id END
  -- A suspended coach can't open the app, so isn't told what is in it.
  WHERE c.from_coach OR EXISTS (
    SELECT 1 FROM public.coach_access a WHERE a.coach_id = c.coach_id AND a.status = 'approved'
  );
$$;

REVOKE ALL ON FUNCTION public.save_push_device(text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.remove_push_device(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_message_alert(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_push_device(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_push_device(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_message_alert(uuid, uuid) TO service_role;
