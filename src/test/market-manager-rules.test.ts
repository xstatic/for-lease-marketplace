import { describe, expect, it } from "vitest";
import { displayNameFromDomain, marketStatusLabel, normalizeDomain, parseBulkNames, slugFromDomain, toMultiPolygon, transitionBlockers, type ReadinessFacts } from "@/lib/market-manager-rules";
import { isManagementPathAllowed } from "@/lib/market-rules";

const ready: ReadinessFacts = {
  status: "draft", kind: "regional", displayName: "Orlando For Lease", primaryDomain: "orlandoforlease.com",
  emailFromName: "Orlando For Lease", emailFromAddress: "no-reply@orlandoforlease.com",
  hasBoundary: true, hasPrimaryLocation: true, seoTitle: "Orlando For Lease", seoDescription: "Rentals in Orlando",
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
