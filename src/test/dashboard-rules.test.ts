import { describe, expect, it } from "vitest";
import { resolveScope, summarize, NAV_ITEMS } from "@/lib/dashboard-rules";
import { isManagementPathAllowed } from "@/lib/market-rules";

const markets = [
  { id: "d", slug: "daytona", name: "Daytona", hostname: "d.com", status: "live" },
  { id: "m", slug: "miami", name: "Miami", hostname: "m.com", status: "prelaunch" },
];
const now = new Date("2026-12-10T00:00:00Z");
const listings = [
  { market_id: "d", status: "active", category: "residential", is_claimed: true, is_test_inventory: false },
  { market_id: "d", status: "leased", category: "commercial", is_claimed: false, is_test_inventory: true },
  { market_id: "m", status: "active", category: "residential", is_claimed: true, is_test_inventory: false },
];
const members = [
  { market_id: "d", account_type: "renter", revoked_at: null },
  { market_id: "d", account_type: "landlord", revoked_at: "2026-01-01" },
  { market_id: "m", account_type: "renter", revoked_at: null },
];
const inquiries = [
  { market_id: "d", created_at: "2026-12-01T00:00:00Z" },
  { market_id: "d", created_at: "2026-10-01T00:00:00Z" },
];

describe("dashboard market context", () => {
  it("unknown or missing selection means All Marketplaces", () => {
    expect(resolveScope(undefined, markets)).toBe("all");
    expect(resolveScope("nowhere", markets)).toBe("all");
    expect(resolveScope("miami", markets)).toBe("miami");
  });
  it("all marketplaces aggregates every market", () => {
    const s = summarize("all", markets, listings, members, inquiries, now);
    expect(s.inventory.total).toBe(3);
    expect(s.members.total).toBe(2); // revoked memberships excluded
  });
  it("a selected market shows only its own data", () => {
    const s = summarize("daytona", markets, listings, members, inquiries, now);
    expect(s.markets.map((m) => m.id)).toEqual(["d"]);
    expect(s.inventory.byStatus).toEqual({ active: 1, leased: 1 });
    expect(s.inventory.unclaimed).toBe(1);
    expect(s.inventory.testInventory).toBe(1);
    expect(s.members.byType).toEqual({ renter: 1 });
    expect(s.inquiries).toEqual({ total: 2, last30Days: 1 });
  });
});

describe("sidebar shows only available modules", () => {
  it("lists only built modules, each reachable on the management host", () => {
    expect(NAV_ITEMS.map((i) => i.to)).toEqual(["/admin", "/admin/markets", "/admin/network", "/admin/email"]);
    for (const i of NAV_ITEMS) expect(isManagementPathAllowed(i.to)).toBe(true);
    expect(isManagementPathAllowed("/admin/account")).toBe(true); // My Account remains available without a Security sidebar item
  });
});
