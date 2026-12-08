import { describe, it, expect } from "vitest";
import { applySearch, associatedPhotos, detailPubliclyVisible, inquiryAllowed, listingUnavailable, paginate, parsePoint, pillLabel, savedListingEligible, type ListingCardData } from "@/lib/listing-rules";
import { displayRate, formatArrangement } from "@/lib/homepage-rules";

const arr = (price_amount: number, price_basis: "total" | "per_sq_ft", billing_period: string) => ({
  arrangement_type: "lease", price_amount, price_basis, billing_period, lease_structure: null, is_active: true,
});
const row = (o: Partial<ListingCardData>): ListingCardData => ({
  id: o.slug ?? "x", slug: "x", title: "T", street_address: "1 A St", unit: null, city: "C", state: "FL", postal_code: "1",
  category: "residential", property_type: "condo", status: "active", node_type: "standalone", is_claimed: true,
  is_featured: false, is_test_inventory: true, bedrooms: 2, bathrooms: 2, square_feet: 1000, created_at: "2026-01-01",
  lat: null, lng: null, listing_arrangements: [arr(2500, "total", "month")], ...o,
});

describe("Gate 3 listing rules", () => {
  it("defaults per-SF map labels to annual and converts monthly accurately", () => {
    const l = row({ category: "commercial", listing_arrangements: [arr(1.1, "per_sq_ft", "month")] });
    expect(pillLabel(l)).toBe("$13.20/SF/YR");
    expect(pillLabel(l, "month")).toBe("$1.10/SF/MO");
  });
  it("converts annual per-SF rates to monthly without changing advertised terms", () => {
    const a = { ...arr(24, "per_sq_ft", "year"), lease_structure: "NNN" };
    expect(displayRate(a, "month")).toEqual({ amount: 2, period: "month" });
    expect(formatArrangement(a, "month")).toBe("$2.00 / SF / mo (NNN)");
    expect(a).toEqual({ ...arr(24, "per_sq_ft", "year"), lease_structure: "NNN" });
    expect(formatArrangement(a)).toBe("$24.00 / SF / yr (NNN)");
  });
  it("never converts total rates", () => {
    const a = arr(2950, "total", "month");
    expect(displayRate(a, "year")).toEqual({ amount: 2950, period: "month" });
    expect(formatArrangement(a, "year")).toBe("$2,950 / mo");
    expect(pillLabel(row({ listing_arrangements: [a] }), "year")).toBe("$2,950");
  });
  it("does not annualize unsupported per-SF billing periods", () => {
    expect(displayRate(arr(4, "per_sq_ft", "week"), "year")).toEqual({ amount: 4, period: "week" });
  });
  it("converts simultaneous arrangements independently", () => {
    expect([arr(2.25, "per_sq_ft", "month"), arr(22, "per_sq_ft", "year")].map((a) => displayRate(a, "year").amount)).toEqual([27, 22]);
  });
  it("retains leased and expired saves and marks them unavailable", () => {
    for (const status of ["leased", "expired"]) {
      expect(savedListingEligible({ status, published_at: "2026-12-03" })).toBe(true);
      expect(listingUnavailable({ status })).toBe(true);
    }
    expect(listingUnavailable({ status: "active" })).toBe(false);
    expect(savedListingEligible({ status: "pending", published_at: null })).toBe(false);
    expect(savedListingEligible({ status: "pending", published_at: "2026-12-03" })).toBe(true);
    expect(savedListingEligible({ status: "draft", published_at: "2026-12-03" })).toBe(false);
  });
  it("gallery includes only this listing's market-associated images in cover/order sequence", () => {
    const base = { listing_id: "a", market_id: "dab", caption: null, is_cover: false, sort_order: 0 };
    const media = [
      { ...base, storage_path: "https://example.com/second.jpg", sort_order: 2 },
      { ...base, storage_path: "https://example.com/cover.jpg", is_cover: true },
      { ...base, listing_id: "other", storage_path: "https://example.com/other.jpg" },
      { ...base, market_id: "mia", storage_path: "https://example.com/miami.jpg" },
      { ...base, storage_path: "javascript:alert(1)" },
    ];
    expect(associatedPhotos(media, "a", "dab").map((p) => p.url)).toEqual(["https://example.com/cover.jpg", "https://example.com/second.jpg"]);
    expect(associatedPhotos([], "a", "dab")).toEqual([]);
  });
  it("decodes PostGIS points", () => {
    expect(parsePoint("0101000020E610000048E17A14AE3F54C0EC51B81E852B3D40")).toEqual({ lat: 29.17, lng: -80.995 });
    expect(parsePoint("nope")).toBeNull();
  });
  it("search shows only active standalone listings and spaces, unclaimed included", () => {
    const rows = [
      row({ slug: "a" }), row({ slug: "unclaimed", is_claimed: false }),
      row({ slug: "leased", status: "leased" }), row({ slug: "expired", status: "expired" }),
      row({ slug: "pending", status: "pending" }), row({ slug: "complex", node_type: "complex" }),
    ];
    expect(applySearch(rows, { category: "residential" }).map((r) => r.slug).sort()).toEqual(["a", "unclaimed"]);
  });
  it("detail pages: active/leased/expired public; pending only if previously published", () => {
    for (const status of ["active", "leased", "expired"]) expect(detailPubliclyVisible({ status, published_at: null })).toBe(true);
    expect(detailPubliclyVisible({ status: "pending", published_at: null })).toBe(false);
    expect(detailPubliclyVisible({ status: "pending", published_at: "2026-01-01" })).toBe(true);
    for (const status of ["draft", "inactive", "archived"]) expect(detailPubliclyVisible({ status, published_at: "2026-01-01" })).toBe(false);
  });
  it("inquiries only on active claimed listings", () => {
    expect(inquiryAllowed({ status: "active", is_claimed: true })).toBe(true);
    expect(inquiryAllowed({ status: "active", is_claimed: false })).toBe(false);
    expect(inquiryAllowed({ status: "expired", is_claimed: true })).toBe(false);
  });
  it("sorts commercial by $/SF, normalising monthly rates to annual", () => {
    const rows = [
      row({ slug: "yr20", category: "commercial", listing_arrangements: [arr(20, "per_sq_ft", "year")] }),
      row({ slug: "mo1.5", category: "commercial", listing_arrangements: [arr(1.5, "per_sq_ft", "month")] }), // 18/yr
      row({ slug: "none", category: "commercial", listing_arrangements: [arr(5000, "total", "month")] }),
    ];
    expect(applySearch(rows, { category: "commercial", sort: "psf_asc" }).map((r) => r.slug)).toEqual(["mo1.5", "yr20", "none"]);
    expect(applySearch(rows, { category: "commercial", sort: "psf_desc" }).map((r) => r.slug)).toEqual(["yr20", "mo1.5", "none"]);
  });
  it("$/SF sort is ignored for residential searches", () => {
    const rows = [row({ slug: "old", created_at: "2026-01-01" }), row({ slug: "new", created_at: "2026-02-01" })];
    expect(applySearch(rows, { category: "residential", sort: "psf_asc" }).map((r) => r.slug)).toEqual(["new", "old"]);
  });
  it("residential price and beds filters", () => {
    const rows = [row({ slug: "cheap" }), row({ slug: "dear", listing_arrangements: [arr(4000, "total", "month")] }), row({ slug: "studio", bedrooms: 0 })];
    expect(applySearch(rows, { category: "residential", maxPrice: 3000, beds: 1 }).map((r) => r.slug)).toEqual(["cheap"]);
  });
  it("paginates 10 per page and clamps", () => {
    const p = paginate(Array.from({ length: 23 }, (_, i) => i), 9);
    expect(p).toMatchObject({ page: 3, pages: 3, total: 23 });
    expect(p.rows).toHaveLength(3);
  });
});
