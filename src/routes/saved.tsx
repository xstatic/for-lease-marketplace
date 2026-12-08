import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getListingsBySlugs } from "@/lib/listings.functions";
import { useFavorites, useRecentlyViewed } from "@/hooks/use-saved-listings";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";
import { PropertyCard } from "@/components/PropertyCard";
import { Button } from "@/components/ui/button";
import type { ListingCardData } from "@/lib/listing-rules";
import { RateDisplayToggle } from "@/components/RateDisplayToggle";

export const Route = createFileRoute("/saved")({
  loader: () => getListingsBySlugs({ data: { slugs: [] } }),
  head: ({ loaderData }) => {
    const title = loaderData ? `Saved & Recently Viewed | ${loaderData.chrome.displayName}` : "Saved listings";
    const description = "Listings you saved or viewed on this device. No account needed.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: SavedPage,
  errorComponent: ({ error }) => <p className="p-8">Error: {error instanceof Error ? error.message : "unknown"}</p>,
  notFoundComponent: () => <p className="p-8">No market is configured for this address.</p>,
});

function SavedPage() {
  const { chrome } = Route.useLoaderData();
  const { favorites } = useFavorites();
  const { recent, clear } = useRecentlyViewed();
  const fetchBySlugs = useServerFn(getListingsBySlugs);
  const slugs = [...new Set([...favorites, ...recent])];
  const { data, isPending } = useQuery({
    queryKey: ["saved-listings", chrome.hostname, slugs],
    queryFn: () => fetchBySlugs({ data: { slugs } }),
    enabled: slugs.length > 0,
  });
  const bySlug = new Map((data?.listings ?? []).map((l) => [l.slug, l] as const));
  const pick = (list: string[]) => list.map((s) => bySlug.get(s)).filter((l): l is ListingCardData => Boolean(l));
  const loading = slugs.length > 0 && isPending;

  return (
    <div className="bg-background font-sans text-foreground">
      <SiteHeader chrome={chrome} />
      <main className="mx-auto max-w-7xl space-y-12 px-5 py-10 lg:px-8">
        {data?.listings.some((l) => l.category === "commercial") && <RateDisplayToggle />}
        <Section title="Saved Listings" empty="You haven't saved any listings yet. Tap the heart on a listing to save it on this device." loading={loading} rows={pick(favorites)} />
        <Section
          title="Recently Viewed"
          empty="Listings you open will appear here."
          loading={loading}
          rows={pick(recent)}
          action={recent.length ? <Button variant="link" size="sm" onClick={clear}>Clear history</Button> : null}
        />
        <p className="text-xs text-muted-foreground">
          Saved listings and history are stored only in this browser for {chrome.shortName}. No account is required.{" "}
          <Link to="/search" className="font-semibold text-primary">Browse listings</Link>
        </p>
      </main>
      <SiteFooter chrome={chrome} />
    </div>
  );
}

function Section(p: { title: string; empty: string; loading: boolean; rows: ListingCardData[]; action?: ReactNode }) {
  return (
    <section>
      <div className="mb-5 flex items-end justify-between gap-4">
        <h1 className="font-display text-2xl font-bold sm:text-3xl">{p.title}</h1>
        {p.action}
      </div>
      {p.loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : p.rows.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{p.rows.map((l) => <PropertyCard key={l.id} listing={l} />)}</div>
      ) : (
        <p className="border-y border-border py-8 text-sm text-muted-foreground">{p.empty}</p>
      )}
    </section>
  );
}
