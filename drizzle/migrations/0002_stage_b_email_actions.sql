ALTER TABLE public.markets ADD COLUMN email_from text;
UPDATE public.markets SET email_from = 'Daytona Beach For Lease <no-reply@mail.daytonabeachforlease.com>' WHERE slug = 'dab';
UPDATE public.markets SET email_from = 'Miami Beach For Lease <no-reply@mail.miamibeachforlease.com>' WHERE slug = 'mia';

CREATE TABLE public.email_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('signup','recovery','join')),
  market_id uuid NOT NULL REFERENCES public.markets(id) ON DELETE CASCADE,
  user_id uuid,
  email text NOT NULL,
  token_hash text,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '1 hour',
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.email_actions TO service_role;
ALTER TABLE public.email_actions ENABLE ROW LEVEL SECURITY;