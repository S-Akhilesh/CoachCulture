-- Messages: a private chat between a client and their coach.
--
-- Safe to apply while the previous apps are live. Apply it before deploying the
-- client and coach apps, which read this table.
--
-- A chat belongs to one coach and one client. After a move the old coach can't
-- open it, and the new coach never sees it: it was written to someone else.

CREATE TABLE public.messages (
  -- Made by the sender's browser, so sending again after a lost reply is harmless.
  id uuid PRIMARY KEY,
  -- The order they arrived in.
  seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  coach_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  from_coach boolean NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- When the other person first had it on screen.
  read_at timestamptz,
  CONSTRAINT messages_body CHECK (char_length(body) <= 2000 AND body ~ '\S')
);

CREATE INDEX messages_chat_idx ON public.messages (coach_id, client_id, seq DESC);
CREATE INDEX messages_unread_idx ON public.messages (coach_id, client_id) WHERE read_at IS NULL;
-- For the limits in send_message().
CREATE INDEX messages_coach_recent_idx ON public.messages (coach_id, created_at);
CREATE INDEX messages_client_recent_idx ON public.messages (client_id, created_at);

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- Written only through the functions below.
REVOKE ALL ON TABLE public.messages FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.messages TO authenticated;
GRANT ALL ON TABLE public.messages TO service_role;

CREATE POLICY messages_select ON public.messages FOR SELECT TO authenticated
USING (
  client_id = auth.uid()
  OR (coach_id = auth.uid() AND public.coach_can_view_client_history(client_id))
);

-- Sends as whoever is signed in: a client to their coach, or a coach to one of
-- their active clients.
CREATE FUNCTION public.send_message(p_id uuid, p_client_id uuid, p_body text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me uuid := auth.uid();
  v_coach uuid;
  v_from_coach boolean;
  v_recent bigint;
BEGIN
  SELECT cc.coach_id, cc.coach_id = v_me INTO v_coach, v_from_coach
  FROM public.coach_clients cc
  WHERE cc.client_id = p_client_id
    AND cc.status = 'active'
    AND (cc.client_id = v_me OR (cc.coach_id = v_me AND public.is_coach()));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no active chat with this person' USING ERRCODE = '42501';
  END IF;

  IF v_from_coach THEN
    SELECT count(*) INTO v_recent FROM public.messages
    WHERE coach_id = v_me AND from_coach AND created_at > now() - interval '1 minute';
  ELSE
    SELECT count(*) INTO v_recent FROM public.messages
    WHERE client_id = v_me AND NOT from_coach AND created_at > now() - interval '1 minute';
  END IF;
  IF v_recent >= 30 THEN
    RAISE EXCEPTION 'too many messages' USING ERRCODE = '54000';
  END IF;

  INSERT INTO public.messages (id, coach_id, client_id, from_coach, body)
  VALUES (p_id, v_coach, p_client_id, v_from_coach, btrim(p_body, E' \t\r\n'))
  ON CONFLICT (id) DO NOTHING;
END;
$$;

-- Marks what the other person wrote as read, up to the last one on screen.
CREATE FUNCTION public.mark_messages_read(p_client_id uuid, p_up_to bigint)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.messages
  SET read_at = now()
  WHERE client_id = p_client_id
    AND seq <= p_up_to
    AND read_at IS NULL
    AND (
      (from_coach AND client_id = auth.uid())
      OR (NOT from_coach AND coach_id = auth.uid()
        AND public.coach_can_view_client_history(p_client_id))
    );
$$;

-- Both run as the caller, so the rule on messages applies.
CREATE FUNCTION public.unread_message_count()
RETURNS bigint
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT count(*) FROM public.messages
  WHERE read_at IS NULL
    AND (
      (NOT from_coach AND coach_id = auth.uid())
      OR (from_coach AND client_id = auth.uid() AND public.is_my_active_coach(coach_id))
    );
$$;

-- A coach's clients with the last thing said, for the list of chats. Inactive
-- clients are there only if there is something to read.
CREATE FUNCTION public.list_conversations()
RETURNS TABLE (
  client_id uuid,
  full_name text,
  email text,
  active boolean,
  last_body text,
  last_from_coach boolean,
  last_at timestamptz,
  unread bigint
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT cc.client_id, p.full_name, p.email, cc.status = 'active',
    left(last.body, 200), last.from_coach, last.created_at,
    (SELECT count(*) FROM public.messages m
      WHERE m.coach_id = cc.coach_id AND m.client_id = cc.client_id
        AND m.read_at IS NULL AND NOT m.from_coach)
  FROM public.coach_clients cc
  JOIN public.profiles p ON p.id = cc.client_id
  LEFT JOIN LATERAL (
    SELECT m.body, m.from_coach, m.created_at, m.seq
    FROM public.messages m
    WHERE m.coach_id = cc.coach_id AND m.client_id = cc.client_id
    ORDER BY m.seq DESC
    LIMIT 1
  ) last ON true
  WHERE cc.coach_id = auth.uid()
    AND (cc.status = 'active' OR last.seq IS NOT NULL)
  ORDER BY last.seq DESC NULLS LAST, p.full_name;
$$;

REVOKE ALL ON FUNCTION public.send_message(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mark_messages_read(uuid, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.unread_message_count() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.list_conversations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_message(uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_messages_read(uuid, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unread_message_count() TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_conversations() TO authenticated;
