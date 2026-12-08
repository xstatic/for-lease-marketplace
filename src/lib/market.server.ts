import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { DomainRole, MarketStatus } from "./market-rules";

export type MarketKind = "regional" | "management";

export type ResolvedMarket = {
  id: string;
  slug: string;
  displayName: string;
  brandColor: string;
  kind: MarketKind;
  status: MarketStatus;
  seoTitle: string | null;
  seoDescription: string | null;
};

/** Hostname from the URL the server received. Forwarded-host headers are never consulted. */
export function hostnameFromUrl(url: string): string {
  return new URL(url).hostname.toLowerCase().replace(/\.$/, "");
}

export type HostLookup = {
  role: DomainRole | null;
  /** Redirect target (the market's primary domain) for redirect-role hosts. */
  redirectToHost: string | null;
  market: ResolvedMarket | null;
};

export async function lookupHost(hostname: string): Promise<HostLookup> {
  const { data, error } = await supabaseAdmin
    .from("market_domains")
    .select("hostname, role, redirect_to_host, markets!inner(id, slug, display_name, brand_color, kind, status, seo_title, seo_description)")
    .eq("hostname", hostname)
    .maybeSingle();
  if (error) throw new Error(`Market lookup failed: ${error.message}`);
  if (!data) return { role: null, redirectToHost: null, market: null };
  const m = data.markets;
  const market: ResolvedMarket = {
    id: m.id, slug: m.slug, displayName: m.display_name, brandColor: m.brand_color, kind: m.kind,
    status: m.status, seoTitle: m.seo_title, seoDescription: m.seo_description,
  };
  let redirectToHost: string | null = null;
  if (data.role === "redirect") {
    const { data: p } = await supabaseAdmin
      .from("market_domains").select("hostname").eq("market_id", m.id).eq("role", "primary").maybeSingle();
    redirectToHost = p?.hostname ?? data.redirect_to_host ?? null;
  }
  return { role: data.role, redirectToHost, market };
}

/** Market for page content: only primary domains of markets that are servable at all. */
export async function resolveMarketByHostname(hostname: string): Promise<ResolvedMarket | null> {
  const { role, market } = await lookupHost(hostname);
  if (role !== "primary" || !market) return null;
  return market.status === "draft" || market.status === "archived" ? null : market;
}

/** 301 target for hosts configured to redirect (e.g. www → root), same path and query. */
export function redirectUrl(requestUrl: string, targetHost: string): string {
  const u = new URL(requestUrl);
  return `https://${targetHost}${u.pathname}${u.search}`;
}
