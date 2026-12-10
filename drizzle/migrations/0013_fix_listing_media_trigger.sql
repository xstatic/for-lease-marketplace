CREATE OR REPLACE FUNCTION public.listing_child_before_write() RETURNS trigger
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
  -- Nested so listing_media rows (no price_basis column) never evaluate the arrangement field.
  IF TG_TABLE_NAME = 'listing_arrangements' THEN
    IF to_jsonb(NEW)->>'price_basis' = 'per_sq_ft' AND l.category <> 'commercial' THEN
      RAISE EXCEPTION 'per-square-foot pricing is for commercial listings only' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.listing_child_before_write() FROM public, anon, authenticated;