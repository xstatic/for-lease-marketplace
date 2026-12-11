/** Pure rules for the FLM Market Manager (Gate 3B). */
export const MARKET_STATUSES = ["draft", "prelaunch", "live", "suspended", "archived"] as const;
export type MarketStatus = (typeof MARKET_STATUSES)[number];

export const MARKET_STATUS_LABEL: Record<MarketStatus, string> = {
  draft: "Being Provisioned", prelaunch: "Prelaunch", live: "Live", suspended: "Suspended", archived: "Archived",
};
export const marketStatusLabel = (s: string) => MARKET_STATUS_LABEL[s as MarketStatus] ?? s;

export const DEFAULT_RADIUS_MILES = 25;
export const milesToMeters = (miles: number) => Math.round(miles * 1609.344);

const HOST_RE = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** "https://www.OrlandoForLease.com/x" → "orlandoforlease.com"; null when not a hostname. */
export function normalizeDomain(input: string): string | null {
  let v = input.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/?#].*$/, "").replace(/\.$/, "");
  v = v.replace(/^www\./, "");
  return HOST_RE.test(v) ? v : null;
}

export function slugify(name: string): string {
  return name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

/** Draft slug from the first domain label, e.g. "orlandoforlease". */
export const slugFromDomain = (domain: string) => slugify(domain.split(".")[0] ?? domain) || "market";

/** "orlandoforlease.com" → "Orlando For Lease"; editable afterwards. */
export function displayNameFromDomain(domain: string): string {
  const label = (domain.split(".")[0] ?? domain).replace(/-/g, " ");
  const base = label.replace(/\s*for\s*lease$/i, "").trim();
  const title = base.replace(/\b\w/g, (c) => c.toUpperCase());
  return title ? `${title} For Lease` : "New Marketplace";
}

/** One name per line or comma; trims, drops blanks and case-insensitive duplicates. */
export function parseBulkNames(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[\n,;]+/)) {
    const name = raw.trim().replace(/\s+/g, " ");
    if (!name || name.length > 120) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

export type ReadinessFacts = {
  status: string;
  kind: string;
  displayName: string | null;
  primaryDomain: string | null;
  emailFromName: string | null;
  emailFromAddress: string | null;
  hasBoundary: boolean;
  hasPrimaryLocation: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
};

/** Reasons a status change is refused; empty means allowed. */
export function transitionBlockers(target: MarketStatus, m: ReadinessFacts): string[] {
  if (m.kind !== "regional") return ["Only regional marketplaces are managed here"];
  if (target === m.status) return [];
  if (m.status === "archived" && target !== "draft") return ["An archived marketplace can only return to Being Provisioned"];
  if (target !== "prelaunch" && target !== "live") return [];
  const b: string[] = [];
  if (!m.displayName?.trim()) b.push("Marketplace name is required");
  if (!m.primaryDomain) b.push("A primary domain is required");
  if (!m.hasPrimaryLocation) b.push("Primary Location is required");
  if (!m.hasBoundary) b.push("Marketplace Boundary is required");
  if (!m.emailFromName?.trim() || !m.emailFromAddress?.trim()) b.push("Email sender name and address are required");
  else if (m.primaryDomain && !m.emailFromAddress.trim().toLowerCase().endsWith(`@${m.primaryDomain}`))
    b.push("Email sender address must use the marketplace domain");
  if (target === "live" && (!m.seoTitle?.trim() || !m.seoDescription?.trim())) b.push("SEO title and description are required to go Live");
  return b;
}

type Geo = { type: string; coordinates?: unknown; geometries?: Geo[] };
type Feat = { type: string; geometry?: Geo | null; features?: Feat[] };

/** Accepts a Polygon/MultiPolygon geometry, Feature or FeatureCollection; returns one MultiPolygon or null. */
export function toMultiPolygon(input: unknown): { type: "MultiPolygon"; coordinates: unknown[] } | null {
  const polys: unknown[] = [];
  const visit = (g: Geo | Feat | null | undefined) => {
    if (!g || typeof g !== "object") return;
    if (g.type === "FeatureCollection") (g as Feat).features?.forEach(visit);
    else if (g.type === "Feature") visit((g as Feat).geometry);
    else if (g.type === "GeometryCollection") (g as Geo).geometries?.forEach(visit);
    else if (g.type === "Polygon" && Array.isArray((g as Geo).coordinates)) polys.push((g as Geo).coordinates);
    else if (g.type === "MultiPolygon" && Array.isArray((g as Geo).coordinates)) polys.push(...((g as Geo).coordinates as unknown[]));
  };
  visit(input as Geo);
  return polys.length ? { type: "MultiPolygon", coordinates: polys } : null;
}
