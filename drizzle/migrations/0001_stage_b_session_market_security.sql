CREATE TABLE public.market_memberships (
  user_id uuid NOT NULL,
  market_id uuid NOT NULL REFERENCES public.markets(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  PRIMARY KEY (user_id, market_id)
);
GRANT ALL ON public.market_memberships TO service_role;
ALTER TABLE public.market_memberships ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.session_markets (
  session_id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  market_id uuid NOT NULL REFERENCES public.markets(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX session_markets_user_idx ON public.session_markets(user_id);
GRANT SELECT, INSERT, DELETE ON public.session_markets TO service_role;
ALTER TABLE public.session_markets ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.current_market_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT sm.market_id FROM public.session_markets sm
  WHERE sm.session_id = nullif(auth.jwt()->>'session_id','')::uuid
    AND sm.user_id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.has_active_membership(_user uuid, _market uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.market_memberships
    WHERE user_id = _user AND market_id = _market AND revoked_at IS NULL)
$$;

REVOKE EXECUTE ON FUNCTION public.current_market_id() FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.has_active_membership(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.current_market_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_active_membership(uuid, uuid) TO authenticated, service_role;

CREATE TABLE public.test_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id uuid NOT NULL DEFAULT public.current_market_id() REFERENCES public.markets(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX test_records_market_owner_idx ON public.test_records(market_id, owner_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.test_records TO authenticated;
GRANT ALL ON public.test_records TO service_role;
ALTER TABLE public.test_records ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.test_records_lock_market()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.market_id IS DISTINCT FROM OLD.market_id OR NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'market_id and owner_id cannot be changed';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER test_records_lock_market BEFORE UPDATE ON public.test_records
FOR EACH ROW EXECUTE FUNCTION public.test_records_lock_market();

CREATE POLICY "own rows in bound market with active membership" ON public.test_records
FOR ALL TO authenticated
USING (market_id = public.current_market_id() AND owner_id = auth.uid()
       AND public.has_active_membership(auth.uid(), market_id))
WITH CHECK (market_id = public.current_market_id() AND owner_id = auth.uid()
       AND public.has_active_membership(auth.uid(), market_id));