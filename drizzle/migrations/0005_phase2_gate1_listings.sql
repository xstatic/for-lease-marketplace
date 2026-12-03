CREATE TYPE public.listing_category AS ENUM ('residential','commercial');
CREATE TYPE public.listing_status AS ENUM ('draft','active','pending','leased','expired','inactive','archived');
CREATE TYPE public.listing_node_type AS ENUM ('standalone','complex','building','space');
CREATE TYPE public.price_basis AS ENUM ('total','per_sq_ft');
CREATE TYPE public.billing_period AS ENUM ('night','week','month','year');

CREATE TABLE public.listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id uuid NOT NULL DEFAULT public.current_market_id() REFERENCES public.markets(id),
  owner_id uuid DEFAULT auth.uid(),
  is_claimed boolean GENERATED ALWAYS AS (owner_id IS NOT NULL) STORED,
  parent_id uuid REFERENCES public.listings(id) ON DELETE RESTRICT,
  node_type public.listing_node_type NOT NULL DEFAULT 'standalone',
  category public.listing_category NOT NULL,
  is_mixed_use boolean NOT NULL DEFAULT false,
  property_type text,
  status public.listing_status NOT NULL DEFAULT 'draft',
  title text,
  description text,
  street_address text NOT NULL,
  unit text,
  city text NOT NULL,
  state text NOT NULL,
  postal_code text NOT NULL,
  slug text NOT NULL,
  location extensions.geography(Point,4326) NOT NULL,
  bedrooms numeric(4,1),
  bathrooms numeric(4,1),
  square_feet integer,
  is_featured boolean NOT NULL DEFAULT false,
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_test_inventory boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT listings_mixed_use_is_commercial CHECK (NOT is_mixed_use OR category = 'commercial'),
  CONSTRAINT listings_slug_market_unique UNIQUE (market_id, slug),
  CONSTRAINT listings_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
CREATE INDEX listings_market_status_idx ON public.listings (market_id, status, category);
CREATE INDEX listings_owner_idx ON public.listings (owner_id);
CREATE INDEX listings_parent_idx ON public.listings (parent_id);
CREATE INDEX listings_location_idx ON public.listings USING gist (location);
CREATE INDEX listings_attributes_idx ON public.listings USING gin (attributes);

CREATE TABLE public.listing_arrangements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  market_id uuid NOT NULL REFERENCES public.markets(id),
  arrangement_type text NOT NULL,
  price_amount numeric(12,2) NOT NULL CHECK (price_amount >= 0),
  price_basis public.price_basis NOT NULL DEFAULT 'total',
  billing_period public.billing_period NOT NULL,
  lease_structure text,
  security_deposit numeric(12,2) CHECK (security_deposit >= 0),
  min_term_months integer CHECK (min_term_months >= 0),
  max_term_months integer CHECK (max_term_months >= 0),
  available_from date,
  terms jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT arrangements_term_order CHECK (max_term_months IS NULL OR min_term_months IS NULL OR max_term_months >= min_term_months)
);
CREATE INDEX listing_arrangements_listing_idx ON public.listing_arrangements (listing_id);
CREATE INDEX listing_arrangements_market_idx ON public.listing_arrangements (market_id, arrangement_type);

CREATE TABLE public.listing_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  market_id uuid NOT NULL REFERENCES public.markets(id),
  storage_path text NOT NULL,
  caption text,
  sort_order integer NOT NULL DEFAULT 0,
  is_cover boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX listing_media_listing_idx ON public.listing_media (listing_id, sort_order);
CREATE INDEX listing_media_market_idx ON public.listing_media (market_id);
CREATE UNIQUE INDEX listing_media_one_cover ON public.listing_media (listing_id) WHERE is_cover;

CREATE TABLE public.listing_inquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  market_id uuid NOT NULL DEFAULT public.current_market_id() REFERENCES public.markets(id),
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  message text NOT NULL CHECK (length(message) BETWEEN 1 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX listing_inquiries_listing_idx ON public.listing_inquiries (listing_id);
CREATE INDEX listing_inquiries_market_owner_idx ON public.listing_inquiries (market_id, owner_id);

CREATE FUNCTION public.listing_is_searchable(_s public.listing_status) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$ SELECT _s = 'active' $$;
CREATE FUNCTION public.listing_detail_visible(_s public.listing_status) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$ SELECT _s IN ('active','pending','leased','expired') $$;

CREATE FUNCTION public.listing_address_slug(_street text, _unit text, _city text, _state text, _zip text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT trim(both '-' FROM regexp_replace(lower(concat_ws(' ', _street, CASE WHEN nullif(trim(_unit),'') IS NOT NULL THEN 'unit ' || _unit END, _city, _state, _zip)), '[^a-z0-9]+', '-', 'g'))
$$;

CREATE FUNCTION public.listings_before_write() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE base text; cand text; n int := 1; p public.listings;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.market_id IS DISTINCT FROM OLD.market_id THEN
      RAISE EXCEPTION 'market_id cannot be changed' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id AND current_user IN ('authenticated','anon') THEN
      RAISE EXCEPTION 'ownership changes only through an authorized claim or transfer' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NEW.slug IS DISTINCT FROM OLD.slug AND current_user IN ('authenticated','anon') THEN
      RAISE EXCEPTION 'slug cannot be changed' USING ERRCODE = 'check_violation';
    END IF;
    NEW.updated_at := now();
  END IF;
  IF NEW.parent_id IS NOT NULL THEN
    SELECT * INTO p FROM public.listings WHERE id = NEW.parent_id;
    IF p.market_id IS DISTINCT FROM NEW.market_id THEN
      RAISE EXCEPTION 'parent listing is in another market' USING ERRCODE = 'check_violation';
    END IF;
    IF NOT ((NEW.node_type = 'building' AND p.node_type = 'complex')
         OR (NEW.node_type = 'space' AND p.node_type IN ('complex','building'))) THEN
      RAISE EXCEPTION 'invalid property hierarchy' USING ERRCODE = 'check_violation';
    END IF;
  ELSIF NEW.node_type = 'space' THEN
    RAISE EXCEPTION 'a space needs a parent building or complex' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'INSERT' AND (NEW.slug IS NULL OR NEW.slug = '') THEN
    base := public.listing_address_slug(NEW.street_address, NEW.unit, NEW.city, NEW.state, NEW.postal_code);
    cand := base;
    WHILE EXISTS (SELECT 1 FROM public.listings WHERE market_id = NEW.market_id AND slug = cand) LOOP
      n := n + 1; cand := base || '-' || n;
    END LOOP;
    NEW.slug := cand;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER listings_a_before_write BEFORE INSERT OR UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.listings_before_write();
CREATE TRIGGER listings_boundary BEFORE INSERT OR UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.enforce_market_boundary('location');

CREATE FUNCTION public.listing_child_before_write() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE l public.listings;
BEGIN
  SELECT * INTO l FROM public.listings WHERE id = NEW.listing_id;
  IF TG_OP = 'UPDATE' AND (NEW.listing_id IS DISTINCT FROM OLD.listing_id OR NEW.market_id IS DISTINCT FROM OLD.market_id) THEN
    RAISE EXCEPTION 'listing and market cannot be changed' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.market_id IS NULL THEN NEW.market_id := l.market_id; END IF;
  IF NEW.market_id IS DISTINCT FROM l.market_id THEN
    RAISE EXCEPTION 'row market does not match listing market' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_TABLE_NAME = 'listing_arrangements' AND NEW.price_basis = 'per_sq_ft' AND l.category <> 'commercial' THEN
    RAISE EXCEPTION 'per-square-foot pricing is for commercial listings only' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER listing_arrangements_before_write BEFORE INSERT OR UPDATE ON public.listing_arrangements
  FOR EACH ROW EXECUTE FUNCTION public.listing_child_before_write();
CREATE TRIGGER listing_media_before_write BEFORE INSERT OR UPDATE ON public.listing_media
  FOR EACH ROW EXECUTE FUNCTION public.listing_child_before_write();

CREATE FUNCTION public.listing_inquiry_before_write() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE l public.listings;
BEGIN
  IF TG_OP = 'UPDATE' THEN RAISE EXCEPTION 'inquiries cannot be edited' USING ERRCODE = 'check_violation'; END IF;
  SELECT * INTO l FROM public.listings WHERE id = NEW.listing_id;
  IF l.market_id IS DISTINCT FROM NEW.market_id THEN
    RAISE EXCEPTION 'listing is in another market' USING ERRCODE = 'check_violation';
  END IF;
  IF NOT l.is_claimed THEN
    RAISE EXCEPTION 'unclaimed listings do not accept inquiries' USING ERRCODE = 'check_violation';
  END IF;
  IF l.status <> 'active' THEN
    RAISE EXCEPTION 'listing is not accepting inquiries' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER listing_inquiries_before_write BEFORE INSERT OR UPDATE ON public.listing_inquiries
  FOR EACH ROW EXECUTE FUNCTION public.listing_inquiry_before_write();

CREATE FUNCTION public.owns_listing(_listing uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.listings l WHERE l.id = _listing AND public.can_access_market_row(l.market_id, l.owner_id))
$$;
REVOKE EXECUTE ON FUNCTION public.owns_listing(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owns_listing(uuid) TO authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.listings, public.listing_arrangements, public.listing_media TO authenticated;
GRANT SELECT, INSERT ON public.listing_inquiries TO authenticated;
GRANT ALL ON public.listings, public.listing_arrangements, public.listing_media, public.listing_inquiries TO service_role;

ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_arrangements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_inquiries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own listings in bound market" ON public.listings FOR ALL TO authenticated
  USING (public.can_access_market_row(market_id, owner_id)) WITH CHECK (public.can_access_market_row(market_id, owner_id));
CREATE POLICY "arrangements of own listings" ON public.listing_arrangements FOR ALL TO authenticated
  USING (public.owns_listing(listing_id)) WITH CHECK (public.owns_listing(listing_id));
CREATE POLICY "media of own listings" ON public.listing_media FOR ALL TO authenticated
  USING (public.owns_listing(listing_id)) WITH CHECK (public.owns_listing(listing_id));
CREATE POLICY "sender inserts own inquiry" ON public.listing_inquiries FOR INSERT TO authenticated
  WITH CHECK (public.can_access_market_row(market_id, owner_id));
CREATE POLICY "sender or listing owner reads inquiry" ON public.listing_inquiries FOR SELECT TO authenticated
  USING (public.can_access_market_row(market_id, owner_id) OR public.owns_listing(listing_id));

DO $seed$
DECLARE
  dab uuid := (SELECT id FROM public.markets WHERE slug='dab');
  mia uuid := (SELECT id FROM public.markets WHERE slug='mia');
  dab_owner uuid := (SELECT id FROM auth.users WHERE email='martytrue+daytona@gmail.com');
  mia_owner uuid := (SELECT id FROM auth.users WHERE email='martytrue+miami@gmail.com');
  l uuid; cx uuid; b uuid;
BEGIN
  INSERT INTO public.listings (market_id, owner_id, category, property_type, status, title, description, street_address, unit, city, state, postal_code, slug, location, bedrooms, bathrooms, square_feet, is_featured, is_test_inventory, published_at)
  VALUES (dab, dab_owner, 'residential', 'condo', 'active', 'Oceanview Condo (TEST)', 'Fictional test listing.', '2625 S Atlantic Ave', '1204', 'Daytona Beach Shores', 'FL', '32118', '', 'SRID=4326;POINT(-80.995 29.17)', 2, 2, 1250, true, true, now()) RETURNING id INTO l;
  INSERT INTO public.listing_arrangements (listing_id, arrangement_type, price_amount, billing_period, security_deposit, min_term_months, max_term_months, sort_order) VALUES
    (l, 'annual', 2950, 'month', 2950, 12, NULL, 0), (l, 'seasonal', 4500, 'month', 4500, 3, 6, 1);

  INSERT INTO public.listings (market_id, owner_id, category, property_type, status, title, street_address, city, state, postal_code, slug, location, bedrooms, bathrooms, square_feet, is_test_inventory, published_at)
  VALUES (dab, NULL, 'residential', 'townhome', 'active', 'Townhome Near the River (TEST)', '418 Riverview Ln', 'Daytona Beach', 'FL', '32114', '', 'SRID=4326;POINT(-81.03 29.21)', 3, 2.5, 1680, true, now()) RETURNING id INTO l;
  INSERT INTO public.listing_arrangements (listing_id, arrangement_type, price_amount, billing_period, min_term_months) VALUES (l, 'annual', 2400, 'month', 12);

  INSERT INTO public.listings (market_id, owner_id, category, property_type, status, title, street_address, city, state, postal_code, slug, location, bedrooms, bathrooms, square_feet, is_test_inventory, published_at)
  VALUES (dab, dab_owner, 'residential', 'single_family', 'leased', 'Single-Family Home (TEST)', '77 Seabreeze Blvd', 'Daytona Beach', 'FL', '32118', '', 'SRID=4326;POINT(-81.01 29.22)', 4, 3, 2200, true, now()) RETURNING id INTO l;
  INSERT INTO public.listing_arrangements (listing_id, arrangement_type, price_amount, billing_period, min_term_months) VALUES (l, 'annual', 3300, 'month', 12);

  INSERT INTO public.listings (market_id, owner_id, category, is_mixed_use, property_type, status, title, street_address, city, state, postal_code, slug, location, square_feet, is_test_inventory, published_at)
  VALUES (dab, dab_owner, 'commercial', true, 'mixed_use', 'active', 'Main Street Retail + Apartments (TEST)', '210 Main St', 'Daytona Beach', 'FL', '32118', '', 'SRID=4326;POINT(-81.015 29.225)', 3400, true, now()) RETURNING id INTO l;
  INSERT INTO public.listing_arrangements (listing_id, arrangement_type, price_amount, price_basis, billing_period, lease_structure, min_term_months) VALUES (l, 'commercial_lease', 24, 'per_sq_ft', 'year', 'NNN', 36);

  INSERT INTO public.listings (market_id, owner_id, node_type, category, property_type, status, title, street_address, city, state, postal_code, slug, location, is_test_inventory, published_at)
  VALUES (dab, dab_owner, 'complex', 'commercial', 'office_park', 'active', 'Halifax Office Park (TEST)', '1500 Beville Rd', 'Daytona Beach', 'FL', '32114', '', 'SRID=4326;POINT(-81.05 29.18)', true, now()) RETURNING id INTO cx;
  INSERT INTO public.listings (market_id, owner_id, parent_id, node_type, category, property_type, status, title, street_address, unit, city, state, postal_code, slug, location, is_test_inventory, published_at)
  VALUES (dab, dab_owner, cx, 'building', 'commercial', 'office', 'active', 'Building A (TEST)', '1500 Beville Rd', 'Bldg A', 'Daytona Beach', 'FL', '32114', '', 'SRID=4326;POINT(-81.05 29.18)', true, now()) RETURNING id INTO b;
  INSERT INTO public.listings (market_id, owner_id, parent_id, node_type, category, property_type, status, title, street_address, unit, city, state, postal_code, slug, location, square_feet, is_test_inventory, published_at)
  VALUES (dab, dab_owner, b, 'space', 'commercial', 'office', 'active', 'Class A Suite 210 (TEST)', '1500 Beville Rd', 'Bldg A Suite 210', 'Daytona Beach', 'FL', '32114', '', 'SRID=4326;POINT(-81.05 29.18)', 1850, true, now()) RETURNING id INTO l;
  INSERT INTO public.listing_arrangements (listing_id, arrangement_type, price_amount, price_basis, billing_period, lease_structure, min_term_months, sort_order) VALUES
    (l, 'commercial_lease', 22, 'per_sq_ft', 'year', 'Full Service Gross', 36, 0),
    (l, 'short_term', 2.25, 'per_sq_ft', 'month', 'Gross', 6, 1);
  INSERT INTO public.listings (market_id, owner_id, parent_id, node_type, category, property_type, status, title, street_address, unit, city, state, postal_code, slug, location, square_feet, is_test_inventory, published_at, expires_at)
  VALUES (dab, dab_owner, b, 'space', 'commercial', 'office', 'expired', 'Suite 120 (TEST)', '1500 Beville Rd', 'Bldg A Suite 120', 'Daytona Beach', 'FL', '32114', '', 'SRID=4326;POINT(-81.05 29.18)', 900, true, now() - interval '90 days', now() - interval '1 day') RETURNING id INTO l;
  INSERT INTO public.listing_arrangements (listing_id, arrangement_type, price_amount, price_basis, billing_period, lease_structure) VALUES (l, 'commercial_lease', 20, 'per_sq_ft', 'year', 'Modified Gross');

  INSERT INTO public.listings (market_id, owner_id, category, property_type, status, title, street_address, city, state, postal_code, slug, location, square_feet, is_test_inventory, published_at)
  VALUES (dab, NULL, 'commercial', 'flex_warehouse', 'active', 'Flex Warehouse (TEST)', '900 Industrial Way', 'Daytona Beach', 'FL', '32117', '', 'SRID=4326;POINT(-81.07 29.24)', 6000, true, now()) RETURNING id INTO l;
  INSERT INTO public.listing_arrangements (listing_id, arrangement_type, price_amount, price_basis, billing_period, lease_structure) VALUES (l, 'commercial_lease', 1.10, 'per_sq_ft', 'month', 'NNN');

  INSERT INTO public.listings (market_id, owner_id, category, property_type, status, title, street_address, unit, city, state, postal_code, slug, location, bedrooms, bathrooms, square_feet, is_featured, is_test_inventory, published_at)
  VALUES (mia, mia_owner, 'residential', 'condo', 'active', 'Collins Ave Condo (TEST)', '6000 Collins Ave', '805', 'Miami Beach', 'FL', '33140', '', 'SRID=4326;POINT(-80.122 25.84)', 1, 1, 780, true, true, now()) RETURNING id INTO l;
  INSERT INTO public.listing_arrangements (listing_id, arrangement_type, price_amount, billing_period, min_term_months, sort_order) VALUES
    (l, 'annual', 3600, 'month', 12, 0), (l, 'corporate', 5200, 'month', 1, 1);
  INSERT INTO public.listings (market_id, owner_id, category, property_type, status, title, street_address, city, state, postal_code, slug, location, bedrooms, bathrooms, square_feet, is_test_inventory, published_at)
  VALUES (mia, NULL, 'residential', 'apartment', 'active', 'South Beach Apartment (TEST)', '1220 Euclid Ave', 'Miami Beach', 'FL', '33139', '', 'SRID=4326;POINT(-80.135 25.785)', 2, 1, 950, true, now()) RETURNING id INTO l;
  INSERT INTO public.listing_arrangements (listing_id, arrangement_type, price_amount, billing_period, min_term_months) VALUES (l, 'annual', 2900, 'month', 12);
  INSERT INTO public.listings (market_id, owner_id, category, property_type, status, title, street_address, city, state, postal_code, slug, location, square_feet, is_test_inventory, published_at)
  VALUES (mia, mia_owner, 'commercial', 'retail', 'active', 'Lincoln Road Retail (TEST)', '700 Lincoln Rd', 'Miami Beach', 'FL', '33139', '', 'SRID=4326;POINT(-80.132 25.79)', 1400, true, now()) RETURNING id INTO l;
  INSERT INTO public.listing_arrangements (listing_id, arrangement_type, price_amount, price_basis, billing_period, lease_structure, min_term_months) VALUES (l, 'commercial_lease', 95, 'per_sq_ft', 'year', 'NNN', 60);
  INSERT INTO public.listings (market_id, owner_id, category, property_type, status, title, street_address, city, state, postal_code, slug, location, bedrooms, bathrooms, square_feet, is_test_inventory, published_at)
  VALUES (mia, mia_owner, 'residential', 'condo', 'leased', 'Bay View Condo (TEST)', '1500 Bay Rd', 'Miami Beach', 'FL', '33139', '', 'SRID=4326;POINT(-80.143 25.79)', 2, 2, 1100, true, now()) RETURNING id INTO l;
  INSERT INTO public.listing_arrangements (listing_id, arrangement_type, price_amount, billing_period, min_term_months) VALUES (l, 'annual', 4100, 'month', 12);
END $seed$;