ALTER TABLE public.markets
  ADD COLUMN coming_soon_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN maintenance_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN maintenance_message text,
  ADD COLUMN maintenance_estimated_restore timestamptz,
  ADD COLUMN mailerlite_group_id text;

CREATE TABLE public.network_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  coming_soon_headline text NOT NULL DEFAULT 'A new rental marketplace is coming to {market}.',
  coming_soon_description text NOT NULL DEFAULT 'Be the first to know when {market} launches. Sign up for launch updates and local rental news.',
  coming_soon_image_url text,
  statewide_mailerlite_group_id text,
  network_maintenance_enabled boolean NOT NULL DEFAULT false,
  maintenance_message text,
  maintenance_estimated_restore timestamptz,
  mailerlite_webhook_id text,
  mailerlite_webhook_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.network_settings TO service_role;
ALTER TABLE public.network_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.network_settings (id, statewide_mailerlite_group_id)
VALUES (true, '206600150045426821');

CREATE TABLE public.directory_hosts (
  hostname text PRIMARY KEY,
  role public.domain_role NOT NULL,
  redirect_to_host text
);
GRANT ALL ON public.directory_hosts TO service_role;
ALTER TABLE public.directory_hosts ENABLE ROW LEVEL SECURITY;
INSERT INTO public.directory_hosts (hostname, role, redirect_to_host) VALUES
  ('forleaseinflorida.com', 'primary', NULL),
  ('www.forleaseinflorida.com', 'redirect', 'forleaseinflorida.com');

CREATE TABLE public.marketing_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  normalized_email text NOT NULL,
  user_id uuid,
  provider_subscriber_id text,
  provider_status text NOT NULL DEFAULT 'unconfirmed' CHECK (provider_status IN ('unconfirmed','active','unsubscribed','bounced','junk','deleted')),
  sync_status text NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending','synced','failed')),
  sync_error text,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX marketing_subscribers_normalized_email ON public.marketing_subscribers (normalized_email);
CREATE INDEX marketing_subscribers_user ON public.marketing_subscribers (user_id);
GRANT ALL ON public.marketing_subscribers TO service_role;
ALTER TABLE public.marketing_subscribers ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.marketing_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscriber_id uuid NOT NULL REFERENCES public.marketing_subscribers(id) ON DELETE CASCADE,
  market_id uuid REFERENCES public.markets(id) ON DELETE CASCADE,
  group_id text NOT NULL,
  source text NOT NULL CHECK (source IN ('coming_soon','flif','registration','account_preferences','mailerlite_webhook')),
  status text NOT NULL DEFAULT 'unconfirmed' CHECK (status IN ('unconfirmed','active','unsubscribed','bounced','junk','deleted')),
  consented_at timestamptz,
  confirmed_at timestamptz,
  unsubscribed_at timestamptz,
  sync_status text NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending','synced','failed')),
  sync_error text,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subscriber_id, group_id)
);
CREATE INDEX marketing_subscriptions_market ON public.marketing_subscriptions (market_id);
CREATE INDEX marketing_subscriptions_group ON public.marketing_subscriptions (group_id);
GRANT ALL ON public.marketing_subscriptions TO service_role;
ALTER TABLE public.marketing_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.marketing_consent_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscriber_id uuid NOT NULL REFERENCES public.marketing_subscribers(id) ON DELETE CASCADE,
  market_id uuid REFERENCES public.markets(id) ON DELETE CASCADE,
  group_id text NOT NULL,
  source text NOT NULL,
  action text NOT NULL CHECK (action IN ('opt_in','opt_out','confirmed','unsubscribed','bounced','spam_reported','deleted')),
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX marketing_consent_events_subscriber ON public.marketing_consent_events (subscriber_id, occurred_at);
GRANT ALL ON public.marketing_consent_events TO service_role;
ALTER TABLE public.marketing_consent_events ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.mailerlite_webhook_events (
  event_key text PRIMARY KEY,
  event_type text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  error text
);
GRANT ALL ON public.mailerlite_webhook_events TO service_role;
ALTER TABLE public.mailerlite_webhook_events ENABLE ROW LEVEL SECURITY;

UPDATE public.markets SET mailerlite_group_id = CASE slug
  WHEN 'dab' THEN '206600100154181121'
  WHEN 'mia' THEN '206600117593048465'
  WHEN 'brevardforlease' THEN '206600129359120191'
  ELSE mailerlite_group_id END
WHERE slug IN ('dab','mia','brevardforlease');

INSERT INTO public.market_domains (market_id, hostname, role, verification_status)
SELECT id, 'www.brevardforlease.com', 'redirect', 'unprovisioned'
FROM public.markets WHERE slug = 'brevardforlease'
ON CONFLICT (hostname) DO NOTHING;

COMMENT ON COLUMN public.markets.coming_soon_enabled IS 'Controls the shared Coming Soon template while draft or prelaunch.';
COMMENT ON TABLE public.directory_hosts IS 'Dedicated non-marketplace directory hosts; FLIF has no market, membership, boundary or inventory.';
COMMENT ON TABLE public.marketing_subscribers IS 'Server-only shared MailerLite identity and synchronization state.';
COMMENT ON TABLE public.marketing_subscriptions IS 'Server-only per-group consent, confirmation and synchronization state.';