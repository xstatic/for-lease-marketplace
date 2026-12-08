import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ hostname: "daytonabeachforlease.com", permitted: true, queries: [] as { table: string; filters: Record<string, unknown> }[] }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => ({ inputValidator: () => ({ handler: (handler: (input: unknown) => unknown) => handler }) }) }));
vi.mock("@tanstack/react-start/server", () => ({ getRequest: () => new Request(`https://${state.hostname}/saved`) }));
vi.mock("@/lib/public-market.server", () => ({
  servableMarket: async (request: Request) => state.permitted ? { market: { id: new URL(request.url).hostname === "daytonabeachforlease.com" ? "dab" : "mia" }, hostname: new URL(request.url).hostname } : null,
  marketChrome: async (_market: unknown, hostname: string) => ({ hostname }),
  LISTING_CARD_SELECT: "public projection",
  toCard: (row: unknown) => row,
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {
  from: (table: string) => {
    const query = { table, filters: {} as Record<string, unknown> };
    state.queries.push(query);
    const builder = {
      select: () => builder,
      eq: (key: string, value: unknown) => { query.filters[key] = value; return builder; },
      in: (_key: string, slugs: string[]) => Promise.resolve({ error: null, data: [
        { slug: "leased", status: "leased", published_at: "2026-12-03" },
        { slug: "expired", status: "expired", published_at: "2026-12-03" },
        { slug: "pending", status: "pending", published_at: "2026-12-03" },
        { slug: "never-published", status: "pending", published_at: null },
        { slug: "draft", status: "draft", published_at: null },
      ].filter((row) => slugs.includes(row.slug)) }),
    };
    return builder;
  },
} }));
import { getListingsBySlugs } from "@/lib/listings.functions";

beforeEach(() => { state.queries.length = 0; state.permitted = true; });
describe("Saved listing server reads", () => {
  for (const [hostname, marketId] of [["daytonabeachforlease.com", "dab"], ["miamibeachforlease.com", "mia"]]) {
    it(`retains public unavailable saves scoped to ${hostname}`, async () => {
      if (!hostname || !marketId) throw new Error("Missing market test case");
      state.hostname = hostname;
      const result = await getListingsBySlugs({ data: { slugs: ["leased", "expired", "pending", "never-published", "draft"] } });
      expect(result.listings.map((l) => l.slug)).toEqual(["leased", "expired", "pending"]);
      expect(state.queries).toEqual([{ table: "listings", filters: { market_id: marketId } }]);
    });
  }
  it("does not query inventory when the hostname/session gate refuses access", async () => {
    state.permitted = false;
    await expect(getListingsBySlugs({ data: { slugs: ["leased"] } })).rejects.toBeDefined();
    expect(state.queries).toEqual([]);
  });
});