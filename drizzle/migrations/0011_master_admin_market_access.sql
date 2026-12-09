CREATE OR REPLACE FUNCTION public.has_active_membership(_user uuid, _market uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.market_memberships
    WHERE user_id = _user AND market_id = _market AND revoked_at IS NULL)
  OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user AND role = 'master_admin')
$$;