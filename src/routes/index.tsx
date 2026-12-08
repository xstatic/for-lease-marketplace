import { createFileRoute, notFound } from "@tanstack/react-router";
import { getMarketProbe } from "@/lib/market.functions";
import { MarketPanel } from "@/components/MarketPanel";
import { getHomepage } from "@/lib/homepage.functions";
import { MarketHomepage } from "@/components/MarketHomepage";
import hero from "@/assets/home/hero.jpg.asset.json";

export const Route = createFileRoute("/")({
  loader: async () => {
    const probe = await getMarketProbe();
    if (!probe.market) throw notFound();
    const homepage = await getHomepage();
    return { ...probe, homepage };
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
        ...(loaderData?.homepage ? [{ property: "og:image", content: hero.url }, { name: "twitter:image", content: hero.url }] : []),
      ],
      links: loaderData ? [{ rel: "canonical", href: `https://${loaderData.hostname}/` }] : [],
    };
  },
  component: Index,
  errorComponent: ({ error }) => (
    <p className="p-8">Error: {error instanceof Error ? error.message : "unknown"}</p>
  ),
  notFoundComponent: UnknownHost,
});

function Index() {
  const data = Route.useLoaderData();
  return data.homepage ? (
    <MarketHomepage data={data.homepage} />
  ) : (
    <MarketPanel probe={data} label="home" />
  );
}

function UnknownHost() {
  return <p className="p-8">No market is configured for this address.</p>;
}
