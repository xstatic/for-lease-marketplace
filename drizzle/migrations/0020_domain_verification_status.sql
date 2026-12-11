ALTER TABLE public.market_domains
  ADD COLUMN IF NOT EXISTS verification_status text NOT NULL DEFAULT 'unprovisioned' CHECK (verification_status IN ('provisioned','unprovisioned')),
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS verification_error text;