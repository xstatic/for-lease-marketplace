CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;

ALTER TABLE public.market_domains ADD COLUMN redirect_to_host text;
UPDATE public.market_domains SET redirect_to_host = 'daytonabeachforlease.com' WHERE hostname = 'www.daytonabeachforlease.com';
UPDATE public.market_domains SET redirect_to_host = 'miamibeachforlease.com' WHERE hostname = 'www.miamibeachforlease.com';

ALTER TABLE public.markets ADD COLUMN seo_title text, ADD COLUMN seo_description text,
  ADD COLUMN boundary extensions.geography(Polygon, 4326);
UPDATE public.markets SET seo_title = 'Daytona Beach For Lease', seo_description = 'Homes and commercial space for lease in Daytona Beach.',
  boundary = extensions.ST_GeogFromText('SRID=4326;POLYGON((-81.10 29.10,-80.98 29.10,-80.98 29.30,-81.10 29.30,-81.10 29.10))')
  WHERE id = '00000000-0000-0000-0000-0000000000d1';
UPDATE public.markets SET seo_title = 'Miami Beach For Lease', seo_description = 'Homes and commercial space for lease in Miami Beach.',
  boundary = extensions.ST_GeogFromText('SRID=4326;POLYGON((-80.15 25.76,-80.11 25.76,-80.11 25.88,-80.15 25.88,-80.15 25.76))')
  WHERE id = '00000000-0000-0000-0000-0000000000a1';

CREATE TABLE public.test_points (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id uuid NOT NULL DEFAULT public.current_market_id() REFERENCES public.markets(id),
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  label text NOT NULL,
  location extensions.geography(Point, 4326) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.test_points TO authenticated;
GRANT ALL ON public.test_points TO service_role;
ALTER TABLE public.test_points ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own points in bound market with active membership" ON public.test_points
  FOR ALL TO authenticated
  USING (market_id = public.current_market_id() AND owner_id = auth.uid() AND public.has_active_membership(auth.uid(), market_id))
  WITH CHECK (market_id = public.current_market_id() AND owner_id = auth.uid() AND public.has_active_membership(auth.uid(), market_id));

CREATE OR REPLACE FUNCTION public.test_points_enforce_boundary()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE b extensions.geography;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.market_id <> OLD.market_id OR NEW.owner_id <> OLD.owner_id) THEN
    RAISE EXCEPTION 'market_id and owner_id cannot be changed';
  END IF;
  SELECT boundary INTO b FROM public.markets WHERE id = NEW.market_id;
  IF b IS NULL OR NOT extensions.ST_Covers(b, NEW.location) THEN
    RAISE EXCEPTION 'point is outside the market boundary' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.test_points_enforce_boundary() FROM public, anon, authenticated;
CREATE TRIGGER test_points_enforce_boundary BEFORE INSERT OR UPDATE ON public.test_points
  FOR EACH ROW EXECUTE FUNCTION public.test_points_enforce_boundary();

CREATE OR REPLACE FUNCTION public.test_points_within(_lng double precision, _lat double precision, _meters double precision)
RETURNS TABLE (id uuid, market_id uuid, label text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public, extensions AS $$
  SELECT p.id, p.market_id, p.label FROM public.test_points p
  WHERE extensions.ST_DWithin(p.location, extensions.ST_SetSRID(extensions.ST_MakePoint(_lng, _lat), 4326)::extensions.geography, _meters)
$$;
REVOKE EXECUTE ON FUNCTION public.test_points_within(double precision, double precision, double precision) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.test_points_within(double precision, double precision, double precision) TO authenticated;