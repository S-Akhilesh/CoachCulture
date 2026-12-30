-- When admins were emailed that this coach is waiting for approval, so they're
-- told once. Only service_role writes it. Safe while the current apps are live.
ALTER TABLE public.coach_access ADD COLUMN admins_emailed_at timestamptz;
