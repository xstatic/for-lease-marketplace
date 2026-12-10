CREATE TABLE public.session_refresh_flights (
  rt_hash text PRIMARY KEY,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','done','failed')),
  user_id uuid,
  session_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX session_refresh_flights_created_idx ON public.session_refresh_flights (created_at);
ALTER TABLE public.session_refresh_flights ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.session_refresh_flights FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.session_refresh_flights TO service_role;