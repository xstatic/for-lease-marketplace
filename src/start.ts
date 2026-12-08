import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Phase 0: every response is uncacheable and noindex, except the informational cache-test page.
const CACHE_TEST_PATH = "/poc-check/cache-test";
const pocHeadersMiddleware = createMiddleware().server(async ({ next, request }) => {
  const result = await next();
  const res: Response = result instanceof Response ? result : result.response;
  const headers = res.headers;
  headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  if (new URL(request.url).pathname === CACHE_TEST_PATH) {
    headers.set("Cache-Control", "public, s-maxage=60");
    headers.set("Vary", "Host");
  } else {
    headers.set("Cache-Control", "private, no-store");
  }
  return result;
});

const htmlPage = (status: number, title: string, body: string, extra: Record<string, string> = {}) =>
  new Response(
    `<!doctype html><html><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><title>${title}</title></head><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem"><h1>${title}</h1><p>${body}</p></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", ...extra } },
  );

// Domain role + market lifecycle rules, decided only from the URL's own hostname (see AGENTS.md).
const marketGateMiddleware = createMiddleware().server(async ({ next, request }) => {
  const { hostnameFromUrl, lookupHost, redirectUrl } = await import("./lib/market.server");
  const { decideServing, isManagementPathAllowed, needsTesterCheck } = await import("./lib/market-rules");
  const url = new URL(request.url);
  const { role, redirectToHost, market } = await lookupHost(hostnameFromUrl(request.url));
  if (role === null) return next(); // unknown host: routes answer 404
  if (market?.kind === "management" && role === "primary" && !isManagementPathAllowed(url.pathname)) {
    return htmlPage(404, "Not found", "This page doesn't exist.");
  }
  const status = market?.status ?? null;
  let isTester = false;
  if (market && needsTesterCheck(status, url.pathname)) {
    const { isVerifiedTester } = await import("./lib/tester-gate.server");
    isTester = await isVerifiedTester(request.headers.get("cookie"), market.id, request.url);
  }
  const decision = decideServing({ role, status, pathname: url.pathname, isTester });
  switch (decision.kind) {
    case "redirect":
      return redirectToHost
        ? new Response(null, { status: 301, headers: { Location: redirectUrl(request.url, redirectToHost) } })
        : htmlPage(404, "Not found", "This page doesn't exist.");
    case "not_found":
      return htmlPage(404, "Not found", "This page doesn't exist.");
    case "not_available":
      return htmlPage(404, "Not available", "This site isn't available yet.");
    case "suspended":
      return htmlPage(503, "Temporarily unavailable", "This site is temporarily unavailable. Please check back later.", { "Retry-After": "3600" });
    default:
      return next();
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

// requestMiddleware runs on every request; functionMiddleware only on server functions, where
// client sendContext is unvalidated input. Append to these arrays, never replace them.
// Enabling Lovable Cloud adds functionMiddleware: [attachSupabaseAuth], the bearer token that
// requireSupabaseAuth server functions need. Add it by hand only if Lovable Cloud or a
// user-managed Supabase project is connected, no middleware here sets Authorization, and the
// project did not intentionally replace it.
export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth],
  requestMiddleware: [errorMiddleware, pocHeadersMiddleware, marketGateMiddleware, csrfMiddleware],
}));
