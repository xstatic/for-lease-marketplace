CREATE TABLE public.market_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id uuid NOT NULL REFERENCES public.markets(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'community' CHECK (kind IN ('community','neighborhood')),
  name text NOT NULL,
  slug text NOT NULL,
  parent_id uuid REFERENCES public.market_locations(id) ON DELETE SET NULL,
  place_id text,
  location extensions.geography,
  boundary extensions.geography,
  source text NOT NULL DEFAULT 'manual',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX market_locations_market_kind_slug ON public.market_locations (market_id, kind, slug);
CREATE INDEX market_locations_parent_idx ON public.market_locations (parent_id);
GRANT ALL ON public.market_locations TO service_role;
ALTER TABLE public.market_locations ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.market_local_areas IS 'DEPRECATED: replaced by market_locations';

ALTER TABLE public.markets ADD COLUMN primary_location_name text;
ALTER TABLE public.markets ADD COLUMN primary_location extensions.geography;
ALTER TABLE public.markets ADD COLUMN primary_location_place_id text;
ALTER TABLE public.markets ADD COLUMN discovery_radius_miles integer NOT NULL DEFAULT 25;
ALTER TABLE public.markets ADD CONSTRAINT markets_discovery_radius_check CHECK (discovery_radius_miles BETWEEN 1 AND 100);

CREATE OR REPLACE FUNCTION public.geo_multipolygon(_g jsonb) RETURNS extensions.geography
LANGUAGE sql IMMUTABLE SET search_path = public, extensions AS $$
  SELECT CASE WHEN _g IS NULL OR _g->>'type' NOT IN ('Polygon','MultiPolygon') THEN NULL ELSE
    extensions.ST_Multi(extensions.ST_CollectionExtract(extensions.ST_MakeValid(
      extensions.ST_SetSRID(extensions.ST_GeomFromGeoJSON(_g::text), 4326)), 3))::extensions.geography END
$$;

CREATE OR REPLACE FUNCTION public.admin_upsert_market_location(_market uuid, _kind text, _name text, _slug text,
  _parent uuid, _place_id text, _lng double precision, _lat double precision, _boundary jsonb, _source text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE _id uuid;
BEGIN
  IF _parent IS NOT NULL AND NOT EXISTS (SELECT 1 FROM market_locations WHERE id = _parent AND market_id = _market AND kind = 'community') THEN
    RAISE EXCEPTION 'parent must be a community in this marketplace' USING ERRCODE = 'check_violation';
  END IF;
  INSERT INTO market_locations (market_id, kind, name, slug, parent_id, place_id, location, boundary, source)
  VALUES (_market, _kind, _name, _slug, _parent, _place_id,
    CASE WHEN _lng IS NULL OR _lat IS NULL THEN NULL ELSE extensions.ST_SetSRID(extensions.ST_MakePoint(_lng, _lat), 4326)::extensions.geography END,
    public.geo_multipolygon(_boundary), _source)
  ON CONFLICT (market_id, kind, slug) DO UPDATE SET
    name = EXCLUDED.name,
    parent_id = COALESCE(EXCLUDED.parent_id, market_locations.parent_id),
    place_id = COALESCE(EXCLUDED.place_id, market_locations.place_id),
    location = COALESCE(EXCLUDED.location, market_locations.location),
    boundary = COALESCE(EXCLUDED.boundary, market_locations.boundary),
    source = EXCLUDED.source
  RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.admin_generate_market_boundary(_market uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE _n integer; _b extensions.geography;
BEGIN
  SELECT count(*), extensions.ST_Multi(extensions.ST_CollectionExtract(extensions.ST_MakeValid(extensions.ST_Union(boundary::extensions.geometry)), 3))::extensions.geography
    INTO _n, _b FROM market_locations WHERE market_id = _market AND kind = 'community' AND boundary IS NOT NULL;
  IF _n = 0 OR _b IS NULL THEN RAISE EXCEPTION 'no community outlines to combine' USING ERRCODE = 'check_violation'; END IF;
  UPDATE markets SET boundary = _b WHERE id = _market;
  RETURN _n;
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_market_boundary(_market uuid, _geojson jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE _b extensions.geography := public.geo_multipolygon(_geojson);
BEGIN
  IF _b IS NULL OR extensions.ST_IsEmpty(_b::extensions.geometry) THEN RAISE EXCEPTION 'boundary must be a Polygon or MultiPolygon' USING ERRCODE = 'check_violation'; END IF;
  UPDATE markets SET boundary = _b WHERE id = _market;
END $$;

CREATE OR REPLACE FUNCTION public.admin_market_geography(_market uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
  SELECT jsonb_build_object(
    'boundary', (SELECT extensions.ST_AsGeoJSON(extensions.ST_Simplify(boundary::extensions.geometry, 0.0002), 6)::jsonb FROM markets WHERE id = _market),
    'primary', (SELECT CASE WHEN primary_location IS NULL THEN NULL ELSE jsonb_build_object('lng', extensions.ST_X(primary_location::extensions.geometry), 'lat', extensions.ST_Y(primary_location::extensions.geometry)) END FROM markets WHERE id = _market),
    'locations', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'name', name, 'slug', slug, 'parent_id', parent_id, 'place_id', place_id, 'source', source,
        'has_boundary', boundary IS NOT NULL,
        'lng', CASE WHEN location IS NULL THEN NULL ELSE extensions.ST_X(location::extensions.geometry) END,
        'lat', CASE WHEN location IS NULL THEN NULL ELSE extensions.ST_Y(location::extensions.geometry) END) ORDER BY kind, sort_order, name)
      FROM market_locations WHERE market_id = _market), '[]'::jsonb))
$$;

CREATE OR REPLACE FUNCTION public.admin_set_primary_location(_market uuid, _name text, _place_id text, _lng double precision, _lat double precision, _radius integer)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public, extensions AS $$
  UPDATE markets SET primary_location_name = _name, primary_location_place_id = _place_id,
    primary_location = CASE WHEN _lng IS NULL OR _lat IS NULL THEN NULL ELSE extensions.ST_SetSRID(extensions.ST_MakePoint(_lng, _lat), 4326)::extensions.geography END,
    discovery_radius_miles = _radius WHERE id = _market
$$;

REVOKE EXECUTE ON FUNCTION public.geo_multipolygon(jsonb) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_upsert_market_location(uuid, text, text, text, uuid, text, double precision, double precision, jsonb, text) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_generate_market_boundary(uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_set_market_boundary(uuid, jsonb) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_market_geography(uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_set_primary_location(uuid, text, text, double precision, double precision, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.geo_multipolygon(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_upsert_market_location(uuid, text, text, text, uuid, text, double precision, double precision, jsonb, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_generate_market_boundary(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_market_boundary(uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_market_geography(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_primary_location(uuid, text, text, double precision, double precision, integer) TO service_role;