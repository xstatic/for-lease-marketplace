/** Server-only Geoapify client (geocoding autocomplete, Places discovery, place geometry). */
import { bbox, pointInShape, primaryKindFor, type PrimaryKind } from "./market-manager-rules";

const BASE = "https://api.geoapify.com";

export type GeoPlace = { placeId: string; name: string; lat: number; lng: number; detail: string; category: string; distanceMiles: number | null };

function key(): string {
  const k = process.env["GEOAPIFY_API_KEY"];
  if (!k) throw new Error("Geoapify is not configured");
  return k;
}

async function call(path: string, params: Record<string, string>): Promise<unknown> {
  const url = new URL(path, BASE);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("apiKey", key());
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) {
    console.error("Geoapify request failed", path, res.status);
    throw new Error("Location service is unavailable. Try again shortly.");
  }
  return res.json();
}

type Props = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export type PrimaryPlace = GeoPlace & { kind: PrimaryKind };

/** Cities, counties and named regions (e.g. the Florida Keys archipelago) in the US. */
export async function autocompletePlaces(text: string): Promise<PrimaryPlace[]> {
  const data = (await call("/v1/geocode/autocomplete", { text, filter: "countrycode:us", format: "json", limit: "10" })) as { results?: Props[] };
  return (data.results ?? []).flatMap((r) => {
    const lat = num(r["lat"]), lng = num(r["lon"]), id = str(r["place_id"]);
    const type = str(r["result_type"]);
    const kind = primaryKindFor(type, str(r["category"]), Boolean(str(r["street"]) || str(r["city"])));
    const name = (type === "city" ? str(r["city"]) : type === "county" ? str(r["county"]) : "") || str(r["name"]) || str(r["formatted"]);
    return kind === null || lat === null || lng === null || !id || !name ? [] : [{ placeId: id, name, lat, lng, detail: str(r["formatted"]), category: kind, distanceMiles: null, kind }];
  });
}

function places(features: { properties?: Props }[] | undefined): GeoPlace[] {
  const seen = new Set<string>();
  return (features ?? []).flatMap((f) => {
    const p = f.properties ?? {};
    const lat = num(p["lat"]), lng = num(p["lon"]), id = str(p["place_id"]), name = str(p["name"]);
    if (lat === null || lng === null || !id || !name || seen.has(id)) return [];
    seen.add(id);
    const cats = Array.isArray(p["categories"]) ? (p["categories"] as unknown[]).map(str) : [];
    const cat = cats.find((c) => c.startsWith("populated_place.")) ?? cats[0] ?? "";
    const d = num(p["distance"]);
    return [{ placeId: id, name, lat, lng, detail: [str(p["county"]), str(p["state_code"]) || str(p["state"])].filter(Boolean).join(", "),
      category: cat.replace("populated_place.", ""), distanceMiles: d === null ? null : Math.round((d / 1609.344) * 10) / 10 }];
  });
}

export async function nearbyCommunities(lng: number, lat: number, meters: number): Promise<GeoPlace[]> {
  const data = (await call("/v2/places", {
    categories: "populated_place.city,populated_place.town,populated_place.village,populated_place.hamlet",
    filter: `circle:${lng},${lat},${meters}`, bias: `proximity:${lng},${lat}`, limit: "100",
  })) as { features?: { properties?: Props }[] };
  return places(data.features);
}

/**
 * Neighborhoods/districts inside a city: every populated_place sub-category, queried both by the
 * place's boundary and by its outline's bounding box (merged), kept only when inside the outline.
 * Cities, towns and villages are communities, not neighborhoods, so they are dropped.
 */
export async function neighborhoodsWithin(placeId: string, lng: number | null = null, lat: number | null = null): Promise<GeoPlace[]> {
  const outline = await placeOutline(placeId).catch(() => null);
  const box = outline ? bbox(outline) : null;
  const area = box ? `rect:${box[0]},${box[3]},${box[2]},${box[1]}` : lng !== null && lat !== null ? `circle:${lng},${lat},4000` : null;
  // The generic category and the explicit sub-categories return different sets, so both are queried.
  const cats = ["populated_place", "populated_place.suburb,populated_place.neighbourhood,populated_place.quarter,populated_place.district,populated_place.subdistrict,populated_place.borough"];
  const q = (filter: string, categories: string) =>
    (call("/v2/places", { categories, filter, limit: "500" }).catch(() => ({ features: [] })) as Promise<{ features?: { properties?: Props }[] }>).then((r) => places(r.features));
  const [inside, nearby] = await Promise.all([
    Promise.all(cats.map((c) => q(`place:${placeId}`, c))).then((r) => r.flat()),
    area ? Promise.all(cats.map((c) => q(area, c))).then((r) => r.flat()) : Promise.resolve([] as GeoPlace[]),
  ]);
  // Geoapify's place filter also returns adjoining municipalities tagged as suburbs, so every result must sit inside the outline.
  const seen = new Set<string>();
  const key = (p: GeoPlace) => p.name.toLowerCase();
  return [...inside, ...nearby]
    .filter((p) => (!outline || pointInShape(p.lng, p.lat, outline)) && !COMMUNITY_CATS.has(p.category) && !seen.has(key(p)) && (seen.add(key(p)), true))
    .sort((x, y) => x.name.localeCompare(y.name));
}

const COMMUNITY_CATS = new Set(["city", "town", "village"]);

/** Polygon/MultiPolygon outline of a place, or null when Geoapify has only a point. */
export async function placeOutline(placeId: string): Promise<unknown> {
  const data = (await call("/v2/place-details", { id: placeId, features: "details" })) as { features?: { geometry?: { type?: string } }[] };
  const g = data.features?.[0]?.geometry;
  return g && (g.type === "Polygon" || g.type === "MultiPolygon") ? g : null;
}

/** Every municipality inside a county (Boundaries API), independent of any radius. */
export async function countyCities(countyPlaceId: string): Promise<GeoPlace[]> {
  const data = (await call("/v1/boundaries/consists-of", { id: countyPlaceId, geometry: "point" })) as { features?: { properties?: Props }[] };
  return places(data.features).sort((a, b) => a.name.localeCompare(b.name));
}

const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Outline for a discovered city/community. Places discovery often returns the town's centre node
 * (point only); reverse geocoding its point to the containing city recovers the boundary relation.
 */
export async function communityOutline(placeId: string | null, name: string, lng: number | null, lat: number | null): Promise<{ placeId: string | null; shape: unknown }> {
  if (placeId) {
    const shape = await placeOutline(placeId).catch(() => null);
    if (shape) return { placeId, shape };
  }
  if (lng === null || lat === null) return { placeId, shape: null };
  const rev = (await call("/v1/geocode/reverse", { lat: String(lat), lon: String(lng), type: "city", format: "json" }).catch(() => null)) as { results?: Props[] } | null;
  const hit = rev?.results?.[0];
  const id = hit ? str(hit["place_id"]) : "";
  if (!hit || !id || norm(str(hit["city"]) || str(hit["name"])) !== norm(name)) return { placeId, shape: null };
  const shape = await placeOutline(id).catch(() => null);
  return shape ? { placeId: id, shape } : { placeId, shape: null };
}
