ALTER TABLE public.markets ADD COLUMN service_area extensions.geography(MultiPolygon, 4326);
UPDATE public.markets SET service_area = extensions.ST_Multi(boundary::extensions.geometry)::extensions.geography(MultiPolygon, 4326) WHERE boundary IS NOT NULL;
COMMENT ON COLUMN public.markets.boundary IS 'DEPRECATED: replaced by service_area (MultiPolygon)';

CREATE OR REPLACE FUNCTION public.enforce_market_boundary() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $function$
DECLARE b extensions.geography; loc extensions.geography;
BEGIN
  EXECUTE format('SELECT ($1).%I::extensions.geography', TG_ARGV[0]) INTO loc USING NEW;
  SELECT COALESCE(service_area, boundary) INTO b FROM public.markets WHERE id = NEW.market_id;
  IF loc IS NULL OR b IS NULL OR NOT extensions.ST_Covers(b, loc) THEN
    RAISE EXCEPTION 'point is outside the market boundary' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.test_points_enforce_boundary() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $function$
DECLARE b extensions.geography;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.market_id <> OLD.market_id OR NEW.owner_id <> OLD.owner_id) THEN
    RAISE EXCEPTION 'market_id and owner_id cannot be changed';
  END IF;
  SELECT COALESCE(service_area, boundary) INTO b FROM public.markets WHERE id = NEW.market_id;
  IF b IS NULL OR NOT extensions.ST_Covers(b, NEW.location) THEN
    RAISE EXCEPTION 'point is outside the market boundary' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_generate_market_boundary(_market uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE _n integer; _b extensions.geography;
BEGIN
  SELECT count(*), extensions.ST_Multi(extensions.ST_CollectionExtract(extensions.ST_MakeValid(extensions.ST_Union(boundary::extensions.geometry)), 3))::extensions.geography
    INTO _n, _b FROM market_locations WHERE market_id = _market AND kind = 'community' AND boundary IS NOT NULL;
  IF _n = 0 OR _b IS NULL THEN RAISE EXCEPTION 'no community outlines to combine' USING ERRCODE = 'check_violation'; END IF;
  UPDATE markets SET service_area = _b WHERE id = _market;
  RETURN _n;
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_market_boundary(_market uuid, _geojson jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE _b extensions.geography := public.geo_multipolygon(_geojson);
BEGIN
  IF _b IS NULL OR extensions.ST_IsEmpty(_b::extensions.geometry) THEN RAISE EXCEPTION 'boundary must be a Polygon or MultiPolygon' USING ERRCODE = 'check_violation'; END IF;
  UPDATE markets SET service_area = _b WHERE id = _market;
END $$;

CREATE OR REPLACE FUNCTION public.admin_market_geography(_market uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
  SELECT jsonb_build_object(
    'boundary', (SELECT extensions.ST_AsGeoJSON(extensions.ST_Simplify(COALESCE(service_area, boundary)::extensions.geometry, 0.0002), 6)::jsonb FROM markets WHERE id = _market),
    'primary', (SELECT CASE WHEN primary_location IS NULL THEN NULL ELSE jsonb_build_object('lng', extensions.ST_X(primary_location::extensions.geometry), 'lat', extensions.ST_Y(primary_location::extensions.geometry)) END FROM markets WHERE id = _market),
    'locations', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'name', name, 'slug', slug, 'parent_id', parent_id, 'place_id', place_id, 'source', source,
        'has_boundary', boundary IS NOT NULL,
        'lng', CASE WHEN location IS NULL THEN NULL ELSE extensions.ST_X(location::extensions.geometry) END,
        'lat', CASE WHEN location IS NULL THEN NULL ELSE extensions.ST_Y(location::extensions.geometry) END) ORDER BY kind, sort_order, name)
      FROM market_locations WHERE market_id = _market), '[]'::jsonb))
$$;
REVOKE EXECUTE ON FUNCTION public.admin_generate_market_boundary(uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_set_market_boundary(uuid, jsonb) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_market_geography(uuid) FROM public, anon, authenticated;