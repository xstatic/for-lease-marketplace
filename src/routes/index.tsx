import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { getMarketProbe } from "@/lib/market.functions";
import { MarketPanel } from "@/components/MarketPanel";
import { getHomepage } from "@/lib/homepage.functions";
import { MarketHomepage } from "@/components/MarketHomepage";
import hero from "@/assets/home/hero.jpg.asset.json";
import { getManagementHomepage } from "@/lib/management.functions";
import { ManagementHomepage } from "@/components/ManagementHomepage";
import { getComingSoonPage, getFlifHomepage } from "@/lib/public-gate3cd.functions";
import { ComingSoonPage, FlifHomepage } from "@/components/PublicGate3cdPages";

export const Route = createFileRoute("/")({
  loader: async () => {
    const flif = await getFlifHomepage();
    if (flif) return { flif, management: null, comingSoon: null, probe: null, homepage: null };
    const management = await getManagementHomepage();
    if (management) {
      if (management.adminAuthenticated) throw redirect({ to: "/admin", search: {}, replace: true });
      return { flif: null, management, comingSoon: null, probe: null, homepage: null };
    }
    const comingSoon = await getComingSoonPage();
    if (comingSoon) return { flif: null, management: null, comingSoon, probe: null, homepage: null };
    const probe = await getMarketProbe();
    if (!probe.market) throw notFound();
    const homepage = await getHomepage();
    return { flif: null, management: null, comingSoon: null, probe, homepage };
  },
  head: ({ loaderData }) => {
    if (loaderData?.flif) {
      const title = "For Lease In Florida | A Florida Rental Marketplace";
      const description = "Discover local Florida rental marketplaces and choose regional or statewide rental updates.";
      return {
        meta: [
          { title }, { name: "description", content: description },
          { property: "og:title", content: title }, { property: "og:description", content: description },
          { property: "og:type", content: "website" }, { property: "og:url", content: "https://forleaseinflorida.com/" },
          { name: "twitter:card", content: "summary" }, { name: "robots", content: "index, follow" },
        ],
        links: [{ rel: "canonical", href: "https://forleaseinflorida.com/" }],
      };
    }
    if (loaderData?.comingSoon) {
      const title = `Coming Soon | ${loaderData.comingSoon.marketName}`;
      const description = loaderData.comingSoon.description;
      return {
        meta: [
          { title }, { name: "description", content: description },
          { property: "og:title", content: title }, { property: "og:description", content: description },
          { property: "og:type", content: "website" }, { property: "og:url", content: `https://${loaderData.comingSoon.hostname}/` },
          { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex, nofollow" },
          { property: "og:image", content: loaderData.comingSoon.imageUrl || hero.url }, { name: "twitter:image", content: loaderData.comingSoon.imageUrl || hero.url },
        ],
        links: [{ rel: "canonical", href: `https://${loaderData.comingSoon.hostname}/` }],
      };
    }
    if (loaderData?.management) {
      const title = "For Lease Manager";
      const description = "Sign in to For Lease Manager and browse the regional marketplace directory.";
      return {
        meta: [
          { title }, { name: "description", content: description },
          { property: "og:title", content: title }, { property: "og:description", content: description },
          { property: "og:type", content: "website" }, { property: "og:url", content: `https://${loaderData.management.hostname}/` },
          { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex, nofollow" },
        ],
        links: [{ rel: "canonical", href: `https://${loaderData.management.hostname}/` }],
      };
    }
    const m = loaderData?.probe?.market;
    const title = m?.seoTitle ?? m?.displayName ?? "POC";
    const description = m?.seoDescription ?? "Phase 0 technical test page.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        ...(loaderData?.probe ? [{ property: "og:url", content: `https://${loaderData.probe.hostname}/` }] : []),
        { name: "twitter:card", content: "summary" },
        ...(loaderData?.homepage ? [{ property: "og:image", content: hero.url }, { name: "twitter:image", content: hero.url }] : []),
      ],
      links: loaderData?.probe ? [{ rel: "canonical", href: `https://${loaderData.probe.hostname}/` }] : [],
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
  if (data.flif) return <FlifHomepage data={data.flif} />;
  if (data.management) return <ManagementHomepage data={data.management} />;
  if (data.comingSoon) return <ComingSoonPage data={data.comingSoon} />;
  if (!data.probe) return null;
  return data.homepage ? (
    <MarketHomepage data={data.homepage} />
  ) : (
    <MarketPanel probe={data.probe} label="home" />
  );
}

function UnknownHost() {
  return <p className="p-8">No market is configured for this address.</p>;
}
