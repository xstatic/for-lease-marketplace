/** Pure aggregation for the FLM Executive Command Center (Gate 3A). */
export type DashMarket = { id: string; slug: string; name: string; hostname: string; status: string };
export type DashListing = { market_id: string; status: string; category: string; is_claimed: boolean; is_test_inventory: boolean };
export type DashMember = { market_id: string; account_type: string; revoked_at: string | null };
export type DashInquiry = { market_id: string; created_at: string };

export const ALL_MARKETS = "all";

/** Unknown or missing selections fall back to All Marketplaces. */
export function resolveScope(selected: string | undefined, markets: DashMarket[]): string {
  return selected && markets.some((m) => m.slug === selected) ? selected : ALL_MARKETS;
}

export function scopedIds(scope: string, markets: DashMarket[]): Set<string> {
  return new Set(markets.filter((m) => scope === ALL_MARKETS || m.slug === scope).map((m) => m.id));
}

export function countBy<T>(rows: T[], key: (row: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) { const k = key(r); out[k] = (out[k] ?? 0) + 1; }
  return out;
}

export function summarize(
  scope: string, markets: DashMarket[], listings: DashListing[], members: DashMember[], inquiries: DashInquiry[], now: Date,
) {
  const ids = scopedIds(scope, markets);
  const l = listings.filter((r) => ids.has(r.market_id));
  const m = members.filter((r) => ids.has(r.market_id) && r.revoked_at === null);
  const since = now.getTime() - 30 * 86_400_000;
  const inq = inquiries.filter((r) => ids.has(r.market_id));
  return {
    markets: markets.filter((x) => ids.has(x.id)),
    inventory: {
      total: l.length,
      byStatus: countBy(l, (r) => r.status),
      byCategory: countBy(l, (r) => r.category),
      unclaimed: l.filter((r) => !r.is_claimed).length,
      testInventory: l.filter((r) => r.is_test_inventory).length,
    },
    members: { total: m.length, byType: countBy(m, (r) => r.account_type) },
    inquiries: { total: inq.length, last30Days: inq.filter((r) => Date.parse(r.created_at) >= since).length },
  };
}

/** Sidebar shows only modules that exist in this build. */
export const NAV_ITEMS = [
  { to: "/admin", label: "Dashboard" },
  { to: "/admin/markets", label: "Market Manager" },
  { to: "/admin/network", label: "Network Settings" },
  { to: "/admin/email", label: "Email Marketing" },
] as const;
