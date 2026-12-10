import { describe, expect, it } from "vitest";
import { detailVisibleFor, editorErrorMessage, saveListingSchema, viewerMode, type SaveListingInput } from "@/lib/listing-editor-rules";

const valid = (): SaveListingInput => ({
  listingId: "6f1f2a8e-4d3b-4c55-9a7e-2b7f5c1d9e01",
  expectedUpdatedAt: "2026-12-10T12:00:00.000000+00:00",
  listing: {
    title: "Ocean Condo", description: null, category: "residential", is_mixed_use: false, property_type: "condo",
    status: "active", street_address: "1 Beach St", unit: null, city: "Daytona Beach", state: "fl", postal_code: "32118",
    lat: 29.21, lng: -81.02, bedrooms: 2, bathrooms: 1, square_feet: 900, is_featured: false, expires_at: null,
    attributes: { amenities: ["Pool"] },
  },
  arrangements: [{ arrangement_type: "annual", price_amount: 2000, price_basis: "total", billing_period: "month", lease_structure: null,
    security_deposit: null, min_term_months: 12, max_term_months: null, available_from: null, is_active: true, terms: {} }],
  media: [{ storage_path: "https://example.com/a.jpg", caption: null, is_cover: true }],
});

describe("View as Visitor uses anonymous visibility", () => {
  it("only a verified Master Admin without the visitor choice gets admin mode", () => {
    expect(viewerMode({ isMasterAdmin: false, visitorCookie: null })).toBe("visitor");
    expect(viewerMode({ isMasterAdmin: false, visitorCookie: "admin" })).toBe("visitor");
    expect(viewerMode({ isMasterAdmin: true, visitorCookie: "visitor" })).toBe("visitor");
    expect(viewerMode({ isMasterAdmin: true, visitorCookie: null })).toBe("admin");
  });
  it("visitor mode hides draft, inactive, archived and never-published pending listings", () => {
    for (const status of ["draft", "inactive", "archived"]) expect(detailVisibleFor({ status, published_at: "2026-01-01" }, "visitor")).toBe(false);
    expect(detailVisibleFor({ status: "pending", published_at: null }, "visitor")).toBe(false);
    expect(detailVisibleFor({ status: "pending", published_at: "2026-01-01" }, "visitor")).toBe(true);
    expect(detailVisibleFor({ status: "active", published_at: null }, "visitor")).toBe(true);
  });
  it("admin mode can open every lifecycle state for editing", () => {
    for (const status of ["draft", "inactive", "archived", "pending"]) expect(detailVisibleFor({ status, published_at: null }, "admin")).toBe(true);
  });
});

describe("listing editor rejects unauthorized structural edits", () => {
  it("accepts a valid save and normalizes the state", () => {
    const r = saveListingSchema.safeParse(valid());
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.listing.state).toBe("FL");
  });
  it.each(["slug", "market_id", "owner_id", "parent_id", "node_type", "is_test_inventory"])("rejects %s in the listing payload", (key) => {
    const v = valid();
    expect(saveListingSchema.safeParse({ ...v, listing: { ...v.listing, [key]: "x" } }).success).toBe(false);
  });
  it("rejects a forged market or listing id on arrangements and media", () => {
    const v = valid();
    expect(saveListingSchema.safeParse({ ...v, arrangements: [{ ...v.arrangements[0], market_id: "x" }] }).success).toBe(false);
    expect(saveListingSchema.safeParse({ ...v, media: [{ ...v.media[0], listing_id: "x" }] }).success).toBe(false);
    expect(saveListingSchema.safeParse({ ...v, marketId: "x" }).success).toBe(false);
  });
  it("keeps per-square-foot pricing and mixed-use on Commercial only", () => {
    const v = valid();
    expect(saveListingSchema.safeParse({ ...v, arrangements: [{ ...v.arrangements[0]!, price_basis: "per_sq_ft" }] }).success).toBe(false);
    expect(saveListingSchema.safeParse({ ...v, listing: { ...v.listing, is_mixed_use: true } }).success).toBe(false);
    expect(saveListingSchema.safeParse({ ...v, listing: { ...v.listing, category: "commercial", is_mixed_use: true },
      arrangements: [{ ...v.arrangements[0]!, price_basis: "per_sq_ft" }] }).success).toBe(true);
  });
  it("rejects non-https photos, two covers and inverted terms", () => {
    const v = valid();
    expect(saveListingSchema.safeParse({ ...v, media: [{ ...v.media[0]!, storage_path: "http://example.com/a.jpg" }] }).success).toBe(false);
    expect(saveListingSchema.safeParse({ ...v, media: [v.media[0]!, { ...v.media[0]!, storage_path: "https://example.com/b.jpg" }] }).success).toBe(false);
    expect(saveListingSchema.safeParse({ ...v, arrangements: [{ ...v.arrangements[0]!, min_term_months: 12, max_term_months: 6 }] }).success).toBe(false);
  });
});

describe("save failures report that nothing changed", () => {
  it("maps database rejections to admin messages", () => {
    expect(editorErrorMessage("42501")).toMatch(/Master Admin/);
    expect(editorErrorMessage("P0002")).toMatch(/not part of this marketplace/);
    expect(editorErrorMessage("40001")).toMatch(/changed elsewhere/);
    expect(editorErrorMessage("23514", "point is outside the market boundary")).toMatch(/outside/);
    expect(editorErrorMessage(undefined)).toMatch(/Nothing was changed/);
  });
});

import { optionLabel as gate2OptionLabel } from "@/lib/listing-editor-rules";
describe("Gate 2 corrections: human-readable editor values", () => {
  it("labels stored values for display", () => {
    expect(gate2OptionLabel("commercial_lease")).toBe("Commercial lease");
    expect(gate2OptionLabel("per_sq_ft")).toBe("Per sq ft");
    expect(gate2OptionLabel("month")).toBe("Per month");
    expect(gate2OptionLabel("pending")).toBe("Pending");
    expect(gate2OptionLabel("triple_net_custom")).toBe("Triple Net Custom");
  });
});
