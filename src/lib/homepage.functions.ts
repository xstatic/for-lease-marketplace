import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { homepageEligible, directoryEligible } from "./homepage-rules";

export const getHomepage = createServerFn({ method: "GET" }).handler(async () => {
  const request = getRequest();
  const { hostnameFromUrl, resolveMarketByHostname } = await import("./market.server");
  const market = await resolveMarketByHostname(hostnameFromUrl(request.url));
  if (!market || market.slug !== "dab") return null;
  if (market.status !== "live") {
    const { isVerifiedTester } = await import("./tester-gate.server");
    if (
      market.status !== "prelaunch" ||
      !(await isVerifiedTester(request.headers.get("cookie"), market.id))
    )
      return null;
  }
  // Deliberate server-only, hostname-scoped public projections; no browser table access.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [listings, domains, areas] = await Promise.all([
    supabaseAdmin
      .from("listings")
      .select(
        "id, title, street_address, unit, city, state, postal_code, category, property_type, status, node_type, is_claimed, is_featured, is_test_inventory, bedrooms, bathrooms, square_feet, listing_arrangements(arrangement_type, price_amount, price_basis, billing_period, lease_structure, is_active)",
      )
      .eq("market_id", market.id)
      .eq("status", "active")
      .order("is_featured", { ascending: false })
      .order("created_at"),
    supabaseAdmin
      .from("market_domains")
      .select("hostname, role, markets!inner(display_name, status)")
      .eq("role", "primary")
      .eq("markets.status", "live"),
    supabaseAdmin
      .from("market_local_areas")
      .select("name, slug")
      .eq("market_id", market.id)
      .order("name"),
  ]);
  if (listings.error || domains.error || areas.error) throw new Error("Homepage unavailable");
  return {
    listings: (listings.data ?? [])
      .filter(homepageEligible)
      .map((l) => ({
        ...l,
        listing_arrangements: l.listing_arrangements.filter((a) => a.is_active),
      }))
      .filter((l) => l.listing_arrangements.length > 0),
    directory: (domains.data ?? [])
      .filter((d) => directoryEligible({ role: d.role, status: d.markets.status }))
      .map((d) => ({ name: d.markets.display_name, hostname: d.hostname })),
    areas: areas.data ?? [],
  };
});
export type HomepageData = NonNullable<Awaited<ReturnType<typeof getHomepage>>>;
