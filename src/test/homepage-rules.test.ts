import { describe, it, expect } from "vitest";
import { directoryEligible, homepageEligible, formatArrangement } from "@/lib/homepage-rules";

describe("Homepage approved rules", () => {
  it("only links Live primary markets", () => {
    expect(directoryEligible({ status: "live", role: "primary" })).toBe(true);
    for (const status of ["prelaunch", "draft", "suspended", "archived"])
      expect(directoryEligible({ status, role: "primary" })).toBe(false);
    expect(directoryEligible({ status: "live", role: "redirect" })).toBe(false);
  });
  it("keeps active unclaimed inventory eligible and excludes unavailable inventory", () => {
    expect(homepageEligible({ status: "active", node_type: "standalone" })).toBe(true);
    for (const status of ["pending", "expired", "leased", "draft", "inactive", "archived"])
      expect(homepageEligible({ status, node_type: "standalone" })).toBe(false);
  });
  it("displays independent commercial billing periods and terms", () => {
    const base = {
      arrangement_type: "commercial_lease",
      price_basis: "per_sq_ft",
      is_active: true,
    };
    expect(
      formatArrangement({
        ...base,
        price_amount: 22,
        billing_period: "year",
        lease_structure: "Full Service Gross",
      }),
    ).toBe("$22.00 / SF / yr (Full Service Gross)");
    expect(
      formatArrangement({
        ...base,
        price_amount: 1.1,
        billing_period: "month",
        lease_structure: "NNN",
      }),
    ).toBe("$1.10 / SF / mo (NNN)");
  });
});
