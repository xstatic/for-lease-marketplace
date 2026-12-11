/** Server-only Geoapify client (geocoding autocomplete, Places discovery, place geometry). */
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

export async function autocompleteCities(text: string): Promise<GeoPlace[]> {
  const data = (await call("/v1/geocode/autocomplete", { text, type: "city", filter: "countrycode:us", format: "json", limit: "8" })) as { results?: Props[] };
  return (data.results ?? []).flatMap((r) => {
    const lat = num(r["lat"]), lng = num(r["lon"]), id = str(r["place_id"]);
    const name = str(r["city"]) || str(r["name"]) || str(r["formatted"]);
    return lat === null || lng === null || !id || !name ? [] : [{ placeId: id, name, lat, lng, detail: str(r["formatted"]), category: str(r["result_type"]), distanceMiles: null }];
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

export async function neighborhoodsWithin(placeId: string): Promise<GeoPlace[]> {
  const data = (await call("/v2/places", {
    categories: "populated_place.suburb,populated_place.neighbourhood,populated_place.quarter",
    filter: `place:${placeId}`, limit: "100",
  })) as { features?: { properties?: Props }[] };
  return places(data.features).sort((a, b) => a.name.localeCompare(b.name));
}

/** Polygon/MultiPolygon outline of a place, or null when Geoapify has only a point. */
export async function placeOutline(placeId: string): Promise<unknown> {
  const data = (await call("/v2/place-details", { id: placeId, features: "details" })) as { features?: { geometry?: { type?: string } }[] };
  const g = data.features?.[0]?.geometry;
  return g && (g.type === "Polygon" || g.type === "MultiPolygon") ? g : null;
}
