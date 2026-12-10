CREATE FUNCTION public.admin_save_listing(
  _actor uuid, _market uuid, _listing uuid, _expected_updated_at timestamptz,
  _listing_data jsonb, _arrangements jsonb, _media jsonb
) RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE l public.listings; saved_at timestamptz; new_status public.listing_status;
BEGIN
  IF _actor IS NULL OR NOT public.has_role(_actor, 'master_admin') THEN
    RAISE EXCEPTION 'master admin required' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO l FROM public.listings WHERE id = _listing FOR UPDATE;
  IF NOT FOUND OR l.market_id IS DISTINCT FROM _market THEN
    RAISE EXCEPTION 'listing not found in this market' USING ERRCODE = 'no_data_found';
  END IF;
  IF _expected_updated_at IS NOT NULL AND l.updated_at IS DISTINCT FROM _expected_updated_at THEN
    RAISE EXCEPTION 'listing changed since it was opened' USING ERRCODE = 'serialization_failure';
  END IF;
  IF jsonb_typeof(_arrangements) <> 'array' OR jsonb_typeof(_media) <> 'array' THEN
    RAISE EXCEPTION 'arrangements and media must be arrays' USING ERRCODE = 'check_violation';
  END IF;
  new_status := (_listing_data->>'status')::public.listing_status;

  -- Structural fields (market, slug, owner, parent, node type, test flag) are deliberately not written.
  UPDATE public.listings SET
    title = nullif(btrim(_listing_data->>'title'), ''),
    description = nullif(_listing_data->>'description', ''),
    category = (_listing_data->>'category')::public.listing_category,
    is_mixed_use = coalesce((_listing_data->>'is_mixed_use')::boolean, false),
    property_type = nullif(_listing_data->>'property_type', ''),
    status = new_status,
    street_address = _listing_data->>'street_address',
    unit = nullif(btrim(_listing_data->>'unit'), ''),
    city = _listing_data->>'city',
    state = _listing_data->>'state',
    postal_code = _listing_data->>'postal_code',
    bedrooms = (_listing_data->>'bedrooms')::numeric,
    bathrooms = (_listing_data->>'bathrooms')::numeric,
    square_feet = (_listing_data->>'square_feet')::integer,
    is_featured = coalesce((_listing_data->>'is_featured')::boolean, false),
    expires_at = (_listing_data->>'expires_at')::timestamptz,
    attributes = l.attributes || coalesce(_listing_data->'attributes', '{}'::jsonb),
    location = extensions.ST_SetSRID(extensions.ST_MakePoint(
      (_listing_data->>'lng')::double precision, (_listing_data->>'lat')::double precision), 4326)::extensions.geography,
    published_at = CASE WHEN new_status = 'active' AND l.published_at IS NULL THEN now() ELSE l.published_at END
  WHERE id = _listing
  RETURNING updated_at INTO saved_at;

  DELETE FROM public.listing_arrangements WHERE listing_id = _listing;
  INSERT INTO public.listing_arrangements (listing_id, market_id, arrangement_type, price_amount, price_basis,
    billing_period, lease_structure, security_deposit, min_term_months, max_term_months, available_from, terms, is_active, sort_order)
  SELECT _listing, _market, a->>'arrangement_type', (a->>'price_amount')::numeric,
    (a->>'price_basis')::public.price_basis, (a->>'billing_period')::public.billing_period,
    nullif(a->>'lease_structure', ''), (a->>'security_deposit')::numeric,
    (a->>'min_term_months')::integer, (a->>'max_term_months')::integer, (a->>'available_from')::date,
    coalesce(a->'terms', '{}'::jsonb), coalesce((a->>'is_active')::boolean, true), (ord - 1)::integer
  FROM jsonb_array_elements(_arrangements) WITH ORDINALITY AS t(a, ord);

  DELETE FROM public.listing_media WHERE listing_id = _listing;
  INSERT INTO public.listing_media (listing_id, market_id, storage_path, caption, is_cover, sort_order)
  SELECT _listing, _market, m->>'storage_path', nullif(m->>'caption', ''),
    coalesce((m->>'is_cover')::boolean, false), (ord - 1)::integer
  FROM jsonb_array_elements(_media) WITH ORDINALITY AS t(m, ord);

  RETURN saved_at;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_save_listing(uuid, uuid, uuid, timestamptz, jsonb, jsonb, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_save_listing(uuid, uuid, uuid, timestamptz, jsonb, jsonb, jsonb) TO service_role;
COMMENT ON FUNCTION public.admin_save_listing(uuid, uuid, uuid, timestamptz, jsonb, jsonb, jsonb) IS
  'Gate 2: atomic Master Admin listing save (listing + arrangements + media). Server-only.';