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

// Hosts with redirect_to_host in market_domains (www → root) get a 301 to the same path.
const hostRedirectMiddleware = createMiddleware().server(async ({ next, request }) => {
  const { hostnameFromUrl, lookupHost, redirectUrl } = await import("./lib/market.server");
  const { redirectToHost } = await lookupHost(hostnameFromUrl(request.url));
  if (redirectToHost) {
    return new Response(null, { status: 301, headers: { Location: redirectUrl(request.url, redirectToHost) } });
  }
  return next();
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
  requestMiddleware: [errorMiddleware, pocHeadersMiddleware, hostRedirectMiddleware, csrfMiddleware],
}));
