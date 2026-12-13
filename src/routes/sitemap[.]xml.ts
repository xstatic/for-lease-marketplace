import { createFileRoute } from "@tanstack/react-router";

// Per-host sitemap listing only this host's test URLs. Pages stay noindex during the POC.
export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { hostnameFromUrl, resolveMarketByHostname } = await import("@/lib/market.server");
        const host = hostnameFromUrl(request.url);
        const market = await resolveMarketByHostname(host);
        const { lookupDirectoryHost } = await import("@/lib/directory.server");
        const directory = market ? null : await lookupDirectoryHost(host);
        if (directory?.role === "primary") {
          const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://${directory.hostname}/</loc></url>\n</urlset>`;
          return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8" } });
        }
        if (!market || market.kind !== "regional") return new Response("Not found", { status: 404 });
        const urls = ["/", "/poc-check"].map((p) => `  <url><loc>https://${host}${p}</loc></url>`).join("\n");
        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
        return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8" } });
      },
    },
  },
});
