import { createFileRoute } from "@tanstack/react-router";

// Crawling stays allowed so crawlers can see the noindex signals. Mapped market hosts list their own sitemap.
export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { hostnameFromUrl, resolveMarketByHostname } = await import("@/lib/market.server");
        const host = hostnameFromUrl(request.url);
        const market = await resolveMarketByHostname(host);
        const { lookupDirectoryHost } = await import("@/lib/directory.server");
        const directory = market ? null : await lookupDirectoryHost(host);
        const canonicalHost = directory?.role === "primary" ? directory.hostname : host;
        const body = `User-agent: *\nAllow: /\n${market?.kind === "regional" || directory?.role === "primary" ? `Sitemap: https://${canonicalHost}/sitemap.xml\n` : ""}`;
        return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
      },
    },
  },
});
