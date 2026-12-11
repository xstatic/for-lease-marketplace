import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { CommandShell } from "@/components/admin/CommandShell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getMarketConfig } from "@/lib/market-manager.functions";
import { GeneralTab, BrandingTab, EmailTab, SeoTab } from "@/components/admin/market/SettingsTabs";
import { GeographyTab } from "@/components/admin/market/GeographyTab";

const TABS = ["general", "geography", "branding", "email", "seo"] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/admin/markets/$slug")({
  validateSearch: (s: Record<string, unknown>): { tab?: string } =>
    typeof s["tab"] === "string" && s["tab"] ? { tab: s["tab"] } : {},
  loader: async ({ params }) => {
    const data = await getMarketConfig({ data: { slug: params.slug } });
    if (!data) throw redirect({ to: "/", replace: true });
    return data;
  },
  head: ({ loaderData }) => {
    const t = `${loaderData?.market.geographic_name ?? "Marketplace"} | Market Manager`;
    return { meta: [
      { title: t }, { name: "description", content: "Configure a regional marketplace." },
      { property: "og:title", content: t }, { property: "og:description", content: "Configure a regional marketplace." },
      { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ] };
  },
  component: MarketConfigPage,
  errorComponent: ({ error }) => <div className="p-8"><p>{error instanceof Error ? error.message : "Something went wrong"}</p><Link to="/admin/markets" search={{}} className="text-primary underline">Back to Market Manager</Link></div>,
  notFoundComponent: () => <p className="p-8">Marketplace not found.</p>,
});

const LABELS: Record<Tab, string> = { general: "General", geography: "Geography", branding: "Branding", email: "Email", seo: "SEO" };

function MarketConfigPage() {
  const data = Route.useLoaderData();
  const { tab: raw } = Route.useSearch();
  const tab: Tab = (TABS as readonly string[]).includes(raw ?? "") ? (raw as Tab) : "general";
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <CommandShell title={data.market.geographic_name} markets={data.markets} scope={data.market.slug}
      onScopeChange={(v) => {
        if (v === "all") void navigate({ to: "/admin/markets", search: {} });
        else void navigate({ to: "/admin/markets/$slug", params: { slug: v }, search: { tab } });
      }}>
      <Link to="/admin/markets" search={{}} className="text-sm text-muted-foreground hover:text-foreground">← Market Manager</Link>
      <Tabs key={data.market.slug} value={tab} onValueChange={(v) => void navigate({ to: ".", search: { tab: v }, replace: true })} className="mt-4">
        <TabsList className="flex h-auto w-full flex-wrap justify-start">
          {TABS.map((t) => <TabsTrigger key={t} value={t}>{LABELS[t]}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="general"><GeneralTab data={data} /></TabsContent>
        <TabsContent value="geography"><GeographyTab data={data} /></TabsContent>
        <TabsContent value="branding"><BrandingTab data={data} /></TabsContent>
        <TabsContent value="email"><EmailTab data={data} /></TabsContent>
        <TabsContent value="seo"><SeoTab data={data} /></TabsContent>
      </Tabs>
    </CommandShell>
  );
}
