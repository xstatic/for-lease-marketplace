ALTER TABLE public.mailerlite_webhook_events ADD COLUMN payload jsonb;
COMMENT ON COLUMN public.mailerlite_webhook_events.payload IS 'Authenticated webhook body, stored before acknowledgment so processing and replay never depend on the original request.';

ALTER TABLE public.marketing_subscribers
  ADD COLUMN provider_updated_at timestamptz,
  ADD COLUMN provider_observed_at timestamptz;
COMMENT ON COLUMN public.marketing_subscribers.provider_updated_at IS 'Provider-side last change time of the state last applied by reconciliation.';
COMMENT ON COLUMN public.marketing_subscribers.provider_observed_at IS 'When the provider state last applied by reconciliation was read.';

CREATE FUNCTION public.apply_mailerlite_subscriber_state(
  _email text, _provider_id text, _status text, _group_ids text[], _added text[], _removed text[], _create boolean,
  _provider_updated_at timestamptz, _observed_at timestamptz, _confirmed_at timestamptz, _unsubscribed_at timestamptz)
RETURNS text LANGUAGE plpgsql SET search_path = public AS $fn$
DECLARE
  s public.marketing_subscribers%ROWTYPE;
  r public.marketing_subscriptions%ROWTYPE;
  g record;
  norm text := lower(btrim(_email));
  ts timestamptz := clock_timestamp();
  pending boolean := _status IN ('active','unconfirmed');
  act text := CASE _status WHEN 'active' THEN 'confirmed' WHEN 'unconfirmed' THEN 'opt_in' WHEN 'unsubscribed' THEN 'unsubscribed'
                           WHEN 'bounced' THEN 'bounced' WHEN 'junk' THEN 'spam_reported' ELSE 'deleted' END;
  act_at timestamptz;
BEGIN
  IF _status NOT IN ('unconfirmed','active','unsubscribed','bounced','junk','deleted') OR _observed_at IS NULL OR norm = '' THEN
    RAISE EXCEPTION 'Invalid subscriber state' USING ERRCODE = '22023';
  END IF;
  act_at := CASE WHEN _status = 'active' THEN coalesce(_confirmed_at, ts) WHEN _status = 'unsubscribed' THEN coalesce(_unsubscribed_at, ts) ELSE ts END;

  -- The subscriber row lock serializes every concurrent application for the same person.
  SELECT * INTO s FROM public.marketing_subscribers WHERE normalized_email = norm FOR UPDATE;
  IF NOT FOUND THEN
    IF NOT (coalesce(_create, false) AND pending) THEN RETURN 'unknown'; END IF;
    INSERT INTO public.marketing_subscribers (email, normalized_email, provider_status) VALUES (btrim(_email), norm, _status)
      ON CONFLICT (normalized_email) DO NOTHING;
    SELECT * INTO s FROM public.marketing_subscribers WHERE normalized_email = norm FOR UPDATE;
  END IF;

  -- Ordering: a state the provider changed earlier, or one read earlier when provider times tie or are missing, never wins.
  IF s.provider_observed_at IS NOT NULL THEN
    IF _provider_updated_at IS NOT NULL AND s.provider_updated_at IS NOT NULL AND _provider_updated_at <> s.provider_updated_at THEN
      IF _provider_updated_at < s.provider_updated_at THEN RETURN 'stale'; END IF;
    ELSIF _observed_at < s.provider_observed_at THEN
      RETURN 'stale';
    END IF;
  END IF;

  UPDATE public.marketing_subscribers SET
    provider_subscriber_id = coalesce(_provider_id, provider_subscriber_id), provider_status = _status,
    sync_status = 'synced', sync_error = NULL, last_synced_at = ts, updated_at = ts,
    provider_updated_at = coalesce(_provider_updated_at, provider_updated_at), provider_observed_at = _observed_at
  WHERE id = s.id;

  FOR r IN SELECT * FROM public.marketing_subscriptions WHERE subscriber_id = s.id ORDER BY id FOR UPDATE LOOP
    IF pending THEN
      IF r.group_id = ANY(coalesce(_group_ids, '{}')) THEN
        -- A group the person explicitly removed is reactivated only by an explicit provider "added to group" event.
        CONTINUE WHEN r.status = 'unsubscribed' AND NOT (r.group_id = ANY(coalesce(_added, '{}')));
        IF r.status <> _status THEN
          UPDATE public.marketing_subscriptions SET status = _status,
            confirmed_at = CASE WHEN _status = 'active' THEN act_at END, unsubscribed_at = NULL,
            sync_status = 'synced', sync_error = NULL, last_synced_at = ts, updated_at = ts WHERE id = r.id;
          INSERT INTO public.marketing_consent_events (subscriber_id, market_id, group_id, source, action, occurred_at)
            VALUES (s.id, r.market_id, r.group_id, 'mailerlite_webhook', act, act_at);
        ELSIF r.sync_status <> 'synced' THEN
          UPDATE public.marketing_subscriptions SET sync_status = 'synced', sync_error = NULL, last_synced_at = ts, updated_at = ts WHERE id = r.id;
        END IF;
      ELSIF r.group_id = ANY(coalesce(_removed, '{}')) AND r.status <> 'unsubscribed' THEN
        UPDATE public.marketing_subscriptions SET status = 'unsubscribed', unsubscribed_at = ts,
          sync_status = 'synced', sync_error = NULL, last_synced_at = ts, updated_at = ts WHERE id = r.id;
        INSERT INTO public.marketing_consent_events (subscriber_id, market_id, group_id, source, action, occurred_at)
          VALUES (s.id, r.market_id, r.group_id, 'mailerlite_webhook', 'opt_out', ts);
      END IF;
    ELSIF r.status <> _status THEN
      UPDATE public.marketing_subscriptions SET status = _status, confirmed_at = NULL,
        unsubscribed_at = CASE WHEN _status = 'unsubscribed' THEN act_at ELSE r.unsubscribed_at END,
        sync_status = 'synced', sync_error = NULL, last_synced_at = ts, updated_at = ts WHERE id = r.id;
      INSERT INTO public.marketing_consent_events (subscriber_id, market_id, group_id, source, action, occurred_at)
        VALUES (s.id, r.market_id, r.group_id, 'mailerlite_webhook', act, act_at);
    END IF;
  END LOOP;

  IF pending THEN
    FOR g IN
      SELECT DISTINCT ON (x.gid) x.gid, m.id AS market_id
      FROM unnest(coalesce(_group_ids, '{}')) AS x(gid)
      LEFT JOIN public.markets m ON m.mailerlite_group_id = x.gid
      WHERE (m.id IS NOT NULL OR x.gid = (SELECT statewide_mailerlite_group_id FROM public.network_settings WHERE id))
        AND NOT EXISTS (SELECT 1 FROM public.marketing_subscriptions e WHERE e.subscriber_id = s.id AND e.group_id = x.gid)
      ORDER BY x.gid, m.id
    LOOP
      INSERT INTO public.marketing_subscriptions (subscriber_id, market_id, group_id, source, status, consented_at, confirmed_at, sync_status, last_synced_at)
        VALUES (s.id, g.market_id, g.gid, 'mailerlite_webhook', _status, ts, CASE WHEN _status = 'active' THEN act_at END, 'synced', ts);
      INSERT INTO public.marketing_consent_events (subscriber_id, market_id, group_id, source, action, occurred_at)
        VALUES (s.id, g.market_id, g.gid, 'mailerlite_webhook', act, act_at);
    END LOOP;
  END IF;
  RETURN 'applied';
END $fn$;

REVOKE ALL ON FUNCTION public.apply_mailerlite_subscriber_state(text, text, text, text[], text[], text[], boolean, timestamptz, timestamptz, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_mailerlite_subscriber_state(text, text, text, text[], text[], text[], boolean, timestamptz, timestamptz, timestamptz, timestamptz) TO service_role;