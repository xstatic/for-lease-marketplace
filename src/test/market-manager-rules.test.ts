import { describe, expect, it } from "vitest";
import { displayNameFromDomain, marketStatusLabel, normalizeDomain, parseBulkNames, slugFromDomain, toMultiPolygon, transitionBlockers, type ReadinessFacts } from "@/lib/market-manager-rules";
import { isManagementPathAllowed } from "@/lib/market-rules";

const ready: ReadinessFacts = {
  status: "draft", kind: "regional", displayName: "Orlando For Lease", primaryDomain: "orlandoforlease.com",
  emailFromName: "Orlando For Lease", emailFromAddress: "no-reply@orlandoforlease.com",
  hasBoundary: true, hasPrimaryLocation: true, seoTitle: "Orlando For Lease", seoDescription: "Rentals in Orlando", primaryDomainVerified: true,
};

describe("market manager rules", () => {
  it("shows draft as Being Provisioned", () => expect(marketStatusLabel("draft")).toBe("Being Provisioned"));
  it("needs only a domain to start", () => {
    expect(normalizeDomain("https://www.OrlandoForLease.com/path")).toBe("orlandoforlease.com");
    expect(normalizeDomain("not a domain")).toBeNull();
    expect(slugFromDomain("orlandoforlease.com")).toBe("orlandoforlease");
    expect(displayNameFromDomain("orlandoforlease.com")).toBe("Orlando For Lease");
  });
  it("allows prelaunch and live only when configured", () => {
    expect(transitionBlockers("prelaunch", ready)).toEqual([]);
    expect(transitionBlockers("live", ready)).toEqual([]);
    expect(transitionBlockers("prelaunch", { ...ready, hasBoundary: false })).toContain("Marketplace Boundary is required");
    expect(transitionBlockers("prelaunch", { ...ready, emailFromAddress: "no-reply@other.com" })).toContain("Email sender address must use the marketplace domain");
    expect(transitionBlockers("live", { ...ready, seoTitle: null })).toContain("SEO title and description are required to go Live");
    expect(transitionBlockers("prelaunch", { ...ready, seoTitle: null })).toEqual([]);
    expect(transitionBlockers("prelaunch", { ...ready, primaryDomainVerified: false }).join()).toMatch(/not provisioned/);
    expect(transitionBlockers("live", { ...ready, primaryDomainVerified: false }).join()).toMatch(/not provisioned/);
    expect(transitionBlockers("suspended", { ...ready, primaryDomainVerified: false })).toEqual([]);
  });
  it("archived only returns to Being Provisioned; FLM is not managed", () => {
    expect(transitionBlockers("live", { ...ready, status: "archived" })).not.toEqual([]);
    expect(transitionBlockers("draft", { ...ready, status: "archived" })).toEqual([]);
    expect(transitionBlockers("suspended", { ...ready, kind: "management" })).not.toEqual([]);
  });
  it("Market Manager pages are reachable on the management host", () => {
    expect(isManagementPathAllowed("/admin/markets")).toBe(true);
    expect(isManagementPathAllowed("/admin/markets/orlandoforlease")).toBe(true);
    expect(isManagementPathAllowed("/admin/markets/a/b")).toBe(false);
  });
  it("parses bulk paste", () => expect(parseBulkNames("South Beach\nnorth beach, North Beach;;  Mid-Beach ")).toEqual(["South Beach", "north beach", "Mid-Beach"]));
  it("normalizes GeoJSON fallback", () => {
    const sq = [[[0, 0], [1, 0], [1, 1], [0, 0]]];
    expect(toMultiPolygon({ type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "Polygon", coordinates: sq } }] }))
      .toEqual({ type: "MultiPolygon", coordinates: [sq] });
    expect(toMultiPolygon({ type: "Point", coordinates: [0, 0] })).toBeNull();
  });
});

import { primaryKindFor, screenDiscovery } from "@/lib/market-manager-rules";

describe("Primary Location kinds", () => {
  it("accepts cities, counties and the Florida Keys region", () => {
    expect(primaryKindFor("city", "administrative")).toBe("city");
    expect(primaryKindFor("county", "administrative")).toBe("county");
    expect(primaryKindFor("amenity", "")).toBe("region");
  });
  it("rejects streets and businesses", () => {
    expect(primaryKindFor("street", "")).toBeNull();
    expect(primaryKindFor("amenity", "education.college")).toBeNull();
    expect(primaryKindFor("amenity", "", true)).toBeNull();
  });
});

describe("discovery screening", () => {
  const results = [
    { placeId: "p1", name: "Daytona Beach" }, { placeId: "p2", name: "Holly Hill" },
    { placeId: "p3", name: "Ormond Beach" }, { placeId: "p4", name: "Port Orange" },
  ];
  it("drops the Primary Location by place or by name", () => {
    const byName = screenDiscovery(results, { existing: [], parentId: null, primaryName: "Daytona Beach" });
    expect(byName.map((r) => r.name)).not.toContain("Daytona Beach");
    const byPlace = screenDiscovery(results, { existing: [], parentId: null, primaryPlaceId: "p1" });
    expect(byPlace.map((r) => r.name)).not.toContain("Daytona Beach");
  });
  it("marks already imported places so they are not imported twice", () => {
    const r = screenDiscovery(results, { existing: [{ place_id: "p2", slug: "x", parent_id: null }, { place_id: null, slug: "ormond-beach", parent_id: null }], parentId: null });
    expect(r.filter((x) => x.known).map((x) => x.name)).toEqual(["Holly Hill", "Ormond Beach"]);
  });
  it("allows the same neighborhood name under a different parent", () => {
    const r = screenDiscovery([{ placeId: "n1", name: "Downtown" }], { existing: [{ place_id: null, slug: "downtown", parent_id: "cityA" }], parentId: "cityB" });
    expect(r[0]?.known).toBe(false);
  });
  it("skips names that are cities in the marketplace", () => {
    const r = screenDiscovery(results, { existing: [], parentId: "c", skipNames: ["Port Orange", "Holly Hill"] });
    expect(r.map((x) => x.name)).toEqual(["Daytona Beach", "Ormond Beach"]);
  });
});

import { bbox, pointInShape } from "@/lib/market-manager-rules";
describe("neighborhood containment", () => {
  const sq = { type: "Polygon", coordinates: [[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]], [[1, 1], [2, 1], [2, 2], [1, 2], [1, 1]]] };
  it("keeps points inside the outline and outside holes", () => {
    expect(pointInShape(3, 3, sq)).toBe(true);
    expect(pointInShape(1.5, 1.5, sq)).toBe(false);
    expect(pointInShape(5, 5, sq)).toBe(false);
    expect(bbox(sq)).toEqual([0, 0, 4, 4]);
  });
});
