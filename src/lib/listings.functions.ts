import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { notFound } from "@tanstack/react-router";
import { z } from "zod";
import { applySearch, detailPubliclyVisible, paginate, savedListingEligible, type ListingCardData } from "./listing-rules";
import { detailVisibleFor } from "./listing-editor-rules";

const filtersSchema = z.object({
  category: z.string().max(20).optional(),
  maxPrice: z.number().nonnegative().optional(),
  beds: z.number().nonnegative().optional(),
  baths: z.number().nonnegative().optional(),
  type: z.string().max(40).optional(),
  minSqft: z.number().nonnegative().optional(),
  rate: z.string().max(10).optional(),
  sort: z.string().max(20).optional(),
  page: z.number().optional(),
});

export const searchListings = createServerFn({ method: "GET" })
  .inputValidator((d) => filtersSchema.parse(d))
  .handler(async ({ data }) => {
    const { servableMarket, marketChrome, activeListings } = await import("./public-market.server");
    const ctx = await servableMarket(getRequest());
    if (!ctx) throw notFound();
    const [chrome, rows] = await Promise.all([marketChrome(ctx.market, ctx.hostname), activeListings(ctx.market.id)]);
    const matched = applySearch(rows, data);
    const pageData = paginate(matched, data.page);
    // Map shows every match; the list paginates.
    return { chrome, ...pageData, mapRows: matched };
  });

export const getListingDetail = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ slug: z.string().min(1).max(200) }).parse(d))
  .handler(async ({ data }) => {
    const { servableMarket, marketChrome, LISTING_CARD_SELECT, toCard } = await import("./public-market.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const request = getRequest();
    const ctx = await servableMarket(request);
    if (!ctx) throw notFound();
    // Admin mode only for a verified Master Admin; View as Visitor gets anonymous visibility rules.
    const { requestViewerMode } = await import("./admin-listings.server");
    const { mode } = await requestViewerMode(request);
    const { data: row, error } = await supabaseAdmin
      .from("listings")
      .select(`${LISTING_CARD_SELECT}, description, is_mixed_use, attributes, expires_at, parent_id`)
      .eq("market_id", ctx.market.id)
      .eq("slug", data.slug)
      .maybeSingle();
    if (error) throw new Error("Listing unavailable");
    if (!row) throw notFound();
    const raw = row as unknown as Parameters<typeof toCard>[0] & {
      description: string | null; is_mixed_use: boolean; attributes: unknown;
      published_at: string | null; expires_at: string | null; parent_id: string | null;
    };
    if (!detailVisibleFor(raw, mode)) throw notFound();
    const [chrome, children, parent] = await Promise.all([
      marketChrome(ctx.market, ctx.hostname),
      supabaseAdmin.from("listings").select(LISTING_CARD_SELECT).eq("market_id", ctx.market.id).eq("parent_id", raw.id).order("created_at"),
      raw.parent_id
        ? supabaseAdmin.from("listings").select("slug, title, status, published_at").eq("market_id", ctx.market.id).eq("id", raw.parent_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    const attrs = raw.attributes && typeof raw.attributes === "object" && !Array.isArray(raw.attributes) ? (raw.attributes as Record<string, unknown>) : {};
    const amenities = Array.isArray(attrs["amenities"]) ? (attrs["amenities"] as unknown[]).filter((a): a is string => typeof a === "string") : [];
    const p = parent.data;
    return {
      chrome,
      listing: {
        ...toCard(raw),
        description: raw.description,
        is_mixed_use: raw.is_mixed_use,
        expires_at: raw.expires_at,
        amenities,
      },
      viewerMode: mode,
      publiclyVisible: detailPubliclyVisible(raw),
      parent: p && detailVisibleFor(p, mode) ? { slug: p.slug, title: p.title } : null,
      // Child buildings/spaces use the same visibility rule as the detail page, before projection.
      children: ((children.data ?? []) as unknown as Parameters<typeof toCard>[0][])
        .filter((c) => detailVisibleFor(c, mode))
        .map(toCard),
    };
  });

/** Saved / recently viewed listings retain public unavailable inventory within this host's market. */
export const getListingsBySlugs = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ slugs: z.array(z.string().min(1).max(200)).max(50) }).parse(d))
  .handler(async ({ data }) => {
    const { servableMarket, marketChrome, LISTING_CARD_SELECT, toCard } = await import("./public-market.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ctx = await servableMarket(getRequest());
    if (!ctx) throw notFound();
    const chrome = await marketChrome(ctx.market, ctx.hostname);
    if (!data.slugs.length) return { chrome, listings: [] as ListingCardData[] };
    const { data: rows, error } = await supabaseAdmin.from("listings").select(LISTING_CARD_SELECT)
      .eq("market_id", ctx.market.id).in("slug", data.slugs);
    if (error) throw new Error("Saved listings unavailable");
    const visible = ((rows ?? []) as unknown as Parameters<typeof toCard>[0][]).filter(savedListingEligible).map(toCard);
    const bySlug = new Map(visible.map((r) => [r.slug, r] as const));
    const listings = data.slugs.map((s) => bySlug.get(s)).filter((r): r is ListingCardData => Boolean(r));
    return { chrome, listings };
  });
