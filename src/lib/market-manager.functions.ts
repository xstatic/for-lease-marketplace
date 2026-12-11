import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { MARKET_STATUSES } from "./market-manager-rules";

const slug = z.string().trim().min(1).max(80);
const kind = z.enum(["community", "neighborhood"]);
const uuid = z.string().uuid();
const place = z.object({ placeId: z.string().min(1).max(200), name: z.string().trim().min(1).max(120), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
const text = (max: number) => z.string().trim().max(max).nullable().optional();

async function admin() {
  const { requireCommandAdmin } = await import("./market-manager.server");
  await requireCommandAdmin(getRequest());
  return import("./market-manager.server");
}

export const getMarketManager = createServerFn({ method: "GET" }).handler(async () => {
  try { const s = await admin(); return { markets: await s.listMarkets() }; } catch (e) {
    if (e instanceof Error && e.message === "Forbidden") return null; throw e;
  }
});

export const getMarketConfig = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ slug }).parse(d))
  .handler(async ({ data }) => {
    let s;
    try { s = await admin(); } catch { return null; }
    const [detail, markets] = await Promise.all([s.marketDetail(data.slug), s.listMarkets()]);
    return { ...detail, markets: markets.map((m) => ({ slug: m.slug, name: m.name })) };
  });

export const createMarketplace = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ domain: z.string().trim().min(3).max(253) }).parse(d))
  .handler(async ({ data }) => (await admin()).createMarket(data.domain));

export const updateMarketplace = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    slug,
    patch: z.object({
      display_name: z.string().trim().min(2).max(80).optional(),
      brand_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      email_from_name: text(80), email_from_address: z.string().trim().email().max(254).nullable().optional(),
      seo_title: text(70), seo_description: text(170),
    }),
  }).parse(d))
  .handler(async ({ data }) => {
    const { display_name, brand_color, ...rest } = data.patch;
    const patch: import("./market-manager.server").MarketPatch = Object.fromEntries(
      Object.entries(rest).filter(([, v]) => v !== undefined).map(([k, v]) => [k, v === "" ? null : v]));
    if (display_name) patch.display_name = display_name;
    if (brand_color) patch.brand_color = brand_color;
    return (await admin()).updateMarket(data.slug, patch);
  });

export const setMarketplaceStatus = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug, status: z.enum(MARKET_STATUSES) }).parse(d))
  .handler(async ({ data }) => (await admin()).setStatus(data.slug, data.status));

export const recheckMarketDomain = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug, hostname: z.string().trim().min(4).max(253) }).parse(d))
  .handler(async ({ data }) => (await admin()).recheckDomain(data.slug, data.hostname));

export const searchPrimaryLocation = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ text: z.string().trim().min(2).max(100) }).parse(d))
  .handler(async ({ data }) => {
    const s = await admin();
    try { return { results: await s.searchPlaces(data.text) }; } catch (e) { return { results: [], error: e instanceof Error ? e.message : "Search failed" }; }
  });

export const savePrimaryLocation = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug, place: place.extend({ kind: z.enum(["city", "county", "region"]) }), radius: z.number().int().min(1).max(100) }).parse(d))
  .handler(async ({ data }) => (await admin()).setPrimaryLocation(data.slug, data.place, data.radius));

export const discoverLocations = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug, kind, parentId: uuid.nullable() }).parse(d))
  .handler(async ({ data }) => {
    const s = await admin();
    try { return await s.discover(data.slug, data.kind, data.parentId); } catch (e) { return { error: e instanceof Error ? e.message : "Discovery failed", results: [] }; }
  });

export const importLocations = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug, kind, parentId: uuid.nullable(), items: z.array(place).min(1).max(100) }).parse(d))
  .handler(async ({ data }) => (await admin()).importLocations(data.slug, data.kind, data.parentId, data.items));

export const addLocations = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug, kind, parentId: uuid.nullable(), names: z.array(z.string().trim().min(1).max(120)).min(1).max(200) }).parse(d))
  .handler(async ({ data }) => (await admin()).addManual(data.slug, data.kind, data.parentId, data.names));

export const editLocation = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug, id: uuid, name: z.string().trim().min(1).max(120).optional(), parentId: uuid.nullable().optional() }).parse(d))
  .handler(async ({ data }) => {
    const patch: { name?: string; parentId?: string | null } = {};
    if (data.name !== undefined) patch.name = data.name;
    if (data.parentId !== undefined) patch.parentId = data.parentId;
    return (await admin()).updateLocation(data.slug, data.id, patch);
  });

export const removeLocation = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug, id: uuid }).parse(d))
  .handler(async ({ data }) => (await admin()).deleteLocation(data.slug, data.id));

export const generateMarketBoundary = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug }).parse(d))
  .handler(async ({ data }) => (await admin()).generateBoundary(data.slug));

export const uploadMarketBoundary = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug, geojson: z.unknown() }).parse(d))
  .handler(async ({ data }) => (await admin()).uploadBoundary(data.slug, data.geojson));

export const recoverLocationOutlines = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug }).parse(d))
  .handler(async ({ data }) => (await admin()).recoverOutlines(data.slug));

export const setLocationIncluded = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug, id: uuid, include: z.boolean() }).parse(d))
  .handler(async ({ data }) => (await admin()).setIncluded(data.slug, data.id, data.include));

export type MarketConfig = NonNullable<Awaited<ReturnType<typeof getMarketConfig>>>;
