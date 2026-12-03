CREATE TYPE public.market_status AS ENUM ('draft','prelaunch','live','suspended','archived');
ALTER TABLE public.markets ADD COLUMN status public.market_status NOT NULL DEFAULT 'draft';
ALTER TABLE public.markets ADD COLUMN email_from_name text;
ALTER TABLE public.markets ADD COLUMN email_from_address text;
UPDATE public.markets SET status = 'prelaunch' WHERE slug IN ('dab','mia');
UPDATE public.markets SET email_from_name = display_name,
  email_from_address = substring(email_from from '<([^>]+)>')
  WHERE email_from IS NOT NULL;
COMMENT ON COLUMN public.markets.is_active IS 'DEPRECATED: replaced by status';
COMMENT ON COLUMN public.markets.email_from IS 'DEPRECATED: replaced by email_from_name + email_from_address';

CREATE TYPE public.domain_role AS ENUM ('primary','redirect','reserved');
ALTER TABLE public.market_domains ADD COLUMN role public.domain_role NOT NULL DEFAULT 'primary';
UPDATE public.market_domains SET role = 'redirect' WHERE redirect_to_host IS NOT NULL;
CREATE UNIQUE INDEX market_domains_one_primary ON public.market_domains (market_id) WHERE role = 'primary';
COMMENT ON COLUMN public.market_domains.redirect_to_host IS 'DEPRECATED: redirect role targets the market primary domain';

CREATE TABLE public.market_local_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id uuid NOT NULL REFERENCES public.markets(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  boundary extensions.geography,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (market_id, slug)
);
GRANT ALL ON public.market_local_areas TO service_role;
ALTER TABLE public.market_local_areas ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.market_referrals (
  market_id uuid NOT NULL REFERENCES public.markets(id) ON DELETE CASCADE,
  related_market_id uuid NOT NULL REFERENCES public.markets(id) ON DELETE CASCADE,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (market_id, related_market_id),
  CHECK (market_id <> related_market_id)
);
CREATE INDEX market_referrals_related_idx ON public.market_referrals (related_market_id);
GRANT ALL ON public.market_referrals TO service_role;
ALTER TABLE public.market_referrals ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own profile" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY "update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created_profile AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_profile();
INSERT INTO public.profiles (id) SELECT id FROM auth.users ON CONFLICT DO NOTHING;

CREATE TYPE public.app_role AS ENUM ('master_admin','uat_tester');
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE TYPE public.account_type AS ENUM ('renter','landlord','brokerage');
ALTER TABLE public.market_memberships ADD COLUMN account_type public.account_type NOT NULL DEFAULT 'renter';
ALTER TABLE public.market_memberships ADD COLUMN is_licensed_agent boolean NOT NULL DEFAULT false;
ALTER TABLE public.market_memberships ADD CONSTRAINT licensed_agent_landlord_only
  CHECK (NOT is_licensed_agent OR account_type = 'landlord');
ALTER TABLE public.email_actions ADD COLUMN account_type public.account_type;
ALTER TABLE public.email_actions ADD COLUMN is_licensed_agent boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.can_access_market_row(_market uuid, _owner uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _market = public.current_market_id()
     AND _owner = auth.uid()
     AND public.has_active_membership(auth.uid(), _market)
$$;
REVOKE EXECUTE ON FUNCTION public.can_access_market_row(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_access_market_row(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.lock_market_and_owner()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.market_id IS DISTINCT FROM OLD.market_id OR NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'market_id and owner_id cannot be changed';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.enforce_market_boundary()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE b extensions.geography; loc extensions.geography;
BEGIN
  EXECUTE format('SELECT ($1).%I::extensions.geography', TG_ARGV[0]) INTO loc USING NEW;
  SELECT boundary INTO b FROM public.markets WHERE id = NEW.market_id;
  IF loc IS NULL OR b IS NULL OR NOT extensions.ST_Covers(b, loc) THEN
    RAISE EXCEPTION 'point is outside the market boundary' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS test_points_enforce_boundary ON public.test_points;
CREATE TRIGGER test_points_lock BEFORE UPDATE ON public.test_points
  FOR EACH ROW EXECUTE FUNCTION public.lock_market_and_owner();
CREATE TRIGGER test_points_boundary BEFORE INSERT OR UPDATE ON public.test_points
  FOR EACH ROW EXECUTE FUNCTION public.enforce_market_boundary('location');
COMMENT ON FUNCTION public.test_points_enforce_boundary() IS 'DEPRECATED: replaced by enforce_market_boundary + lock_market_and_owner';