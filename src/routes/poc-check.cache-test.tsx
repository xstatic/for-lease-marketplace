import { createFileRoute, notFound } from "@tanstack/react-router";
import { getMarketProbe } from "@/lib/market.functions";
import { MarketPanel } from "@/components/MarketPanel";

export const Route = createFileRoute("/poc-check/cache-test")({
  loader: async () => {
    const probe = await getMarketProbe();
    if (!probe.market) throw notFound();
    return probe;
  },
  head: () => ({
    meta: [
      { title: "POC cache test" },
      { name: "description", content: "Phase 0 diagnostics page." },
      { property: "og:title", content: "POC cache test" },
      { property: "og:description", content: "Phase 0 diagnostics page." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CacheTest,
  errorComponent: ({ error }) => <p className="p-8">Error: {error instanceof Error ? error.message : "unknown"}</p>,
  notFoundComponent: () => <p className="p-8">No market is configured for this address.</p>,
});

function CacheTest() {
  return <MarketPanel probe={Route.useLoaderData()} label="cache test (public, s-maxage=60, Vary: Host)" />;
}
