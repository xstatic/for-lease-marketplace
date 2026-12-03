import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type ResolvedMarket = {
  id: string;
  slug: string;
  displayName: string;
  brandColor: string;
  seoTitle: string | null;
  seoDescription: string | null;
};

/** Hostname from the URL the server received. Forwarded-host headers are never consulted. */
export function hostnameFromUrl(url: string): string {
  return new URL(url).hostname.toLowerCase().replace(/\.$/, "");
}

export type HostLookup = { redirectToHost: string | null; market: ResolvedMarket | null };

export async function lookupHost(hostname: string): Promise<HostLookup> {
  const { data, error } = await supabaseAdmin
    .from("market_domains")
    .select("hostname, redirect_to_host, markets!inner(id, slug, display_name, brand_color, is_active, seo_title, seo_description)")
    .eq("hostname", hostname)
    .maybeSingle();
  if (error) throw new Error(`Market lookup failed: ${error.message}`);
  const m = data?.markets;
  const market = m && m.is_active
    ? { id: m.id, slug: m.slug, displayName: m.display_name, brandColor: m.brand_color, seoTitle: m.seo_title, seoDescription: m.seo_description }
    : null;
  return { redirectToHost: data?.redirect_to_host ?? null, market };
}

export async function resolveMarketByHostname(hostname: string): Promise<ResolvedMarket | null> {
  return (await lookupHost(hostname)).market;
}

/** 301 target for hosts configured to redirect (e.g. www → root), same path and query. */
export function redirectUrl(requestUrl: string, targetHost: string): string {
  const u = new URL(requestUrl);
  return `https://${targetHost}${u.pathname}${u.search}`;
}
