ALTER TABLE public.session_markets ADD COLUMN IF NOT EXISTS client_instance_id uuid;
COMMENT ON COLUMN public.session_markets.client_instance_id IS 'Informational browser identifier for switcher badges only; never used for authorization.';
CREATE INDEX IF NOT EXISTS session_markets_user_client_idx ON public.session_markets (user_id, client_instance_id);