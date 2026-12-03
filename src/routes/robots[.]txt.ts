import { createFileRoute } from "@tanstack/react-router";

// Crawling stays allowed so crawlers can see the noindex signals; no sitemap during the POC.
export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: () =>
        new Response("User-agent: *\nAllow: /\n", {
          headers: { "content-type": "text/plain; charset=utf-8" },
        }),
    },
  },
});
