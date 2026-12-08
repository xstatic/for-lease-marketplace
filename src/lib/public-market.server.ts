import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { hostnameFromUrl, resolveMarketByHostname, type ResolvedMarket } from "./market.server";
import { directoryEligible } from "./homepage-rules";
import { associatedPhotos, marketBranding, parsePoint, type ListingCardData, type MarketChrome } from "./listing-rules";
export type { MarketChrome };


/**
 * Market for public pages, from the request URL's own hostname only. Live markets are public;
 * Prelaunch requires a verified tester session bound to this market (same rule as src/start.ts).
 */
export async function servableMarket(request: Request): Promise<{ market: ResolvedMarket; hostname: string } | null> {
  const hostname = hostnameFromUrl(request.url);
  const market = await resolveMarketByHostname(hostname);
  if (!market || market.kind !== "regional") return null;
  if (market.status === "live") return { market, hostname };
  if (market.status !== "prelaunch") return null;
  const { isVerifiedTester } = await import("./tester-gate.server");
  return (await isVerifiedTester(request.headers.get("cookie"), market.id, request.url)) ? { market, hostname } : null;
}

export async function marketChrome(market: ResolvedMarket, hostname: string): Promise<MarketChrome> {
  const { data, error } = await supabaseAdmin
    .from("market_domains")
    .select("hostname, role, markets!inner(display_name, status, kind)")
    .eq("role", "primary")
    .eq("markets.status", "live")
    .eq("markets.kind", "regional");
  if (error) throw new Error("Market directory unavailable");
  return {
    slug: market.slug,
    displayName: market.displayName,
    ...marketBranding(market.displayName),
    hostname,
    directory: (data ?? [])
      .filter((d) => directoryEligible({ role: d.role, status: d.markets.status }))
      .map((d) => ({ name: d.markets.display_name, hostname: d.hostname })),
  };
}

export const LISTING_CARD_SELECT =
  "id, market_id, slug, title, street_address, unit, city, state, postal_code, category, property_type, status, published_at, node_type, is_claimed, is_featured, is_test_inventory, bedrooms, bathrooms, square_feet, created_at, location, listing_media(listing_id, market_id, storage_path, caption, is_cover, sort_order), listing_arrangements(arrangement_type, price_amount, price_basis, billing_period, lease_structure, is_active, security_deposit, min_term_months, max_term_months, available_from, sort_order)";

type RawCard = Omit<ListingCardData, "lat" | "lng" | "listing_arrangements"> & {
  location: unknown;
  market_id: string;
  published_at: string | null;
  listing_media: Parameters<typeof associatedPhotos>[0];
  listing_arrangements: (ListingCardData["listing_arrangements"][number] & { sort_order: number })[];
};

export function toCard(row: RawCard): ListingCardData {
  const { location, listing_arrangements, listing_media, market_id, published_at: _publishedAt, ...rest } = row;
  const point = parsePoint(location);
  return {
    ...rest,
    lat: point?.lat ?? null,
    lng: point?.lng ?? null,
    photos: associatedPhotos(listing_media ?? [], row.id, market_id),
    listing_arrangements: [...listing_arrangements]
      .filter((a) => a.is_active)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map(({ sort_order: _s, ...a }) => a),
  };
}

/** Active listings of one market, always scoped by market_id on the server. */
export async function activeListings(marketId: string): Promise<ListingCardData[]> {
  const { data, error } = await supabaseAdmin
    .from("listings")
    .select(LISTING_CARD_SELECT)
    .eq("market_id", marketId)
    .eq("status", "active")
    .order("is_featured", { ascending: false })
    .order("created_at");
  if (error) throw new Error("Listings unavailable");
  return ((data ?? []) as unknown as RawCard[]).map(toCard);
}
