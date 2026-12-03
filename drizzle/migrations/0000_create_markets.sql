CREATE TABLE public.markets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  display_name text NOT NULL,
  brand_color text NOT NULL DEFAULT '#1f2937',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.market_domains (
  hostname text PRIMARY KEY CHECK (hostname = lower(hostname)),
  market_id uuid NOT NULL REFERENCES public.markets(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX market_domains_market_id_idx ON public.market_domains (market_id);
GRANT ALL ON public.markets, public.market_domains TO service_role;
ALTER TABLE public.markets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_domains ENABLE ROW LEVEL SECURITY;

INSERT INTO public.markets (id, slug, display_name, brand_color) VALUES
  ('00000000-0000-0000-0000-0000000000d1', 'dab', 'Daytona Beach For Lease', '#0e7490'),
  ('00000000-0000-0000-0000-0000000000a1', 'mia', 'Miami Beach For Lease', '#be185d'),
  ('00000000-0000-0000-0000-0000000000c1', 'poc', 'POC Test Market', '#4d7c0f');
INSERT INTO public.market_domains (hostname, market_id) VALUES
  ('daytonabeachforlease.com', '00000000-0000-0000-0000-0000000000d1'),
  ('www.daytonabeachforlease.com', '00000000-0000-0000-0000-0000000000d1'),
  ('miamibeachforlease.com', '00000000-0000-0000-0000-0000000000a1'),
  ('www.miamibeachforlease.com', '00000000-0000-0000-0000-0000000000a1'),
  ('poc.daytonabeachforlease.com', '00000000-0000-0000-0000-0000000000c1');