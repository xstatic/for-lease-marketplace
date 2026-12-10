import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import { adminSessionFromCookie } from "./domain-session.server";
import { readCookie } from "./session-rules";
import { VIEW_MODE_COOKIE, viewerMode, type ViewerMode } from "./listing-editor-rules";
import { parsePoint } from "./listing-rules";
import { geographicMarketName } from "./market-names";

/** Admin vs anonymous presentation for this request, from the verified cookie session only. */
export async function requestViewerMode(request: Request): Promise<{ mode: ViewerMode; isMasterAdmin: boolean; userId: string | null }> {
  const session = await adminSessionFromCookie(request);
  const mode = viewerMode({ isMasterAdmin: Boolean(session), visitorCookie: readCookie(request.headers.get("cookie"), VIEW_MODE_COOKIE) });
  return { mode, isMasterAdmin: Boolean(session), userId: session?.userId ?? null };
}

/** Regional markets an admin may switch to (Live + Prelaunch) and the management host. */
export async function adminDirectory() {
  const { data, error } = await supabaseAdmin
    .from("market_domains")
    .select("hostname, market_id, markets!inner(display_name, status, kind)")
    .eq("role", "primary")
    .in("markets.status", ["live", "prelaunch"]);
  if (error) throw new Error("Market directory unavailable");
  const rows = data ?? [];
  return {
    markets: rows.filter((r) => r.markets.kind === "regional")
      .map((r) => ({ marketId: r.market_id, name: geographicMarketName(r.markets.display_name), hostname: r.hostname, status: r.markets.status }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    managementHost: rows.find((r) => r.markets.kind === "management")?.hostname ?? null,
  };
}

/** Full editable listing (every arrangement and photo), scoped to the bound market. */
export async function listingForEdit(marketId: string, slug: string) {
  const { data, error } = await supabaseAdmin
    .from("listings")
    .select("id, slug, node_type, title, description, category, is_mixed_use, property_type, status, street_address, unit, city, state, postal_code, location, bedrooms, bathrooms, square_feet, is_featured, expires_at, attributes, updated_at, listing_arrangements(arrangement_type, price_amount, price_basis, billing_period, lease_structure, security_deposit, min_term_months, max_term_months, available_from, terms, is_active, sort_order), listing_media(storage_path, caption, is_cover, sort_order)")
    .eq("market_id", marketId)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error("Listing unavailable");
  if (!data) return null;
  const point = parsePoint(data.location);
  const attrs = data.attributes && typeof data.attributes === "object" && !Array.isArray(data.attributes) ? (data.attributes as Record<string, unknown>) : {};
  const amenities = Array.isArray(attrs["amenities"]) ? (attrs["amenities"] as unknown[]).filter((a): a is string => typeof a === "string") : [];
  const num = (v: number | null) => (v === null ? null : Number(v));
  return {
    id: data.id,
    slug: data.slug,
    nodeType: data.node_type,
    updatedAt: data.updated_at,
    listing: {
      title: data.title ?? "",
      description: data.description,
      category: data.category,
      is_mixed_use: data.is_mixed_use,
      property_type: data.property_type,
      status: data.status,
      street_address: data.street_address,
      unit: data.unit,
      city: data.city,
      state: data.state,
      postal_code: data.postal_code,
      lat: point?.lat ?? 0,
      lng: point?.lng ?? 0,
      bedrooms: num(data.bedrooms),
      bathrooms: num(data.bathrooms),
      square_feet: data.square_feet,
      is_featured: data.is_featured,
      expires_at: data.expires_at,
      attributes: { amenities },
    },
    arrangements: [...data.listing_arrangements].sort((a, b) => a.sort_order - b.sort_order).map(({ sort_order: _s, ...a }) => ({
      ...a,
      price_amount: Number(a.price_amount),
      security_deposit: num(a.security_deposit),
      terms: a.terms && typeof a.terms === "object" && !Array.isArray(a.terms) ? (a.terms as Record<string, Json>) : ({} as Record<string, Json>),
    })),
    media: [...data.listing_media].sort((a, b) => Number(b.is_cover) - Number(a.is_cover) || a.sort_order - b.sort_order)
      .map(({ sort_order: _s, ...m }) => m),
  };
}
