import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type ResolvedMarket = {
  id: string;
  slug: string;
  displayName: string;
  brandColor: string;
};

/** Hostname from the URL the server received. Forwarded-host headers are never consulted. */
export function hostnameFromUrl(url: string): string {
  return new URL(url).hostname.toLowerCase().replace(/\.$/, "");
}

export async function resolveMarketByHostname(hostname: string): Promise<ResolvedMarket | null> {
  const { data, error } = await supabaseAdmin
    .from("market_domains")
    .select("hostname, markets!inner(id, slug, display_name, brand_color, is_active)")
    .eq("hostname", hostname)
    .maybeSingle();
  if (error) throw new Error(`Market lookup failed: ${error.message}`);
  const m = data?.markets;
  if (!m || !m.is_active) return null;
  return { id: m.id, slug: m.slug, displayName: m.display_name, brandColor: m.brand_color };
}
