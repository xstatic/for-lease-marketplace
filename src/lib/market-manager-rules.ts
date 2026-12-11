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
  /** A fresh, successful HTTPS verification of the primary domain. */
  primaryDomainVerified: boolean;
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
  else if (!m.primaryDomainVerified) b.push(`Primary domain ${m.primaryDomain} is not provisioned: it must answer over secure HTTPS and serve this marketplace`);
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

/** Primary Location kinds the Market Manager accepts from Geoapify autocomplete. */
export type PrimaryKind = "city" | "county" | "region";

/** Geoapify result_type → Primary Location kind; null for addresses, streets, POIs etc. */
export function primaryKindFor(resultType: string, category: string, insideLocality = false): PrimaryKind | null {
  if (resultType === "city") return "city";
  if (resultType === "county") return "county";
  // Named regions (e.g. the Florida Keys archipelago) come back as uncategorised amenities with no street or city.
  if (resultType === "amenity" && !category && !insideLocality) return "region";
  if (resultType === "state") return "region";
  return null;
}

export type Candidate = { placeId: string; name: string };
export type Existing = { place_id: string | null; slug: string; parent_id: string | null };

/**
 * Discovery results minus the Primary Location and minus names the caller says to skip;
 * `known` marks results already imported (same place, or same name under the same parent).
 */
export function screenDiscovery<T extends Candidate>(results: T[], opts: {
  existing: Existing[]; parentId: string | null; primaryPlaceId?: string | null; primaryName?: string | null; skipNames?: string[];
}): (T & { known: boolean })[] {
  const skip = new Set((opts.skipNames ?? []).map(slugify));
  const primarySlug = opts.primaryName ? slugify(opts.primaryName) : null;
  const places = new Set(opts.existing.map((e) => e.place_id).filter(Boolean));
  const slugs = new Set(opts.existing.filter((e) => e.parent_id === opts.parentId).map((e) => e.slug));
  const seen = new Set<string>();
  return results.flatMap((r) => {
    const s = slugify(r.name);
    if (r.placeId === opts.primaryPlaceId || (primarySlug && s === primarySlug) || skip.has(s) || seen.has(s)) return [];
    seen.add(s);
    return [{ ...r, known: places.has(r.placeId) || slugs.has(s) }];
  });
}

type Ring = number[][];
const polygonsOf = (g: unknown): Ring[][] => {
  const o = g as { type?: string; coordinates?: unknown };
  if (o?.type === "Polygon") return [o.coordinates as Ring[]];
  if (o?.type === "MultiPolygon") return o.coordinates as Ring[][];
  return [];
};
const inRing = (x: number, y: number, ring: Ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi = 0, yi = 0] = ring[i] ?? [], [xj = 0, yj = 0] = ring[j] ?? [];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

/** Point inside a Polygon/MultiPolygon (outer ring in, holes out). */
export function pointInShape(lng: number, lat: number, g: unknown): boolean {
  return polygonsOf(g).some(([outer, ...holes]) => !!outer && inRing(lng, lat, outer) && !holes.some((h) => inRing(lng, lat, h)));
}

/** [minLng, minLat, maxLng, maxLat] of a Polygon/MultiPolygon, or null when empty. */
export function bbox(g: unknown): [number, number, number, number] | null {
  let b: [number, number, number, number] | null = null;
  for (const poly of polygonsOf(g)) for (const ring of poly) for (const [x, y] of ring) {
    if (x === undefined || y === undefined) continue;
    b = b ? [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)] : [x, y, x, y];
  }
  return b;
}
