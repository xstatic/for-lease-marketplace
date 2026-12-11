ALTER TABLE public.markets ADD COLUMN IF NOT EXISTS primary_location_kind text,
  ADD COLUMN IF NOT EXISTS primary_location_boundary extensions.geography(MultiPolygon,4326);
ALTER TABLE public.market_locations ADD COLUMN IF NOT EXISTS is_primary boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS include_in_boundary boolean NOT NULL DEFAULT true;

DROP INDEX IF EXISTS public.market_locations_market_kind_slug;
CREATE UNIQUE INDEX market_locations_market_kind_parent_slug ON public.market_locations
  (market_id, kind, (COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid)), slug);
CREATE UNIQUE INDEX market_locations_one_primary ON public.market_locations (market_id) WHERE is_primary;

CREATE OR REPLACE FUNCTION public.admin_upsert_market_location(_market uuid, _kind text, _name text, _slug text, _parent uuid, _place_id text, _lng double precision, _lat double precision, _boundary jsonb, _source text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
DECLARE _id uuid;
BEGIN
  IF _parent IS NOT NULL AND NOT EXISTS (SELECT 1 FROM market_locations WHERE id = _parent AND market_id = _market AND kind = 'community') THEN
    RAISE EXCEPTION 'parent must be a community in this marketplace' USING ERRCODE = 'check_violation';
  END IF;
  INSERT INTO market_locations (market_id, kind, name, slug, parent_id, place_id, location, boundary, source)
  VALUES (_market, _kind, _name, _slug, _parent, _place_id,
    CASE WHEN _lng IS NULL OR _lat IS NULL THEN NULL ELSE extensions.ST_SetSRID(extensions.ST_MakePoint(_lng, _lat), 4326)::extensions.geography END,
    public.geo_multipolygon(_boundary), _source)
  ON CONFLICT (market_id, kind, (COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid)), slug) DO UPDATE SET
    name = EXCLUDED.name,
    place_id = COALESCE(EXCLUDED.place_id, market_locations.place_id),
    location = COALESCE(EXCLUDED.location, market_locations.location),
    boundary = COALESCE(EXCLUDED.boundary, market_locations.boundary),
    source = CASE WHEN market_locations.source = 'geoapify' THEN market_locations.source ELSE EXCLUDED.source END
  RETURNING id INTO _id;
  RETURN _id;
END $function$;

-- Sets the Primary Location; a city Primary Location becomes (or reuses) the marketplace's primary community row.
CREATE OR REPLACE FUNCTION public.admin_set_primary_place(_market uuid, _name text, _place_id text, _kind text, _lng double precision, _lat double precision, _radius integer, _boundary jsonb, _slug text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
DECLARE _pt extensions.geography; _shape extensions.geography; _id uuid;
BEGIN
  _pt := CASE WHEN _lng IS NULL OR _lat IS NULL THEN NULL ELSE extensions.ST_SetSRID(extensions.ST_MakePoint(_lng, _lat), 4326)::extensions.geography END;
  _shape := public.geo_multipolygon(_boundary);
  UPDATE markets SET primary_location_name = _name, primary_location_place_id = _place_id, primary_location_kind = _kind,
    primary_location = _pt, primary_location_boundary = _shape, discovery_radius_miles = _radius WHERE id = _market;
  UPDATE market_locations SET is_primary = false WHERE market_id = _market AND is_primary;
  IF _kind = 'city' AND _name IS NOT NULL THEN
    SELECT id INTO _id FROM market_locations WHERE market_id = _market AND kind = 'community' AND parent_id IS NULL
      AND (place_id = _place_id OR slug = _slug) ORDER BY (place_id = _place_id) DESC NULLS LAST LIMIT 1;
    IF _id IS NULL THEN
      INSERT INTO market_locations (market_id, kind, name, slug, place_id, location, boundary, source, is_primary, sort_order)
      VALUES (_market, 'community', _name, _slug, _place_id, _pt, _shape, 'geoapify', true, -1);
    ELSE
      UPDATE market_locations SET is_primary = true, place_id = _place_id, location = COALESCE(_pt, location),
        boundary = COALESCE(_shape, boundary), sort_order = -1 WHERE id = _id;
    END IF;
  END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_generate_market_boundary(_market uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
DECLARE _n integer; _b extensions.geography;
BEGIN
  WITH parts AS (
    SELECT primary_location_boundary::extensions.geometry g FROM markets WHERE id = _market AND primary_location_boundary IS NOT NULL
    UNION ALL
    SELECT boundary::extensions.geometry FROM market_locations
      WHERE market_id = _market AND kind = 'community' AND boundary IS NOT NULL AND (include_in_boundary OR is_primary)
  )
  SELECT count(*), extensions.ST_Multi(extensions.ST_CollectionExtract(extensions.ST_MakeValid(extensions.ST_Union(g)), 3))::extensions.geography
    INTO _n, _b FROM parts;
  IF _n = 0 OR _b IS NULL THEN RAISE EXCEPTION 'no outlines to combine' USING ERRCODE = 'check_violation'; END IF;
  UPDATE markets SET service_area = _b WHERE id = _market;
  RETURN _n;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_market_geography(_market uuid)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
  SELECT jsonb_build_object(
    'boundary', (SELECT extensions.ST_AsGeoJSON(extensions.ST_Simplify(COALESCE(service_area, boundary)::extensions.geometry, 0.0002), 6)::jsonb FROM markets WHERE id = _market),
    'primary', (SELECT CASE WHEN primary_location IS NULL THEN NULL ELSE jsonb_build_object('lng', extensions.ST_X(primary_location::extensions.geometry), 'lat', extensions.ST_Y(primary_location::extensions.geometry),
        'kind', primary_location_kind, 'has_boundary', primary_location_boundary IS NOT NULL) END FROM markets WHERE id = _market),
    'locations', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'name', name, 'slug', slug, 'parent_id', parent_id, 'place_id', place_id, 'source', source,
        'has_boundary', boundary IS NOT NULL, 'is_primary', is_primary, 'include_in_boundary', include_in_boundary,
        'lng', CASE WHEN location IS NULL THEN NULL ELSE extensions.ST_X(location::extensions.geometry) END,
        'lat', CASE WHEN location IS NULL THEN NULL ELSE extensions.ST_Y(location::extensions.geometry) END) ORDER BY kind, sort_order, name)
      FROM market_locations WHERE market_id = _market), '[]'::jsonb));
$function$;

-- Fill a missing outline (and the boundary-capable place id) without touching names or associations.
CREATE OR REPLACE FUNCTION public.admin_set_location_outline(_market uuid, _id uuid, _place_id text, _boundary jsonb)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  UPDATE market_locations SET boundary = public.geo_multipolygon(_boundary), place_id = COALESCE(_place_id, place_id)
    WHERE id = _id AND market_id = _market;
END $function$;

REVOKE ALL ON FUNCTION public.admin_set_primary_place(uuid, text, text, text, double precision, double precision, integer, jsonb, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_set_location_outline(uuid, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION public.admin_set_primary_location(uuid, text, text, double precision, double precision, integer) IS 'DEPRECATED: replaced by admin_set_primary_place';