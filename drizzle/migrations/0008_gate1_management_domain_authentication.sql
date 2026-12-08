CREATE TYPE public.market_kind AS ENUM ('regional', 'management');

ALTER TABLE public.markets
  ADD COLUMN kind public.market_kind NOT NULL DEFAULT 'regional';

ALTER TABLE public.session_markets
  ADD COLUMN last_active_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN revoked_at timestamptz;

CREATE INDEX session_markets_activity_idx
  ON public.session_markets (user_id, market_id, last_active_at)
  WHERE revoked_at IS NULL;

CREATE OR REPLACE FUNCTION public.current_market_id()
RETURNS uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT sm.market_id FROM public.session_markets sm
  WHERE sm.session_id = nullif(auth.jwt()->>'session_id','')::uuid
    AND sm.user_id = auth.uid()
    AND sm.revoked_at IS NULL
    AND sm.last_active_at > now() - interval '30 days'
$$;

INSERT INTO public.markets (
  id, slug, display_name, kind, brand_color, status,
  email_from_name, email_from_address, seo_title, seo_description
) VALUES (
  '00000000-0000-0000-0000-0000000000f1', 'flm', 'For Lease Manager', 'management', '#1f2937', 'live',
  'For Lease Manager', 'no-reply@forleasemanager.com',
  'For Lease Manager', 'Master Admin access and the regional marketplace directory.'
);

INSERT INTO public.market_domains (hostname, market_id, role) VALUES
  ('forleasemanager.com', '00000000-0000-0000-0000-0000000000f1', 'primary'),
  ('www.forleasemanager.com', '00000000-0000-0000-0000-0000000000f1', 'redirect');

CREATE TABLE public.admin_passkeys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email text NOT NULL,
  rp_id text NOT NULL,
  credential_id text NOT NULL,
  public_key text NOT NULL,
  counter bigint NOT NULL DEFAULT 0,
  transports text[] NOT NULL DEFAULT '{}',
  device_name text NOT NULL DEFAULT 'Passkey',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  UNIQUE (rp_id, credential_id)
);
GRANT ALL ON public.admin_passkeys TO service_role;
ALTER TABLE public.admin_passkeys ENABLE ROW LEVEL SECURITY;
CREATE INDEX admin_passkeys_user_host_idx ON public.admin_passkeys (user_id, rp_id);

CREATE TABLE public.admin_security_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  rp_id text NOT NULL,
  action text NOT NULL,
  resource_id text,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_security_grants TO service_role;
ALTER TABLE public.admin_security_grants ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.admin_webauthn_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email text NOT NULL,
  rp_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('authentication', 'registration')),
  challenge text NOT NULL,
  security_grant_id uuid REFERENCES public.admin_security_grants(id),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_webauthn_challenges TO service_role;
ALTER TABLE public.admin_webauthn_challenges ENABLE ROW LEVEL SECURITY;
CREATE INDEX admin_webauthn_challenges_expiry_idx ON public.admin_webauthn_challenges (expires_at) WHERE used_at IS NULL;

CREATE TABLE public.admin_login_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  rp_id text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_login_grants TO service_role;
ALTER TABLE public.admin_login_grants ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.admin_security_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  rp_id text NOT NULL,
  action text NOT NULL CHECK (action IN ('passkey_enroll', 'passkey_remove')),
  resource_id text,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  resend_count integer NOT NULL DEFAULT 0,
  last_sent_at timestamptz NOT NULL DEFAULT now(),
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_security_challenges TO service_role;
ALTER TABLE public.admin_security_challenges ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.admin_security_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  rp_id text NOT NULL,
  event_type text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_security_events TO service_role;
ALTER TABLE public.admin_security_events ENABLE ROW LEVEL SECURITY;
