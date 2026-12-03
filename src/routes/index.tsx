import { createFileRoute, notFound } from "@tanstack/react-router";
import { getMarketProbe } from "@/lib/market.functions";
import { MarketPanel } from "@/components/MarketPanel";

export const Route = createFileRoute("/")({
  loader: async () => {
    const probe = await getMarketProbe();
    if (!probe.market) throw notFound();
    return probe;
  },
  head: ({ loaderData }) => {
    const m = loaderData?.market;
    const title = m?.seoTitle ?? m?.displayName ?? "POC";
    const description = m?.seoDescription ?? "Phase 0 technical test page.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        ...(loaderData ? [{ property: "og:url", content: `https://${loaderData.hostname}/` }] : []),
        { name: "twitter:card", content: "summary" },
      ],
      links: loaderData ? [{ rel: "canonical", href: `https://${loaderData.hostname}/` }] : [],
    };
  },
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
