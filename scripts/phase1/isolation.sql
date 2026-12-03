-- Phase 1 permanent isolation suite.
-- One DO block that always ends by raising: "ALL 10 CHECKS PASSED" (or "FAIL n: ...").
-- Raising rolls everything back, so the suite leaves no data. Run it with a privileged
-- SQL session that may SET ROLE authenticated (the project's database SQL tool).
DO $suite$
DECLARE
  dab uuid := (SELECT id FROM public.markets WHERE slug='dab');
  mia uuid := (SELECT id FROM public.markets WHERE slug='mia');
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  s1 uuid := gen_random_uuid(); s2 uuid := gen_random_uuid(); s1m uuid := gen_random_uuid();
  n int;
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
  BEGIN IF (SELECT count(*) FROM public.market_local_areas) > 0 OR (SELECT count(*) FROM public.market_domains) > 0 THEN RAISE EXCEPTION 'FAIL 7b: market config readable'; END IF;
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

  RAISE EXCEPTION 'ALL 10 CHECKS PASSED (rolled back, no data kept)';
END $suite$;
