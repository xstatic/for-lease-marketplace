-- Permanent isolation suite (Phase 1 + Phase 2 Gate 1 listings).
-- One DO block that always ends by raising: "ALL 50 CHECKS PASSED" (or "FAIL n: ...").
-- Raising rolls everything back, so the suite leaves no data. Run it with a privileged
-- SQL session that may SET ROLE authenticated (the project's database SQL tool).
DO $suite$
DECLARE
  dab uuid := (SELECT id FROM public.markets WHERE slug='dab');
  mia uuid := (SELECT id FROM public.markets WHERE slug='mia');
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); u3 uuid := gen_random_uuid(); s3 uuid := gen_random_uuid();
  lid uuid; uid uuid; cid uuid; msid uuid;
  s1 uuid := gen_random_uuid(); s2 uuid := gen_random_uuid(); s1m uuid := gen_random_uuid();
  n int; g2 uuid; g2at timestamptz; g2l jsonb; g2a jsonb; g2m jsonb;
  adm uuid := (SELECT user_id FROM public.user_roles WHERE role='master_admin' LIMIT 1); sa uuid := gen_random_uuid(); sam uuid := gen_random_uuid();
BEGIN
  INSERT INTO public.market_memberships (user_id, market_id, account_type) VALUES (u1, dab, 'landlord'), (u2, dab, 'renter'), (u1, mia, 'renter');
  INSERT INTO public.session_markets (session_id, user_id, market_id) VALUES (s1, u1, dab), (s2, u2, dab), (s1m, u1, mia);

  -- 1. owner read/write in bound market
  PERFORM set_config('request.jwt.claims', json_build_object('sub',u1,'role','authenticated','session_id',s1)::text, true);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.test_records (body) VALUES ('u1 dab');
  IF (SELECT count(*) FROM public.test_records) <> 1 THEN RAISE EXCEPTION 'FAIL 1: owner cannot see own row'; END IF;

  -- 2. forged market on insert
  BEGIN
    INSERT INTO public.test_records (body, market_id) VALUES ('forged', mia);
    RAISE EXCEPTION 'FAIL 2: forged market insert accepted';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN NULL; END;

  -- 3. same market, other owner
  PERFORM set_config('request.jwt.claims', json_build_object('sub',u2,'role','authenticated','session_id',s2)::text, true);
  IF (SELECT count(*) FROM public.test_records) <> 0 THEN RAISE EXCEPTION 'FAIL 3a: cross-owner read'; END IF;
  UPDATE public.test_records SET body='x'; GET DIAGNOSTICS n = ROW_COUNT; IF n <> 0 THEN RAISE EXCEPTION 'FAIL 3b: cross-owner update'; END IF;
  DELETE FROM public.test_records; GET DIAGNOSTICS n = ROW_COUNT; IF n <> 0 THEN RAISE EXCEPTION 'FAIL 3c: cross-owner delete'; END IF;

  -- 4. same person on another market's session
  PERFORM set_config('request.jwt.claims', json_build_object('sub',u1,'role','authenticated','session_id',s1m)::text, true);
  IF (SELECT count(*) FROM public.test_records) <> 0 THEN RAISE EXCEPTION 'FAIL 4: cross-market read'; END IF;

  -- 5. unbound session
  PERFORM set_config('request.jwt.claims', json_build_object('sub',u1,'role','authenticated','session_id',gen_random_uuid())::text, true);
  IF (SELECT count(*) FROM public.test_records) <> 0 THEN RAISE EXCEPTION 'FAIL 5: unbound read'; END IF;

  -- 7. config, roles and memberships locked from browsers
  -- (locked = no rows visible/affected, or no privilege at all)
  BEGIN IF (SELECT count(*) FROM public.markets) > 0 THEN RAISE EXCEPTION 'FAIL 7a: markets readable'; END IF;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN IF (SELECT count(*) FROM public.market_local_areas) > 0 OR (SELECT count(*) FROM public.market_locations) > 0 OR (SELECT count(*) FROM public.market_domains) > 0 THEN RAISE EXCEPTION 'FAIL 7b: market config readable'; END IF;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO public.user_roles (user_id, role) VALUES (u1, 'master_admin'); RAISE EXCEPTION 'FAIL 7c: self-granted role';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE public.market_memberships SET account_type='brokerage'; GET DIAGNOSTICS n = ROW_COUNT;
    IF n > 0 THEN RAISE EXCEPTION 'FAIL 7d: membership writable'; END IF;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- 6. revocation is immediate
  RESET ROLE;
  UPDATE public.market_memberships SET revoked_at = now() WHERE user_id = u1 AND market_id = dab;
  PERFORM set_config('request.jwt.claims', json_build_object('sub',u1,'role','authenticated','session_id',s1)::text, true);
  SET LOCAL ROLE authenticated;
  IF (SELECT count(*) FROM public.test_records) <> 0 THEN RAISE EXCEPTION 'FAIL 6: revoked member still reads'; END IF;
  RESET ROLE;

  -- 8. boundary via the reusable trigger, even for privileged writes
  BEGIN
    INSERT INTO public.test_points (market_id, owner_id, label, location) VALUES (dab, u2, 'outside', 'SRID=4326;POINT(-80.13 25.79)');
    RAISE EXCEPTION 'FAIL 8a: out-of-boundary point accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  INSERT INTO public.test_points (market_id, owner_id, label, location) VALUES (dab, u2, 'inside', 'SRID=4326;POINT(-81.02 29.21)');
  BEGIN
    UPDATE public.test_points SET market_id = mia WHERE owner_id = u2;
    RAISE EXCEPTION 'FAIL 8b: market change accepted';
  EXCEPTION
    WHEN check_violation THEN NULL; -- boundary trigger fires first (alphabetical)
    WHEN raise_exception THEN IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF;
  END;

  -- 9. licensed designation landlord-only
  BEGIN
    UPDATE public.market_memberships SET is_licensed_agent = true WHERE user_id = u2;
    RAISE EXCEPTION 'FAIL 9: licensed renter accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;

  -- 10. sender identity on every servable market
  IF EXISTS (SELECT 1 FROM public.markets WHERE status NOT IN ('draft','archived') AND (email_from_name IS NULL OR email_from_address IS NULL)) THEN
    RAISE EXCEPTION 'FAIL 10: servable market without sender identity'; END IF;

  -- ===== Phase 2 Gate 1: listings =====
  RESET ROLE;
  INSERT INTO public.market_memberships (user_id, market_id, account_type) VALUES (u3, dab, 'landlord');
  INSERT INTO public.session_markets (session_id, user_id, market_id) VALUES (s3, u3, dab);
  SELECT id INTO uid FROM public.listings WHERE market_id = dab AND owner_id IS NULL AND status = 'active' LIMIT 1;
  SELECT id INTO msid FROM public.listings WHERE market_id = mia LIMIT 1;

  -- 11. owner creates a listing in bound market; slug comes from full address, not title
  PERFORM set_config('request.jwt.claims', json_build_object('sub',u3,'role','authenticated','session_id',s3)::text, true);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.listings (category, status, title, street_address, unit, city, state, postal_code, slug, location)
    VALUES ('residential','active','Totally Different Title','12 Test St','4B','Daytona Beach','FL','32118','', 'SRID=4326;POINT(-81.02 29.21)') RETURNING id INTO lid;
  IF (SELECT slug FROM public.listings WHERE id = lid) <> '12-test-st-unit-4b-daytona-beach-fl-32118'
     OR NOT (SELECT is_claimed FROM public.listings WHERE id = lid) THEN RAISE EXCEPTION 'FAIL 11: slug/claim state wrong'; END IF;
  IF (SELECT count(*) FROM public.listings) <> 1 THEN RAISE EXCEPTION 'FAIL 11b: owner sees other listings'; END IF;

  -- 12. forged market and market change rejected
  BEGIN
    INSERT INTO public.listings (market_id, category, street_address, city, state, postal_code, slug, location)
      VALUES (mia, 'residential','1 Forged Ave','Miami Beach','FL','33139','', 'SRID=4326;POINT(-80.13 25.79)');
    RAISE EXCEPTION 'FAIL 12a: forged market listing accepted';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN NULL; END;
  BEGIN
    UPDATE public.listings SET market_id = mia WHERE id = lid;
    RAISE EXCEPTION 'FAIL 12b: listing market change accepted';
  EXCEPTION WHEN check_violation OR insufficient_privilege THEN NULL; END;

  -- 13. owner cannot reassign ownership or slug
  BEGIN
    UPDATE public.listings SET owner_id = u2 WHERE id = lid;
    RAISE EXCEPTION 'FAIL 13a: self-service ownership transfer accepted';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN NULL; END;
  BEGIN
    UPDATE public.listings SET slug = 'other-slug' WHERE id = lid;
    RAISE EXCEPTION 'FAIL 13b: slug change accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;

  -- 14. per-SF pricing only on commercial; arrangements are independent rows
  BEGIN
    INSERT INTO public.listing_arrangements (listing_id, arrangement_type, price_amount, price_basis, billing_period) VALUES (lid, 'annual', 2, 'per_sq_ft', 'year');
    RAISE EXCEPTION 'FAIL 14a: per-SF on residential accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  INSERT INTO public.listing_arrangements (listing_id, arrangement_type, price_amount, billing_period, min_term_months) VALUES
    (lid, 'annual', 2000, 'month', 12), (lid, 'seasonal', 3500, 'month', 3);
  IF (SELECT count(DISTINCT price_amount) FROM public.listing_arrangements WHERE listing_id = lid) <> 2 THEN RAISE EXCEPTION 'FAIL 14b: independent arrangements'; END IF;
  BEGIN
    INSERT INTO public.listing_arrangements (listing_id, market_id, arrangement_type, price_amount, billing_period) VALUES (lid, mia, 'annual', 1, 'month');
    RAISE EXCEPTION 'FAIL 14c: arrangement market mismatch accepted';
  EXCEPTION WHEN check_violation OR insufficient_privilege THEN NULL; END;

  -- 15. cannot touch another owner's listing or its arrangements
  BEGIN
    INSERT INTO public.listing_arrangements (listing_id, arrangement_type, price_amount, billing_period) VALUES (uid, 'annual', 1, 'month');
    RAISE EXCEPTION 'FAIL 15a: arrangement on someone else''s listing';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('request.jwt.claims', json_build_object('sub',u2,'role','authenticated','session_id',s2)::text, true);
  IF (SELECT count(*) FROM public.listings) <> 0 OR (SELECT count(*) FROM public.listing_arrangements) <> 0 THEN RAISE EXCEPTION 'FAIL 15b: cross-owner listing read'; END IF;
  UPDATE public.listings SET title = 'x' WHERE id = lid; GET DIAGNOSTICS n = ROW_COUNT; IF n <> 0 THEN RAISE EXCEPTION 'FAIL 15c: cross-owner update'; END IF;
  DELETE FROM public.listings WHERE id = lid; GET DIAGNOSTICS n = ROW_COUNT; IF n <> 0 THEN RAISE EXCEPTION 'FAIL 15d: cross-owner delete'; END IF;

  -- 16. inquiries: claimed active listing accepted, unclaimed refused, private to sender + listing owner
  INSERT INTO public.listing_inquiries (listing_id, message) VALUES (lid, 'hello');
  BEGIN
    INSERT INTO public.listing_inquiries (listing_id, message) VALUES (uid, 'hello');
    RAISE EXCEPTION 'FAIL 16a: inquiry on unclaimed listing accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.listing_inquiries (listing_id, message) VALUES (msid, 'hello');
    RAISE EXCEPTION 'FAIL 16b: cross-market inquiry accepted';
  EXCEPTION WHEN check_violation OR insufficient_privilege THEN NULL; END;
  PERFORM set_config('request.jwt.claims', json_build_object('sub',u3,'role','authenticated','session_id',s3)::text, true);
  IF (SELECT count(*) FROM public.listing_inquiries) <> 1 THEN RAISE EXCEPTION 'FAIL 16c: listing owner cannot read inquiry'; END IF;
  PERFORM set_config('request.jwt.claims', json_build_object('sub',u1,'role','authenticated','session_id',s1m)::text, true);
  IF (SELECT count(*) FROM public.listing_inquiries) <> 0 THEN RAISE EXCEPTION 'FAIL 16d: inquiry visible to others'; END IF;

  -- 17. anonymous browsers have no direct listing access
  RESET ROLE;
  SET LOCAL ROLE anon;
  BEGIN IF (SELECT count(*) FROM public.listings) > 0 THEN RAISE EXCEPTION 'FAIL 17: anon reads listings'; END IF;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;

  -- 18. authorized (privileged) claim and transfer
  UPDATE public.listings SET owner_id = u3 WHERE id = uid;
  IF NOT (SELECT is_claimed FROM public.listings WHERE id = uid) THEN RAISE EXCEPTION 'FAIL 18a: claim failed'; END IF;
  UPDATE public.listings SET owner_id = u2 WHERE id = uid;
  IF (SELECT owner_id FROM public.listings WHERE id = uid) <> u2 THEN RAISE EXCEPTION 'FAIL 18b: transfer failed'; END IF;
  BEGIN
    UPDATE public.listings SET market_id = mia WHERE id = uid;
    RAISE EXCEPTION 'FAIL 18c: privileged market change accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;

  -- 19. boundary enforced for privileged listing writes
  BEGIN
    INSERT INTO public.listings (market_id, category, street_address, city, state, postal_code, slug, location)
      VALUES (dab, 'residential','1 Outside Rd','Daytona Beach','FL','32118','', 'SRID=4326;POINT(-80.13 25.79)');
    RAISE EXCEPTION 'FAIL 19: out-of-boundary listing accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;

  -- 20. categories: mixed-use must be Commercial
  BEGIN
    INSERT INTO public.listings (market_id, category, is_mixed_use, street_address, city, state, postal_code, slug, location)
      VALUES (dab, 'residential', true, '2 Mixed St','Daytona Beach','FL','32118','', 'SRID=4326;POINT(-81.02 29.21)');
    RAISE EXCEPTION 'FAIL 20: residential mixed-use accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;

  -- 21. hierarchy: space needs a building/complex parent in the same market
  BEGIN
    INSERT INTO public.listings (market_id, node_type, category, street_address, city, state, postal_code, slug, location)
      VALUES (dab, 'space', 'commercial', '3 Orphan St','Daytona Beach','FL','32118','', 'SRID=4326;POINT(-81.02 29.21)');
    RAISE EXCEPTION 'FAIL 21a: orphan space accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  SELECT id INTO cid FROM public.listings WHERE market_id = dab AND node_type = 'complex' LIMIT 1;
  BEGIN
    INSERT INTO public.listings (market_id, parent_id, node_type, category, street_address, city, state, postal_code, slug, location)
      VALUES (mia, cid, 'space', 'commercial', '4 Cross St','Miami Beach','FL','33139','', 'SRID=4326;POINT(-80.13 25.79)');
    RAISE EXCEPTION 'FAIL 21b: cross-market parent accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;

  -- 22. lifecycle rules and fictional inventory in both markets
  IF NOT public.listing_is_searchable('active') OR public.listing_is_searchable('expired') OR public.listing_is_searchable('leased')
     OR NOT public.listing_detail_visible('expired') OR NOT public.listing_detail_visible('leased') OR public.listing_detail_visible('draft') THEN
    RAISE EXCEPTION 'FAIL 22a: lifecycle visibility rules'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.listings WHERE market_id = dab AND is_test_inventory AND status = 'active' AND owner_id IS NULL)
     OR NOT EXISTS (SELECT 1 FROM public.listings WHERE market_id = mia AND is_test_inventory AND status = 'active') THEN
    RAISE EXCEPTION 'FAIL 22b: fictional inventory missing'; END IF;

  -- 23. rolling 30-day inactivity is enforced in direct database access
  RESET ROLE;
  INSERT INTO public.session_markets (session_id, user_id, market_id, last_active_at)
    VALUES (gen_random_uuid(), u1, dab, now() - interval '30 days');
  PERFORM set_config('request.jwt.claims', json_build_object('sub',u1,'role','authenticated','session_id',(SELECT session_id FROM public.session_markets WHERE user_id=u1 AND market_id=dab AND last_active_at < now() - interval '29 days' LIMIT 1))::text, true);
  SET LOCAL ROLE authenticated;
  IF public.current_market_id() IS NOT NULL THEN RAISE EXCEPTION 'FAIL 23: expired session retained database access'; END IF;

  -- 24. revoked session loses access even with recent activity and a valid user claim
  RESET ROLE;
  UPDATE public.session_markets SET revoked_at=now(), last_active_at=now() WHERE session_id=s1m;
  PERFORM set_config('request.jwt.claims', json_build_object('sub',u1,'role','authenticated','session_id',s1m)::text, true);
  SET LOCAL ROLE authenticated;
  IF public.current_market_id() IS NOT NULL THEN RAISE EXCEPTION 'FAIL 24: revoked session retained database access'; END IF;

  -- 25. management host is a dedicated non-geographic record with primary/www roles
  RESET ROLE;
  IF NOT EXISTS (SELECT 1 FROM public.markets WHERE slug='flm' AND kind='management' AND boundary IS NULL)
     OR NOT EXISTS (SELECT 1 FROM public.market_domains d JOIN public.markets m ON m.id=d.market_id WHERE m.slug='flm' AND d.hostname='forleasemanager.com' AND d.role='primary')
     OR NOT EXISTS (SELECT 1 FROM public.market_domains d JOIN public.markets m ON m.id=d.market_id WHERE m.slug='flm' AND d.hostname='www.forleasemanager.com' AND d.role='redirect') THEN
    RAISE EXCEPTION 'FAIL 25: management domain configuration'; END IF;

  -- 26. security challenges, grants and audit events are not browser-readable
  SET LOCAL ROLE anon;
  BEGIN SELECT count(*) FROM public.admin_security_grants INTO n; RAISE EXCEPTION 'FAIL 26a: anon reads security grants';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN SELECT count(*) FROM public.admin_security_challenges INTO n; RAISE EXCEPTION 'FAIL 26b: anon reads security challenges';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN SELECT count(*) FROM public.admin_security_events INTO n; RAISE EXCEPTION 'FAIL 26c: anon reads security events';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- 27. Master Admin works in the bound market without a customer membership, but stays market-isolated
  RESET ROLE;
  IF adm IS NULL THEN RAISE EXCEPTION 'FAIL 27a: no Master Admin to test'; END IF;
  IF EXISTS (SELECT 1 FROM public.market_memberships WHERE user_id=adm AND market_id=dab AND revoked_at IS NULL) THEN
    UPDATE public.market_memberships SET revoked_at=now() WHERE user_id=adm; END IF;
  INSERT INTO public.session_markets (session_id, user_id, market_id) VALUES (sa, adm, dab), (sam, adm, mia);
  PERFORM set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated','session_id',sa)::text, true);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.test_records (body) VALUES ('admin dab');
  IF (SELECT count(*) FROM public.test_records) <> 1 THEN RAISE EXCEPTION 'FAIL 27b: Master Admin denied in bound market'; END IF;
  PERFORM set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated','session_id',sam)::text, true);
  IF (SELECT count(*) FROM public.test_records) <> 0 THEN RAISE EXCEPTION 'FAIL 27c: Master Admin crossed markets'; END IF;
  BEGIN INSERT INTO public.test_records (body, market_id) VALUES ('forged', dab); RAISE EXCEPTION 'FAIL 27d: Master Admin forged market';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN NULL; END;
  -- ordinary customer without membership still denied
  RESET ROLE;
  UPDATE public.market_memberships SET revoked_at=now() WHERE user_id=u2;
  PERFORM set_config('request.jwt.claims', json_build_object('sub',u2,'role','authenticated','session_id',s2)::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN INSERT INTO public.test_records (body) VALUES ('no member'); RAISE EXCEPTION 'FAIL 27e: non-member customer wrote';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN NULL; END;

  -- 28-34. Gate 2 atomic Master Admin listing save (admin_save_listing)
  RESET ROLE;
  INSERT INTO public.listings (market_id, owner_id, category, status, title, street_address, city, state, postal_code, slug, location, attributes)
    VALUES (dab, NULL, 'residential', 'draft', 'G2 Original', '9 Gate Two Way', 'Daytona Beach', 'FL', '32118', '', 'SRID=4326;POINT(-81.02 29.21)', '{"keep": 1}')
    RETURNING id, updated_at INTO g2, g2at;
  INSERT INTO public.listing_arrangements (listing_id, market_id, arrangement_type, price_amount, billing_period) VALUES (g2, dab, 'lease', 1000, 'month');
  g2l := jsonb_build_object('title','G2 Edited','description',null,'category','residential','is_mixed_use',false,'property_type','condo',
    'status','active','street_address','9 Gate Two Way','unit','2B','city','Daytona Beach','state','FL','postal_code','32118',
    'lat',29.21,'lng',-81.02,'bedrooms',2,'bathrooms',1,'square_feet',900,'is_featured',false,'expires_at',null,
    'attributes',jsonb_build_object('amenities',jsonb_build_array('Pool')));
  g2a := jsonb_build_array(
    jsonb_build_object('arrangement_type','annual','price_amount',2000,'price_basis','total','billing_period','month','terms','{}'::jsonb,'is_active',true),
    jsonb_build_object('arrangement_type','seasonal','price_amount',4000,'price_basis','total','billing_period','month','terms','{}'::jsonb,'is_active',true));
  g2m := jsonb_build_array(jsonb_build_object('storage_path','https://example.com/a.jpg','caption','Front','is_cover',true));

  -- 28. browsers (authenticated role) cannot call the save function at all
  SET LOCAL ROLE authenticated;
  BEGIN PERFORM public.admin_save_listing(adm, dab, g2, g2at, g2l, g2a, g2m); RAISE EXCEPTION 'FAIL 28: authenticated role executed admin save';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;
  -- 29. non-admin actor rejected
  BEGIN PERFORM public.admin_save_listing(u1, dab, g2, g2at, g2l, g2a, g2m); RAISE EXCEPTION 'FAIL 29: non-admin actor saved a listing';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  -- 30. listing from another market rejected
  BEGIN PERFORM public.admin_save_listing(adm, mia, g2, g2at, g2l, g2a, g2m); RAISE EXCEPTION 'FAIL 30: cross-market admin save accepted';
  EXCEPTION WHEN no_data_found THEN NULL; END;
  -- 31. a bad arrangement rolls back the whole save (no partial listing update)
  BEGIN
    PERFORM public.admin_save_listing(adm, dab, g2, g2at, g2l,
      g2a || jsonb_build_array(jsonb_build_object('arrangement_type','x','price_amount',3,'price_basis','per_sq_ft','billing_period','year')), g2m);
    RAISE EXCEPTION 'FAIL 31a: per-SF residential arrangement accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  IF (SELECT title FROM public.listings WHERE id = g2) <> 'G2 Original'
     OR (SELECT count(*) FROM public.listing_arrangements WHERE listing_id = g2) <> 1
     OR (SELECT count(*) FROM public.listing_media WHERE listing_id = g2) <> 0 THEN RAISE EXCEPTION 'FAIL 31b: partial save left behind'; END IF;
  -- 32. out-of-boundary location rejected, nothing changed
  BEGIN PERFORM public.admin_save_listing(adm, dab, g2, g2at, g2l || '{"lat":25.79,"lng":-80.13}', g2a, g2m); RAISE EXCEPTION 'FAIL 32a: out-of-boundary edit accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  IF (SELECT title FROM public.listings WHERE id = g2) <> 'G2 Original' THEN RAISE EXCEPTION 'FAIL 32b: boundary failure left changes'; END IF;
  -- 33. stale editor copy rejected
  BEGIN PERFORM public.admin_save_listing(adm, dab, g2, '2000-01-01'::timestamptz, g2l, g2a, g2m); RAISE EXCEPTION 'FAIL 33: stale save accepted';
  EXCEPTION WHEN serialization_failure THEN NULL; END;
  -- 34. successful save replaces arrangements and media together; structure and unknown attributes kept
  PERFORM public.admin_save_listing(adm, dab, g2, g2at, g2l, g2a, g2m);
  IF (SELECT title FROM public.listings WHERE id = g2) <> 'G2 Edited' THEN RAISE EXCEPTION 'FAIL 34a: listing not saved'; END IF;
  IF (SELECT count(*) FROM public.listing_arrangements WHERE listing_id = g2) <> 2
     OR (SELECT count(*) FROM public.listing_media WHERE listing_id = g2 AND is_cover) <> 1 THEN RAISE EXCEPTION 'FAIL 34b: arrangements/media not replaced'; END IF;
  IF (SELECT slug FROM public.listings WHERE id = g2) <> '9-gate-two-way-daytona-beach-fl-32118' AND (SELECT slug FROM public.listings WHERE id = g2) NOT LIKE '9-gate-two-way%'
     OR (SELECT market_id FROM public.listings WHERE id = g2) <> dab OR (SELECT owner_id FROM public.listings WHERE id = g2) IS NOT NULL
     THEN RAISE EXCEPTION 'FAIL 34c: structural fields changed'; END IF;
  IF (SELECT attributes->>'keep' FROM public.listings WHERE id = g2) IS DISTINCT FROM '1'
     OR (SELECT published_at FROM public.listings WHERE id = g2) IS NULL THEN RAISE EXCEPTION 'FAIL 34d: attributes/publication not handled'; END IF;

  -- 35. session refresh single-flight records are server-only (no browser role can read or write)
  IF has_table_privilege('anon', 'public.session_refresh_flights', 'SELECT') OR has_table_privilege('authenticated', 'public.session_refresh_flights', 'SELECT')
     OR has_table_privilege('authenticated', 'public.session_refresh_flights', 'INSERT')
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.session_refresh_flights'::regclass)
     THEN RAISE EXCEPTION 'FAIL 35: session_refresh_flights reachable from browsers'; END IF;
  -- 36. a refresh token hash can be claimed only once (single-flight primary key)
  INSERT INTO public.session_refresh_flights (rt_hash) VALUES ('iso-test-hash');
  BEGIN INSERT INTO public.session_refresh_flights (rt_hash) VALUES ('iso-test-hash'); RAISE EXCEPTION 'FAIL 36: duplicate refresh claim accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;

  -- 37. the informational browser id cannot be written by browsers and grants no database access
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.session_markets'::regclass)
     OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='session_markets' AND cmd IN ('UPDATE','ALL','INSERT'))
     THEN RAISE EXCEPTION 'FAIL 37a: browsers can write client_instance_id'; END IF;
  UPDATE public.session_markets SET client_instance_id = gen_random_uuid() WHERE session_id = s1m;
  PERFORM set_config('request.jwt.claims', json_build_object('sub',u1,'role','authenticated','session_id',s1m)::text, true);
  SET LOCAL ROLE authenticated;
  IF public.current_market_id() IS NOT NULL THEN RAISE EXCEPTION 'FAIL 37b: browser id revived a revoked session'; END IF;
  RESET ROLE;

  -- 38. Gate 3B geography helpers are server-only; parent links stay in-market; boundary generation and GeoJSON fallback work
  IF has_function_privilege('authenticated', 'public.admin_generate_market_boundary(uuid)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.admin_set_market_boundary(uuid,jsonb)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.admin_upsert_market_location(uuid,text,text,text,uuid,text,double precision,double precision,jsonb,text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.admin_market_geography(uuid)', 'EXECUTE')
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.market_locations'::regclass)
     THEN RAISE EXCEPTION 'FAIL 38a: geography helpers reachable from browsers'; END IF;
  lid := public.admin_upsert_market_location(dab, 'community', 'Iso Town', 'iso-town', NULL, NULL, -81.02, 29.21,
    '{"type":"Polygon","coordinates":[[[-81.1,29.1],[-80.9,29.1],[-80.9,29.3],[-81.1,29.3],[-81.1,29.1]]]}'::jsonb, 'manual');
  BEGIN PERFORM public.admin_upsert_market_location(mia, 'neighborhood', 'Iso Hood', 'iso-hood', lid, NULL, NULL, NULL, NULL, 'manual');
    RAISE EXCEPTION 'FAIL 38b: cross-market parent accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  -- isolate from live outlines so only the test shape counts
  UPDATE public.markets SET primary_location_boundary = NULL WHERE id = dab;
  UPDATE public.market_locations SET boundary = NULL WHERE market_id = dab AND id <> lid;
  PERFORM public.admin_generate_market_boundary(dab);
  IF NOT (SELECT extensions.ST_Covers(service_area, 'SRID=4326;POINT(-81.02 29.21)'::extensions.geography) FROM public.markets WHERE id = dab)
     OR (SELECT extensions.ST_Covers(service_area, 'SRID=4326;POINT(-81.2 29.21)'::extensions.geography) FROM public.markets WHERE id = dab)
     THEN RAISE EXCEPTION 'FAIL 38c: generated boundary wrong'; END IF;
  BEGIN PERFORM public.admin_set_market_boundary(dab, '{"type":"Point","coordinates":[0,0]}'::jsonb); RAISE EXCEPTION 'FAIL 38d: point boundary accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;

  -- 39. Gate 3B UAT: Primary Location city is one community row; same neighborhood name allowed under different parents;
  --     Primary-only boundaries generate; generated and uploaded boundaries are enforced for listings
  IF has_function_privilege('authenticated', 'public.admin_set_primary_place(uuid,text,text,text,double precision,double precision,integer,jsonb,text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.admin_set_location_outline(uuid,uuid,text,jsonb)', 'EXECUTE')
     THEN RAISE EXCEPTION 'FAIL 39a: new geography helpers reachable from browsers'; END IF;
  PERFORM public.admin_set_primary_place(dab, 'Iso Town', 'iso-place', 'city', -81.02, 29.21, 25, NULL, 'iso-town');
  IF (SELECT count(*) FROM public.market_locations WHERE market_id = dab AND slug = 'iso-town' AND kind = 'community') <> 1
     OR NOT (SELECT is_primary FROM public.market_locations WHERE id = lid)
     THEN RAISE EXCEPTION 'FAIL 39b: Primary Location city duplicated or not marked'; END IF;
  PERFORM public.admin_upsert_market_location(dab, 'community', 'Iso Other', 'iso-other', NULL, NULL, NULL, NULL, NULL, 'manual');
  PERFORM public.admin_upsert_market_location(dab, 'neighborhood', 'Downtown', 'downtown', lid, NULL, NULL, NULL, NULL, 'manual');
  PERFORM public.admin_upsert_market_location(dab, 'neighborhood', 'Downtown', 'downtown',
    (SELECT id FROM public.market_locations WHERE market_id = dab AND slug = 'iso-other'), NULL, NULL, NULL, NULL, 'manual');
  IF (SELECT count(*) FROM public.market_locations WHERE market_id = dab AND kind = 'neighborhood' AND slug = 'downtown'
      AND parent_id IN (lid, (SELECT id FROM public.market_locations WHERE market_id = dab AND slug = 'iso-other'))) <> 2
     THEN RAISE EXCEPTION 'FAIL 39c: same neighborhood name under two parents rejected'; END IF;
  UPDATE public.market_locations SET include_in_boundary = false WHERE market_id = dab AND kind = 'community';
  UPDATE public.market_locations SET boundary = NULL WHERE market_id = dab AND kind = 'community' AND NOT is_primary;
  PERFORM public.admin_set_primary_place(dab, 'Iso Town', 'iso-place', 'city', -81.02, 29.21, 25,
    '{"type":"Polygon","coordinates":[[[-81.1,29.1],[-80.9,29.1],[-80.9,29.3],[-81.1,29.3],[-81.1,29.1]]]}'::jsonb, 'iso-town');
  UPDATE public.market_locations SET boundary = NULL WHERE market_id = dab;
  IF public.admin_generate_market_boundary(dab) <> 1 THEN RAISE EXCEPTION 'FAIL 39d: Primary-only boundary not generated'; END IF;
  INSERT INTO public.listings (market_id, category, street_address, city, state, postal_code, slug, location)
    VALUES (dab, 'residential', '39 Inside St', 'Daytona Beach', 'FL', '32118', '', 'SRID=4326;POINT(-81.0 29.2)');
  BEGIN
    INSERT INTO public.listings (market_id, category, street_address, city, state, postal_code, slug, location)
      VALUES (dab, 'residential', '39 Outside St', 'Deland', 'FL', '32720', '', 'SRID=4326;POINT(-81.3 29.03)');
    RAISE EXCEPTION 'FAIL 39e: listing outside generated boundary accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  PERFORM public.admin_set_market_boundary(dab, '{"type":"Polygon","coordinates":[[[-81.4,29.0],[-81.2,29.0],[-81.2,29.1],[-81.4,29.1],[-81.4,29.0]]]}'::jsonb);
  INSERT INTO public.listings (market_id, category, street_address, city, state, postal_code, slug, location)
    VALUES (dab, 'residential', '39 Upload St', 'Deland', 'FL', '32720', '', 'SRID=4326;POINT(-81.3 29.03)');
  BEGIN
    INSERT INTO public.listings (market_id, category, street_address, city, state, postal_code, slug, location)
      VALUES (dab, 'residential', '39 Old St', 'Daytona Beach', 'FL', '32118', '', 'SRID=4326;POINT(-81.0 29.2)');
    RAISE EXCEPTION 'FAIL 39f: listing outside uploaded boundary accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;

  -- 40. domain verification state is server-only and limited to Provisioned/Unprovisioned
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.market_domains'::regclass)
     OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='market_domains')
     THEN RAISE EXCEPTION 'FAIL 40a: domain verification reachable from browsers'; END IF;
  BEGIN UPDATE public.market_domains SET verification_status = 'verified' WHERE market_id = dab; RAISE EXCEPTION 'FAIL 40b: unknown verification status accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;

  -- 41. Gate 3C/3D marketing, consent, network and directory tables are server-only
  IF EXISTS (SELECT 1 FROM pg_class WHERE oid IN ('public.network_settings'::regclass, 'public.directory_hosts'::regclass,
      'public.marketing_subscribers'::regclass, 'public.marketing_subscriptions'::regclass,
      'public.marketing_consent_events'::regclass, 'public.mailerlite_webhook_events'::regclass) AND NOT relrowsecurity)
     OR has_table_privilege('anon', 'public.marketing_subscribers', 'SELECT')
     OR has_table_privilege('authenticated', 'public.marketing_subscriptions', 'SELECT')
     OR has_table_privilege('authenticated', 'public.network_settings', 'SELECT')
     OR has_table_privilege('anon', 'public.directory_hosts', 'SELECT')
     THEN RAISE EXCEPTION 'FAIL 41: Gate 3C/3D private tables reachable from browsers'; END IF;

  -- 42. FLIF is a directory host only, never a marketplace or market-domain record
  IF (SELECT count(*) FROM public.directory_hosts WHERE hostname IN ('forleaseinflorida.com','www.forleaseinflorida.com')) <> 2
     OR EXISTS (SELECT 1 FROM public.markets WHERE slug ILIKE '%florida%' OR display_name = 'For Lease In Florida')
     OR EXISTS (SELECT 1 FROM public.market_domains WHERE hostname IN ('forleaseinflorida.com','www.forleaseinflorida.com'))
     THEN RAISE EXCEPTION 'FAIL 42: FLIF marketplace records or incorrect directory hosts'; END IF;

  -- 43. Brevard www is backfilled as an Unprovisioned redirect; regional statuses stay Prelaunch
  IF NOT EXISTS (SELECT 1 FROM public.market_domains d JOIN public.markets m ON m.id=d.market_id
      WHERE m.slug='brevardforlease' AND d.hostname='www.brevardforlease.com' AND d.role='redirect' AND d.verification_status='unprovisioned')
     OR (SELECT count(*) FROM public.markets WHERE slug IN ('dab','mia') AND status='prelaunch') <> 2
     THEN RAISE EXCEPTION 'FAIL 43: Brevard www or regional Prelaunch statuses changed'; END IF;

  -- 44. normalized subscriber identity is unique and pending confirmation is not active
  INSERT INTO public.marketing_subscribers (email, normalized_email, provider_status)
    VALUES ('ISO-Gate3CD@example.com', 'iso-gate3cd@example.com', 'unconfirmed') RETURNING id INTO uid;
  BEGIN INSERT INTO public.marketing_subscribers (email, normalized_email) VALUES ('other@example.com', 'iso-gate3cd@example.com');
    RAISE EXCEPTION 'FAIL 44a: duplicate normalized subscriber accepted'; EXCEPTION WHEN unique_violation THEN NULL; END;
  INSERT INTO public.marketing_subscriptions (subscriber_id, market_id, group_id, source, status, consented_at)
    VALUES (uid, dab, 'iso-group', 'registration', 'unconfirmed', now());
  IF (SELECT status FROM public.marketing_subscriptions WHERE subscriber_id=uid) <> 'unconfirmed'
     OR (SELECT confirmed_at FROM public.marketing_subscriptions WHERE subscriber_id=uid) IS NOT NULL
     THEN RAISE EXCEPTION 'FAIL 44b: pending subscription treated as confirmed'; END IF;

  -- 45. regional group removal does not alter global subscriber state; global unsubscribe is separate
  UPDATE public.marketing_subscriptions SET status='unsubscribed', unsubscribed_at=now() WHERE subscriber_id=uid;
  IF (SELECT provider_status FROM public.marketing_subscribers WHERE id=uid) <> 'unconfirmed'
     THEN RAISE EXCEPTION 'FAIL 45a: regional removal changed global state'; END IF;
  UPDATE public.marketing_subscribers SET provider_status='unsubscribed' WHERE id=uid;
  INSERT INTO public.marketing_consent_events (subscriber_id, market_id, group_id, source, action)
    VALUES (uid, dab, 'iso-group', 'mailerlite_webhook', 'unsubscribed');
  IF (SELECT count(*) FROM public.marketing_consent_events WHERE subscriber_id=uid AND action='unsubscribed') <> 1
     THEN RAISE EXCEPTION 'FAIL 45b: global unsubscribe history missing'; END IF;

  -- 46. identical signed webhook deliveries have a permanent deduplication key
  INSERT INTO public.mailerlite_webhook_events (event_key, event_type, processed_at) VALUES ('iso-webhook-hash', 'subscriber.active', now());
  BEGIN INSERT INTO public.mailerlite_webhook_events (event_key, event_type) VALUES ('iso-webhook-hash', 'subscriber.active');
    RAISE EXCEPTION 'FAIL 46: duplicate webhook event accepted'; EXCEPTION WHEN unique_violation THEN NULL; END;

  -- 47-50. Webhook reconciliation (apply_mailerlite_subscriber_state): server-only, idempotent, ordered, source- and opt-out-preserving
  DECLARE
    fn text := 'public.apply_mailerlite_subscriber_state(text,text,text,text[],text[],text[],boolean,timestamptz,timestamptz,timestamptz,timestamptz)';
    gid text := (SELECT mailerlite_group_id FROM public.markets WHERE id = dab);
    em text := 'iso-reconcile@example.com'; sid uuid; res text;
    t0 timestamptz := now() - interval '10 minutes';
  BEGIN
    -- 47. the routine is not callable from browsers and the durable payload column exists
    IF has_function_privilege('anon', fn, 'EXECUTE') OR has_function_privilege('authenticated', fn, 'EXECUTE')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='mailerlite_webhook_events' AND column_name='payload')
       THEN RAISE EXCEPTION 'FAIL 47: webhook reconciliation reachable from browsers or payload not stored'; END IF;
    IF gid IS NULL THEN gid := 'iso-ml-group'; UPDATE public.markets SET mailerlite_group_id = gid WHERE id = dab; END IF;

    -- 48. repeated and equivalent applications never duplicate consent history, and never change the original source
    IF public.apply_mailerlite_subscriber_state(em, NULL, 'active', ARRAY[gid], '{}', '{}', false, t0, t0, NULL, NULL) <> 'unknown'
       THEN RAISE EXCEPTION 'FAIL 48a: unknown subscriber created without a creating event'; END IF;
    PERFORM public.apply_mailerlite_subscriber_state(em, 'p1', 'unconfirmed', ARRAY[gid, 'unmapped-group'], ARRAY[gid], '{}', true, t0, t0, NULL, NULL);
    PERFORM public.apply_mailerlite_subscriber_state(em, 'p1', 'unconfirmed', ARRAY[gid, 'unmapped-group'], ARRAY[gid], '{}', true, t0, t0, NULL, NULL);
    SELECT id INTO sid FROM public.marketing_subscribers WHERE normalized_email = em;
    IF (SELECT count(*) FROM public.marketing_subscriptions WHERE subscriber_id = sid) <> 1
       OR (SELECT count(*) FROM public.marketing_consent_events WHERE subscriber_id = sid AND action = 'opt_in') <> 1
       THEN RAISE EXCEPTION 'FAIL 48b: duplicate subscription or consent from a repeated event'; END IF;
    UPDATE public.marketing_subscriptions SET source = 'flif' WHERE subscriber_id = sid;
    PERFORM public.apply_mailerlite_subscriber_state(em, 'p1', 'active', ARRAY[gid], '{}', '{}', true, t0 + interval '1 minute', t0 + interval '1 minute', t0 + interval '1 minute', NULL);
    PERFORM public.apply_mailerlite_subscriber_state(em, 'p1', 'active', ARRAY[gid], ARRAY[gid], '{}', true, t0 + interval '1 minute', t0 + interval '2 minutes', t0 + interval '1 minute', NULL);
    PERFORM public.apply_mailerlite_subscriber_state(em, 'p1', 'active', ARRAY[gid], '{}', '{}', false, t0 + interval '1 minute', t0 + interval '3 minutes', t0 + interval '1 minute', NULL);
    IF (SELECT count(*) FROM public.marketing_consent_events WHERE subscriber_id = sid AND action = 'confirmed') <> 1
       OR (SELECT source || '/' || status FROM public.marketing_subscriptions WHERE subscriber_id = sid) <> 'flif/active'
       OR (SELECT confirmed_at FROM public.marketing_subscriptions WHERE subscriber_id = sid) <> t0 + interval '1 minute'
       THEN RAISE EXCEPTION 'FAIL 48c: duplicate confirmation, lost source or wrong confirmation time'; END IF;

    -- 49. an older provider state, or an earlier read when provider times tie or are missing, never overwrites a newer one
    res := public.apply_mailerlite_subscriber_state(em, 'p1', 'unconfirmed', ARRAY[gid], '{}', '{}', false, t0, now(), NULL, NULL);
    IF res <> 'stale' THEN RAISE EXCEPTION 'FAIL 49a: older provider state applied (%)', res; END IF;
    res := public.apply_mailerlite_subscriber_state(em, 'p1', 'unsubscribed', '{}', '{}', '{}', false, t0 + interval '1 minute', t0 + interval '2 minutes', NULL, NULL);
    IF res <> 'stale' THEN RAISE EXCEPTION 'FAIL 49b: earlier read applied over a later one (%)', res; END IF;
    res := public.apply_mailerlite_subscriber_state(em, 'p1', 'unsubscribed', '{}', '{}', '{}', false, NULL, t0 + interval '2 minutes', NULL, NULL);
    IF res <> 'stale' THEN RAISE EXCEPTION 'FAIL 49c: untimed earlier read applied (%)', res; END IF;
    IF (SELECT provider_status FROM public.marketing_subscribers WHERE id = sid) <> 'active'
       OR (SELECT status FROM public.marketing_subscriptions WHERE subscriber_id = sid) <> 'active'
       OR (SELECT count(*) FROM public.marketing_consent_events WHERE subscriber_id = sid) <> 2
       THEN RAISE EXCEPTION 'FAIL 49d: stale state changed records'; END IF;

    -- 50. explicit group removal is recorded once, survives later confirmations, and only an explicit re-add reactivates it
    PERFORM public.apply_mailerlite_subscriber_state(em, 'p1', 'active', '{}', '{}', ARRAY[gid], false, t0 + interval '4 minutes', t0 + interval '4 minutes', NULL, NULL);
    PERFORM public.apply_mailerlite_subscriber_state(em, 'p1', 'active', '{}', '{}', ARRAY[gid], false, t0 + interval '4 minutes', t0 + interval '5 minutes', NULL, NULL);
    IF (SELECT status FROM public.marketing_subscriptions WHERE subscriber_id = sid) <> 'unsubscribed'
       OR (SELECT count(*) FROM public.marketing_consent_events WHERE subscriber_id = sid AND action = 'opt_out') <> 1
       OR (SELECT provider_status FROM public.marketing_subscribers WHERE id = sid) <> 'active'
       THEN RAISE EXCEPTION 'FAIL 50a: group removal missing, duplicated or changed global status'; END IF;
    PERFORM public.apply_mailerlite_subscriber_state(em, 'p1', 'active', ARRAY[gid], '{}', '{}', false, t0 + interval '6 minutes', t0 + interval '6 minutes', NULL, NULL);
    IF (SELECT status FROM public.marketing_subscriptions WHERE subscriber_id = sid) <> 'unsubscribed'
       THEN RAISE EXCEPTION 'FAIL 50b: explicitly removed group reactivated by reconciliation'; END IF;
    PERFORM public.apply_mailerlite_subscriber_state(em, 'p1', 'active', ARRAY[gid], ARRAY[gid], '{}', false, t0 + interval '7 minutes', t0 + interval '7 minutes', NULL, NULL);
    IF (SELECT source || '/' || status FROM public.marketing_subscriptions WHERE subscriber_id = sid) <> 'flif/active'
       THEN RAISE EXCEPTION 'FAIL 50c: explicit re-add not applied or source changed'; END IF;
    PERFORM public.apply_mailerlite_subscriber_state(em, 'p1', 'unsubscribed', '{}', '{}', '{}', false, t0 + interval '8 minutes', t0 + interval '8 minutes', NULL, t0 + interval '8 minutes');
    PERFORM public.apply_mailerlite_subscriber_state(em, 'p1', 'unsubscribed', '{}', '{}', '{}', false, t0 + interval '8 minutes', t0 + interval '9 minutes', NULL, t0 + interval '8 minutes');
    IF (SELECT provider_status FROM public.marketing_subscribers WHERE id = sid) <> 'unsubscribed'
       OR (SELECT count(*) FROM public.marketing_consent_events WHERE subscriber_id = sid AND action = 'unsubscribed') <> 1
       THEN RAISE EXCEPTION 'FAIL 50d: global unsubscribe missing or duplicated'; END IF;
  END;

  RAISE EXCEPTION 'ALL 50 CHECKS PASSED (rolled back, no data kept)';
END $suite$;
