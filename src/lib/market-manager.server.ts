import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import { adminSessionFromCookie } from "./domain-session.server";
import { requireManagementHost } from "./management.server";
import { geographicMarketName } from "./market-names";
import * as geo from "./geoapify.server";
import { verifyMarketDomains } from "./domain-verify.server";
import { isFreshVerification, isVerifiableHostname } from "./domain-verify-rules";
import {
  DEFAULT_RADIUS_MILES, displayNameFromDomain, milesToMeters, normalizeDomain, slugFromDomain, slugify,
  screenDiscovery, toMultiPolygon, transitionBlockers, type MarketStatus, type PrimaryKind,
} from "./market-manager-rules";

/** Management host + verified Master Admin session bound to that host's market. */
export async function requireCommandAdmin(request: Request) {
  let host;
  try { host = await requireManagementHost(request.url); } catch { throw new Error("Forbidden"); }
  const session = await adminSessionFromCookie(request);
  if (!session || session.market.id !== host.market.id) throw new Error("Forbidden");
  return { host, session };
}

const COLS = "id, slug, display_name, brand_color, status, kind, email_from_name, email_from_address, seo_title, seo_description, primary_location_name, primary_location_place_id, primary_location_kind, discovery_radius_miles, created_at";

async function primaryDomains(ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const { data, error } = await supabaseAdmin.from("market_domains").select("hostname, market_id").eq("role", "primary").in("market_id", ids);
  if (error) throw new Error("Domains unavailable");
  return new Map((data ?? []).map((d) => [d.market_id, d.hostname]));
}

export async function listMarkets() {
  const { data, error } = await supabaseAdmin.from("markets").select(COLS).eq("kind", "regional").order("display_name");
  if (error) throw new Error("Marketplaces unavailable");
  const rows = data ?? [];
  const domains = await primaryDomains(rows.map((r) => r.id));
  const { data: locs } = rows.length
    ? await supabaseAdmin.from("market_locations").select("market_id, kind").in("market_id", rows.map((r) => r.id))
    : { data: [] };
  return rows.map((r) => ({
    slug: r.slug, name: geographicMarketName(r.display_name), status: r.status, domain: domains.get(r.id) ?? null,
    primaryLocation: r.primary_location_name,
    communities: (locs ?? []).filter((l) => l.market_id === r.id && l.kind === "community").length,
    neighborhoods: (locs ?? []).filter((l) => l.market_id === r.id && l.kind === "neighborhood").length,
  }));
}

export async function createMarket(domainInput: string) {
  const domain = normalizeDomain(domainInput);
  if (!domain) return { error: "Enter a valid domain, for example orlandoforlease.com" } as const;
  const www = `www.${domain}`;
  if (!isVerifiableHostname(domain) || !isVerifiableHostname(www)) return { error: "Enter a valid public domain" } as const;
  const { data: taken } = await supabaseAdmin.from("market_domains").select("hostname").in("hostname", [domain, www]);
  if (taken?.length) return { error: "That domain is already assigned to a marketplace" } as const;
  const base = slugFromDomain(domain);
  const { data: slugs } = await supabaseAdmin.from("markets").select("slug").like("slug", `${base}%`);
  const used = new Set((slugs ?? []).map((s) => s.slug));
  let slug = base;
  for (let i = 2; used.has(slug); i++) slug = `${base}-${i}`;
  const name = displayNameFromDomain(domain);
  const { data: m, error } = await supabaseAdmin.from("markets").insert({
    slug, display_name: name, status: "draft", kind: "regional", seo_title: name,
    email_from_name: name, email_from_address: `no-reply@${domain}`, discovery_radius_miles: DEFAULT_RADIUS_MILES,
  }).select("id, slug").single();
  if (error || !m) return { error: "Marketplace could not be created" } as const;
  const { error: dErr } = await supabaseAdmin.from("market_domains").insert([
    { hostname: domain, market_id: m.id, role: "primary" }, { hostname: www, market_id: m.id, role: "redirect" },
  ]);
  if (dErr) {
    await supabaseAdmin.from("markets").delete().eq("id", m.id);
    return { error: "Domain could not be assigned" } as const;
  }
  // Creation never depends on the result; it only records Provisioned / Unprovisioned.
  const checks = await verifyMarketDomains(m.id).catch(() => []);
  return { slug: m.slug, provisioned: checks.find((c) => c.hostname === domain)?.ok === true } as const;
}

export async function recheckDomain(slug: string, hostname: string) {
  const m = await marketBySlug(slug);
  const [c] = await verifyMarketDomains(m.id, hostname.toLowerCase());
  if (!c) return { error: "Domain not found for this marketplace" } as const;
  return { ok: c.ok, message: c.error } as const;
}

async function marketBySlug(slug: string) {
  const { data, error } = await supabaseAdmin.from("markets").select(COLS).eq("slug", slug).eq("kind", "regional").maybeSingle();
  if (error) throw new Error("Marketplace unavailable");
  if (!data) throw new Error("Marketplace not found");
  return data;
}

export type GeoLocation = { id: string; kind: "community" | "neighborhood"; name: string; slug: string; parent_id: string | null; place_id: string | null; source: string; has_boundary: boolean; is_primary: boolean; include_in_boundary: boolean; lng: number | null; lat: number | null };
type Geography = { boundary: Json | null; primary: { lng: number; lat: number; kind: PrimaryKind | null; has_boundary: boolean } | null; locations: GeoLocation[] };

async function geography(id: string): Promise<Geography> {
  const { data, error } = await supabaseAdmin.rpc("admin_market_geography", { _market: id });
  if (error) throw new Error("Geography unavailable");
  return data as unknown as Geography;
}

export async function marketDetail(slug: string) {
  const m = await marketBySlug(slug);
  const [{ data: domains }, g] = await Promise.all([
    supabaseAdmin.from("market_domains").select("hostname, role, verification_status, verified_at, last_checked_at, verification_error").eq("market_id", m.id).order("role"),
    geography(m.id),
  ]);
  return { market: { ...m, geographic_name: geographicMarketName(m.display_name) }, domains: domains ?? [], geography: g };
}

export type MarketPatch = { display_name?: string; brand_color?: string } & Partial<Record<"email_from_name" | "email_from_address" | "seo_title" | "seo_description", string | null>>;

export async function updateMarket(slug: string, patch: MarketPatch) {
  const m = await marketBySlug(slug);
  if (patch.email_from_address) {
    const domain = (await primaryDomains([m.id])).get(m.id);
    if (domain && !patch.email_from_address.toLowerCase().endsWith(`@${domain}`)) return { error: `Sender address must end with @${domain}` } as const;
  }
  const { error } = await supabaseAdmin.from("markets").update(patch).eq("id", m.id);
  if (error) return { error: "Changes could not be saved" } as const;
  return { ok: true } as const;
}

export async function setStatus(slug: string, target: MarketStatus) {
  const m = await marketBySlug(slug);
  const [domain, g] = await Promise.all([primaryDomains([m.id]).then((d) => d.get(m.id) ?? null), geography(m.id)]);
  // Prelaunch/Live need a fresh, successful check of the primary domain, run now.
  let verified = false;
  if (domain && target !== m.status && (target === "prelaunch" || target === "live")) {
    const [c] = await verifyMarketDomains(m.id, domain).catch(() => []);
    const { data: row } = await supabaseAdmin.from("market_domains").select("verified_at").eq("hostname", domain).maybeSingle();
    verified = c?.ok === true && isFreshVerification(row?.verified_at ?? null, Date.now());
  }
  const blockers = transitionBlockers(target, {
    status: m.status, kind: m.kind, displayName: m.display_name, primaryDomain: domain,
    emailFromName: m.email_from_name, emailFromAddress: m.email_from_address,
    hasBoundary: g.boundary !== null, hasPrimaryLocation: g.primary !== null,
    seoTitle: m.seo_title, seoDescription: m.seo_description, primaryDomainVerified: verified,
  });
  if (blockers.length) return { error: "Status not changed", blockers } as const;
  const { error } = await supabaseAdmin.from("markets").update({ status: target }).eq("id", m.id);
  if (error) return { error: "Status could not be changed", blockers: [] } as const;
  return { ok: true } as const;
}

export async function setPrimaryLocation(slug: string, place: { placeId: string; name: string; lat: number; lng: number; kind: PrimaryKind }, radius: number) {
  const m = await marketBySlug(slug);
  // Cities and counties carry an administrative outline; regions (e.g. Florida Keys) use the GeoJSON fallback.
  let placeId = place.placeId, shape: unknown = null;
  if (place.kind === "city") ({ placeId, shape } = await geo.communityOutline(place.placeId, place.name, place.lng, place.lat).then((r) => ({ placeId: r.placeId ?? place.placeId, shape: r.shape })));
  else if (place.kind === "county") shape = await geo.placeOutline(place.placeId).catch(() => null);
  const { error } = await supabaseAdmin.rpc("admin_set_primary_place", {
    _market: m.id, _name: place.name, _place_id: placeId, _kind: place.kind, _lng: place.lng, _lat: place.lat,
    _radius: radius, _boundary: shape as Json, _slug: slugify(place.name) || "primary",
  });
  if (error) { console.error("set primary", error.message); return { error: "Primary Location could not be saved" } as const; }
  return { ok: true, outline: shape !== null } as const;
}

export const searchPlaces = (text: string) => geo.autocompletePlaces(text);

async function existing(marketId: string, kind: "community" | "neighborhood") {
  const { data } = await supabaseAdmin.from("market_locations").select("place_id, slug, parent_id, name").eq("market_id", marketId).eq("kind", kind);
  return data ?? [];
}

export async function discover(slug: string, kind: "community" | "neighborhood", parentId: string | null) {
  const m = await marketBySlug(slug);
  if (kind === "community") {
    const { data } = await supabaseAdmin.from("markets").select("primary_location_place_id, primary_location_kind").eq("id", m.id).single();
    const g = await geography(m.id);
    if (!g.primary || !data?.primary_location_place_id) return { error: "Set the Primary Location first", results: [] } as const;
    const raw = data.primary_location_kind === "county"
      ? await geo.countyCities(data.primary_location_place_id)
      : await geo.nearbyCommunities(g.primary.lng, g.primary.lat, milesToMeters(m.discovery_radius_miles));
    return { results: screenDiscovery(raw, { existing: await existing(m.id, "community"), parentId: null,
      primaryPlaceId: data.primary_location_place_id, primaryName: data.primary_location_kind === "city" ? m.primary_location_name : null }) } as const;
  }
  if (!parentId) return { error: "Choose a city or community", results: [] } as const;
  const { data: parent } = await supabaseAdmin.from("market_locations").select("id, place_id, name").eq("id", parentId).eq("market_id", m.id).eq("kind", "community").maybeSingle();
  if (!parent) return { error: "City or community not found", results: [] } as const;
  if (!parent.place_id) return { error: "This community was added manually, so it cannot be searched. Add its neighborhoods by bulk paste.", results: [] } as const;
  const communities = await existing(m.id, "community");
  const loc = (await geography(m.id)).locations.find((l) => l.id === parent.id);
  const raw = await geo.neighborhoodsWithin(parent.place_id, loc?.lng ?? null, loc?.lat ?? null);
  return { results: screenDiscovery(raw, { existing: await existing(m.id, "neighborhood"), parentId,
    skipNames: [parent.name, ...communities.map((c) => c.name)] }) } as const;
}

const dbMessage = (e: { code?: string; message?: string }, fallback: string) => (e.code === "23514" && e.message ? e.message : fallback);

export async function importLocations(slug: string, kind: "community" | "neighborhood", parentId: string | null,
  items: { placeId: string; name: string; lat: number; lng: number }[]) {
  const m = await marketBySlug(slug);
  const { data: mk } = await supabaseAdmin.from("markets").select("primary_location_place_id, primary_location_name, primary_location_kind").eq("id", m.id).single();
  const fresh = screenDiscovery(items, { existing: await existing(m.id, kind), parentId: kind === "neighborhood" ? parentId : null,
    primaryPlaceId: kind === "community" ? mk?.primary_location_place_id ?? null : null,
    primaryName: kind === "community" && mk?.primary_location_kind === "city" ? mk.primary_location_name : null }).filter((i) => !i.known);
  let outlines = 0, done = 0;
  for (let i = 0; i < fresh.length; i += 4) {
    const batch = fresh.slice(i, i + 4);
    const shapes = kind === "community"
      ? await Promise.all(batch.map((it) => geo.communityOutline(it.placeId, it.name, it.lng, it.lat).catch(() => ({ placeId: it.placeId, shape: null }))))
      : batch.map((it) => ({ placeId: it.placeId, shape: null }));
    for (const [j, it] of batch.entries()) {
      const r = shapes[j] ?? { placeId: it.placeId, shape: null };
      if (r.shape) outlines++;
      const { error } = await supabaseAdmin.rpc("admin_upsert_market_location", {
        _market: m.id, _kind: kind, _name: it.name, _slug: slugify(it.name) || it.placeId.slice(0, 12),
        _parent: (kind === "neighborhood" ? parentId : null) as unknown as string, _place_id: r.placeId ?? it.placeId,
        _lng: it.lng, _lat: it.lat, _boundary: r.shape as Json, _source: "geoapify",
      });
      if (error) return { error: dbMessage(error, "Import failed"), imported: done } as const;
      done++;
    }
  }
  return { imported: done, skipped: items.length - done, outlines } as const;
}

/** Fill missing outlines for imported cities/communities (and the Primary Location) without changing names or links. */
export async function recoverOutlines(slug: string) {
  const m = await marketBySlug(slug);
  const g = await geography(m.id);
  const missing = g.locations.filter((l) => l.kind === "community" && !l.has_boundary && (l.place_id || (l.lng !== null && l.lat !== null)));
  let recovered = 0;
  for (let i = 0; i < missing.length; i += 4) {
    const batch = missing.slice(i, i + 4);
    const shapes = await Promise.all(batch.map((l) => geo.communityOutline(l.place_id, l.name, l.lng, l.lat).catch(() => ({ placeId: null, shape: null }))));
    for (const [j, l] of batch.entries()) {
      const r = shapes[j];
      if (!r?.shape) continue;
      const { error } = await supabaseAdmin.rpc("admin_set_location_outline", { _market: m.id, _id: l.id, _place_id: r.placeId as string, _boundary: r.shape as Json });
      if (!error) recovered++;
    }
  }
  return { recovered, missing: missing.length - recovered } as const;
}

export async function setIncluded(slug: string, id: string, include: boolean) {
  const m = await marketBySlug(slug);
  const { error } = await supabaseAdmin.from("market_locations").update({ include_in_boundary: include }).eq("id", id).eq("market_id", m.id).eq("kind", "community");
  if (error) return { error: "Location could not be saved" } as const;
  return { ok: true } as const;
}

export async function addManual(slug: string, kind: "community" | "neighborhood", parentId: string | null, names: string[]) {
  const m = await marketBySlug(slug);
  for (const name of names) {
    const { error } = await supabaseAdmin.rpc("admin_upsert_market_location", {
      _market: m.id, _kind: kind, _name: name, _slug: slugify(name) || "location",
      _parent: (kind === "neighborhood" ? parentId : null) as unknown as string, _place_id: null as unknown as string,
      _lng: null as unknown as number, _lat: null as unknown as number, _boundary: null as unknown as Json, _source: "manual",
    });
    if (error) return { error: dbMessage(error, "Could not add locations") } as const;
  }
  return { added: names.length } as const;
}

export async function updateLocation(slug: string, id: string, patch: { name?: string; parentId?: string | null }) {
  const m = await marketBySlug(slug);
  const { data: loc } = await supabaseAdmin.from("market_locations").select("id, kind").eq("id", id).eq("market_id", m.id).maybeSingle();
  if (!loc) return { error: "Location not found" } as const;
  const update: { name?: string; parent_id?: string | null } = {};
  if (patch.name !== undefined) update.name = patch.name;
  if (patch.parentId !== undefined) {
    if (loc.kind !== "neighborhood") return { error: "Only neighborhoods have a parent" } as const;
    if (patch.parentId) {
      const { data: p } = await supabaseAdmin.from("market_locations").select("id").eq("id", patch.parentId).eq("market_id", m.id).eq("kind", "community").maybeSingle();
      if (!p) return { error: "Parent must be a city or community in this marketplace" } as const;
    }
    update.parent_id = patch.parentId;
  }
  const { error } = await supabaseAdmin.from("market_locations").update(update).eq("id", id);
  if (error) return { error: "Location could not be saved" } as const;
  return { ok: true } as const;
}

export async function deleteLocation(slug: string, id: string) {
  const m = await marketBySlug(slug);
  const { error } = await supabaseAdmin.from("market_locations").delete().eq("id", id).eq("market_id", m.id);
  if (error) return { error: "Location could not be removed" } as const;
  return { ok: true } as const;
}

export async function generateBoundary(slug: string) {
  const m = await marketBySlug(slug);
  const { data, error } = await supabaseAdmin.rpc("admin_generate_market_boundary", { _market: m.id });
  if (error) return { error: error.code === "23514" ? "Neither the Primary Location nor any included community has an outline yet. Retrieve outlines or upload GeoJSON." : "Boundary could not be generated" } as const;
  return { combined: data } as const;
}

export async function uploadBoundary(slug: string, geojson: unknown) {
  const m = await marketBySlug(slug);
  const shape = toMultiPolygon(geojson);
  if (!shape) return { error: "The file must contain a Polygon or MultiPolygon" } as const;
  const { error } = await supabaseAdmin.rpc("admin_set_market_boundary", { _market: m.id, _geojson: shape as unknown as Json });
  if (error) return { error: "That boundary is not valid" } as const;
  return { ok: true } as const;
}
