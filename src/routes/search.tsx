import { createFileRoute, Link, useNavigate, ClientOnly } from "@tanstack/react-router";
import { z } from "zod";
import { lazy, Suspense, useMemo, useState } from "react";
import { Building2, Home, List, Map as MapIcon, ChevronLeft, ChevronRight } from "lucide-react";
import { searchListings } from "@/lib/listings.functions";
import { pillLabel } from "@/lib/listing-rules";
import { COMMERCIAL_TYPES } from "@/lib/market-content";
import { SiteHeader } from "@/components/SiteChrome";
import { PropertyCard } from "@/components/PropertyCard";
import { Button } from "@/components/ui/button";
import { RateDisplayToggle } from "@/components/RateDisplayToggle";
import { useRateDisplay } from "@/hooks/use-rate-display";

const ListingMap = lazy(() => import("@/components/ListingMap"));

// Zod 4 schemas are Standard Schema, so the router validates them directly. All keys optional.
const searchSchema = z.object({
  category: z.string().max(20).optional(),
  maxPrice: z.number().optional(),
  beds: z.number().optional(),
  baths: z.number().optional(),
  type: z.string().max(40).optional(),
  minSqft: z.number().optional(),
  rate: z.string().max(10).optional(),
  sort: z.string().max(20).optional(),
  page: z.number().optional(),
});

export const Route = createFileRoute("/search")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => searchListings({ data: deps }),
  head: ({ loaderData }) => {
    const name = loaderData?.chrome.shortName;
    const title = name ? `Rentals & Commercial Leases in ${name} | ${loaderData.chrome.displayName}` : "Search listings";
    const description = name ? `Search residential rentals and commercial lease space in ${name}.` : "Search listings.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
        ...(loaderData ? [] : [{ name: "robots", content: "noindex" }]),
      ],
    };
  },
  component: SearchPage,
  errorComponent: ({ error }) => <p className="p-8">Error: {error instanceof Error ? error.message : "unknown"}</p>,
  notFoundComponent: () => <p className="p-8">No market is configured for this address.</p>,
});

const selectClass =
  "mt-1 w-full min-w-0 rounded border border-input bg-background px-2 py-1.5 text-xs font-medium text-foreground focus:outline-hidden focus:ring-2 focus:ring-ring";

function SearchPage() {
  const data = Route.useLoaderData();
  const rawSearch = Route.useSearch();
  const search = { ...rawSearch, category: rawSearch.category === "commercial" ? "commercial" : "residential" } as const;
  const navigate = useNavigate({ from: "/search" });
  const [view, setView] = useState<"list" | "map">("list");
  const [hovered, setHovered] = useState<string | null>(null);
  const commercial = search.category === "commercial";
  const { period } = useRateDisplay();
  const set = (patch: Record<string, string | number | undefined>) =>
    void navigate({ to: ".", search: (prev) => ({ ...prev, ...patch, page: undefined }) });
  const num = (v: string) => (v ? Number(v) : undefined);
  const pins = useMemo(
    () =>
      data.mapRows
        .flatMap((r) => r.lat === null || r.lng === null ? [] : [{ id: r.id, slug: r.slug, lat: r.lat, lng: r.lng, label: pillLabel(r, period), title: r.title }]),
    [data.mapRows, period],
  );
  const openListing = (slug: string) => void navigate({ to: "/l/$slug", params: { slug } });

  return (
    <div className="flex h-dvh flex-col bg-background font-sans text-foreground">
      <SiteHeader chrome={data.chrome} wide />
      <div className="border-b border-border bg-background shadow-xs">
        <form
          aria-label="Search filters"
          onSubmit={(e) => e.preventDefault()}
          className="flex flex-wrap items-end gap-3 px-5 py-3 lg:px-8"
        >
          <div role="tablist" aria-label="Property category" className="grid w-full grid-cols-2 gap-1 rounded-md bg-secondary p-1 lg:w-auto">
            {(["residential", "commercial"] as const).map((cat) => (
              <Button
                key={cat}
                type="button"
                role="tab"
                size="sm"
                aria-selected={search.category === cat}
                variant={search.category === cat ? "default" : "ghost"}
                className={search.category === cat ? "bg-marine text-primary-foreground hover:bg-marine/90" : ""}
                onClick={() => void navigate({ to: ".", search: { category: cat } })}
              >
                {cat === "residential" ? <Home /> : <Building2 />}
                <span className="capitalize">{cat}</span>
              </Button>
            ))}
          </div>
          {commercial ? (
            <>
              <RateDisplayToggle />
              <label className="w-36 text-[10px] font-bold">
                Property Type
                <select aria-label="Property Type" className={selectClass} value={search.type ?? ""} onChange={(e) => set({ type: e.target.value || undefined })}>
                  <option value="">All Types</option>
                  {COMMERCIAL_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </label>
              <label className="w-32 text-[10px] font-bold">
                Minimum Area
                <select aria-label="Minimum Area" className={selectClass} value={search.minSqft ?? ""} onChange={(e) => set({ minSqft: num(e.target.value) })}>
                  <option value="">Any Size</option>
                  <option value="1000">1,000+ Sq Ft</option>
                  <option value="3000">3,000+ Sq Ft</option>
                  <option value="5000">5,000+ Sq Ft</option>
                </select>
              </label>
              <label className="w-36 text-[10px] font-bold">
                Rate Basis
                <select aria-label="Rate Basis" className={selectClass} value={search.rate ?? ""} onChange={(e) => set({ rate: e.target.value || undefined })}>
                  <option value="">All Billing Periods</option>
                  <option value="year">Annual $ / SF</option>
                  <option value="month">Monthly $ / SF</option>
                </select>
              </label>
            </>
          ) : (
            <>
              <label className="w-36 text-[10px] font-bold">
                Price Range
                <select aria-label="Price Range" className={selectClass} value={search.maxPrice ?? ""} onChange={(e) => set({ maxPrice: num(e.target.value) })}>
                  <option value="">Any Price</option>
                  <option value="2500">Up to $2,500 / mo</option>
                  <option value="3000">Up to $3,000 / mo</option>
                  <option value="5000">Up to $5,000 / mo</option>
                </select>
              </label>
              <label className="w-20 text-[10px] font-bold">
                Beds
                <select aria-label="Beds" className={selectClass} value={search.beds ?? ""} onChange={(e) => set({ beds: num(e.target.value) })}>
                  <option value="">Any</option>
                  {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}+</option>)}
                </select>
              </label>
              <label className="w-20 text-[10px] font-bold">
                Baths
                <select aria-label="Baths" className={selectClass} value={search.baths ?? ""} onChange={(e) => set({ baths: num(e.target.value) })}>
                  <option value="">Any</option>
                  {[1, 2, 3].map((n) => <option key={n} value={n}>{n}+</option>)}
                </select>
              </label>
            </>
          )}
          <label className="w-44 text-[10px] font-bold">
            Sort By
            <select aria-label="Sort By" className={selectClass} value={search.sort ?? "newest"} onChange={(e) => set({ sort: e.target.value === "newest" ? undefined : e.target.value })}>
              <option value="newest">Featured & Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              {commercial && <option value="psf_asc">$/SF: Low to High</option>}
              {commercial && <option value="psf_desc">$/SF: High to Low</option>}
            </select>
          </label>
          <Button type="button" variant="link" size="sm" onClick={() => void navigate({ to: ".", search: { category: search.category } })}>
            Clear filters
          </Button>
        </form>
      </div>

      <div className="grid min-h-0 flex-1 lg:grid-cols-2">
        <section
          aria-label="Listing results"
          className={`min-h-0 overflow-y-auto px-5 py-5 lg:block lg:px-8 ${view === "list" ? "block" : "hidden"}`}
        >
          <div className="mb-4 flex items-end justify-between gap-3">
            <h1 className="font-display text-xl font-bold sm:text-2xl">
              {commercial ? "Commercial Leases" : "Residential Rentals"} in {data.chrome.shortName}
            </h1>
            <p className="shrink-0 text-xs font-semibold text-muted-foreground" data-testid="result-count">
              {data.total} {data.total === 1 ? "listing" : "listings"}
            </p>
          </div>
          {data.rows.length ? (
            <div className="grid gap-5 sm:grid-cols-2">
              {data.rows.map((l) => (
                <PropertyCard key={l.id} listing={l} highlighted={hovered === l.id} onHover={setHovered} />
              ))}
            </div>
          ) : (
            <div className="border-y border-border py-10 text-sm text-muted-foreground">
              No properties match these selections.
            </div>
          )}
          {data.pages > 1 && (
            <nav aria-label="Pagination" className="mt-6 flex items-center justify-center gap-2">
              <Button variant="outline" size="sm" disabled={data.page <= 1} asChild={data.page > 1}>
                {data.page > 1 ? (
                  <Link to="." search={(prev) => ({ ...prev, page: data.page - 1 })}><ChevronLeft />Previous</Link>
                ) : (
                  <span><ChevronLeft />Previous</span>
                )}
              </Button>
              <span className="text-xs font-semibold">Page {data.page} of {data.pages}</span>
              <Button variant="outline" size="sm" disabled={data.page >= data.pages} asChild={data.page < data.pages}>
                {data.page < data.pages ? (
                  <Link to="." search={(prev) => ({ ...prev, page: data.page + 1 })}>Next<ChevronRight /></Link>
                ) : (
                  <span>Next<ChevronRight /></span>
                )}
              </Button>
            </nav>
          )}
          <p className="mt-8 border-t border-border pt-4 text-[10px] text-muted-foreground">
            Listings include landlord, agent and unclaimed inventory. © {new Date().getFullYear()} X-Static Media Group.
          </p>
        </section>
        <section
          aria-label="Map"
          className={`relative min-h-0 border-l border-border lg:block ${view === "map" ? "block" : "hidden"}`}
        >
          <ClientOnly fallback={<div className="h-full w-full bg-secondary" />}>
            <Suspense fallback={<div className="h-full w-full bg-secondary" />}>
              <ListingMap pins={pins} highlightedId={hovered} onSelect={openListing} />
            </Suspense>
          </ClientOnly>
        </section>
      </div>
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[1000] flex justify-center lg:hidden">
        <Button className="pointer-events-auto rounded-full bg-marine px-5 shadow-search hover:bg-marine/90" onClick={() => setView(view === "list" ? "map" : "list")}>
          {view === "list" ? <><MapIcon />Map</> : <><List />List</>}
        </Button>
      </div>
    </div>
  );
}
