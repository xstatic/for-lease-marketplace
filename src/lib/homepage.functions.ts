import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { homepageEligible } from "./homepage-rules";

export const getHomepage = createServerFn({ method: "GET" }).handler(async () => {
  const request = getRequest();
  const { servableMarket, marketChrome, activeListings } = await import("./public-market.server");
  const ctx = await servableMarket(request);
  if (!ctx) return null;
  // Deliberate server-only, hostname-scoped public projections; no browser table access.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [chrome, listings, areas] = await Promise.all([
    marketChrome(ctx.market, ctx.hostname),
    activeListings(ctx.market.id),
    supabaseAdmin.from("market_locations").select("name, slug").eq("market_id", ctx.market.id).eq("kind", "community").order("name"),
  ]);
  if (areas.error) throw new Error("Homepage unavailable");
  return {
    chrome,
    listings: listings.filter(homepageEligible).filter((l) => l.listing_arrangements.length > 0),
    areas: areas.data ?? [],
  };
});
export type HomepageData = NonNullable<Awaited<ReturnType<typeof getHomepage>>>;
