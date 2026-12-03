import { createFileRoute, notFound } from "@tanstack/react-router";
import { getMarketProbe } from "@/lib/market.functions";
import { MarketPanel } from "@/components/MarketPanel";

export const Route = createFileRoute("/")({
  loader: async () => {
    const probe = await getMarketProbe();
    if (!probe.market) throw notFound();
    return probe;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData?.market ? `${loaderData.market.displayName} (POC)` : "POC" },
      { name: "description", content: "Phase 0 technical test page." },
      { property: "og:title", content: "POC test page" },
      { property: "og:description", content: "Phase 0 technical test page." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
  errorComponent: ({ error }) => <p className="p-8">Error: {error instanceof Error ? error.message : "unknown"}</p>,
  notFoundComponent: UnknownHost,
});

function Index() {
  return <MarketPanel probe={Route.useLoaderData()} label="home" />;
}

function UnknownHost() {
  return <p className="p-8">No market is configured for this address.</p>;
}
