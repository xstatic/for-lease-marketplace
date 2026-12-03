CREATE OR REPLACE FUNCTION public.listings_before_write() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE base text; cand text; n int := 1; p public.listings;
  caller text := coalesce(nullif(current_setting('role', true), 'none'), session_user::text);
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.market_id IS DISTINCT FROM OLD.market_id THEN
      RAISE EXCEPTION 'market_id cannot be changed' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id AND caller IN ('authenticated','anon') THEN
      RAISE EXCEPTION 'ownership changes only through an authorized claim or transfer' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NEW.slug IS DISTINCT FROM OLD.slug AND caller IN ('authenticated','anon') THEN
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