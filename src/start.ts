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
  const hostname = new URL(request.url).hostname.toLowerCase().replace(/\.$/, "");
  const { lookupDirectoryHost } = await import("./lib/directory.server");
  const directory = await lookupDirectoryHost(hostname);
  headers.set("X-Robots-Tag", directory?.role === "primary" ? "index, follow" : "noindex, nofollow, noarchive");
  if (new URL(request.url).pathname === CACHE_TEST_PATH) {
    headers.set("Cache-Control", "public, s-maxage=60");
    headers.set("Vary", "Host");
  } else {
    headers.set("Cache-Control", "private, no-store");
  }
  return result;
});

const readCookieValue = (header: string | null, name: string): string | null => {
  const m = (header ?? "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  if (!m?.[1]) return null;
  try { return decodeURIComponent(m[1]); } catch { return null; }
};

const htmlPage = (status: number, title: string, body: string, extra: Record<string, string> = {}) =>
  new Response(
    `<!doctype html><html><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><title>${title}</title></head><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem"><h1>${title}</h1><p>${body}</p></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", ...extra } },
  );

// Domain role + market lifecycle rules, decided only from the URL's own hostname (see AGENTS.md).
// Session cookies are verified (or silently recovered by spending the refresh token) before any
// protected decision; only page views renew inactivity. `?fl_nav=admin` is a routing hint only.
const marketGateMiddleware = createMiddleware().server(async ({ next, request }) => {
  const { hostnameFromUrl, lookupHost, redirectUrl } = await import("./lib/market.server");
  const { decideServing, isManagementPathAllowed, needsTesterCheck } = await import("./lib/market-rules");
  const nav = await import("./lib/session-recovery-rules");
  const url = new URL(request.url);
  // Machine endpoints authenticate themselves (provider signature / platform workflow key) and answer on every
  // host, so they skip host lookups: webhook acknowledgment must not spend its time budget on routing reads.
  if (url.pathname === "/api/public/mailerlite-webhook" || url.pathname.startsWith("/api/workflows/")) return next();
  const hostname = hostnameFromUrl(request.url);
  const { role, redirectToHost, market } = await lookupHost(hostname);
  if (role === null) {
    const { lookupDirectoryHost } = await import("./lib/directory.server");
    const directory = await lookupDirectoryHost(hostname);
    if (!directory) return next(); // unknown host: routes answer 404
    if (directory.role === "redirect" && directory.redirectToHost)
      return new Response(null, { status: 301, headers: { Location: redirectUrl(request.url, directory.redirectToHost) } });
    if (directory.role !== "primary") return htmlPage(404, "Not found", "This page doesn't exist.");
    const maintenance = await (await import("./lib/maintenance.server")).maintenanceForMarket(null);
    if (maintenance.active) return new Response((await import("./lib/maintenance.server")).maintenanceHtml(maintenance), { status: 503, headers: { "content-type": "text/html; charset=utf-8", "Retry-After": "3600" } });
    const open = url.pathname === "/" || url.pathname === "/robots.txt" || url.pathname === "/sitemap.xml" || url.pathname.startsWith("/_serverFn/") || url.pathname.startsWith("/assets/") || url.pathname.startsWith("/@") || url.pathname.startsWith("/src/") || url.pathname.startsWith("/node_modules/");
    return open ? next() : htmlPage(404, "Not found", "This page doesn't exist.");
  }
  // Domain verification probe: answers before lifecycle gates (works while Being Provisioned) with an
  // HMAC proof only the server that knows this host's market id can produce; reveals no market data.
  const vr = await import("./lib/domain-verify-rules");
  if (url.pathname === vr.VERIFY_PATH && market?.kind === "regional" && role !== "reserved") {
    const nonce = url.searchParams.get("n");
    if (!vr.validNonce(nonce)) return new Response(JSON.stringify({ ok: false }), { status: 400, headers: { "content-type": "application/json" } });
    return new Response(JSON.stringify({ ok: true, proof: await vr.verificationProof(market.id, hostname, nonce) }), { status: 200, headers: { "content-type": "application/json" } });
  }
  if (market?.kind === "management" && role === "primary" && !isManagementPathAllowed(url.pathname)) {
    return htmlPage(404, "Not found", "This page doesn't exist.");
  }
  const maintenance = market && role === "primary" ? await (await import("./lib/maintenance.server")).maintenanceForMarket(market.id) : null;
  const status = market?.status ?? null;
  const cookieHeader = request.headers.get("cookie");
  const isDoc = nav.isDocumentRequest(request.headers, url.pathname);
  const adminNav = market?.kind === "regional" && nav.hasAdminNavIntent(url);
  const hasCookies = /(?:^|;\s*)fl_(?:at|rt)=/.test(cookieHeader ?? "");
  const needTester = Boolean(market && needsTesterCheck(status, url.pathname));
  let isTester = false;
  let isMaster = false;
  let authorized = false;
  let setCookies: string[] = [];
  // Informational browser id for switcher badges only; adopted from `?fl_cid=` then stripped.
  const regional = market?.kind === "regional" && role === "primary";
  const cidCookie = nav.validClientId(readCookieValue(cookieHeader, nav.CLIENT_ID_COOKIE));
  const clientId = regional ? nav.resolveClientId(url.searchParams.get(nav.CLIENT_ID_PARAM), cidCookie, () => crypto.randomUUID()) : null;
  const cidCookieOut = clientId && clientId !== cidCookie ? [nav.serializeCookie(nav.CLIENT_ID_COOKIE, clientId, nav.CLIENT_ID_MAX_AGE)] : [];
  if (market && role === "primary" && (needTester || adminNav || (maintenance?.active && hasCookies) || (isDoc && hasCookies))) {
    const { verifyOrRecoverSession, liveRecoveryDeps, recoveryCookies } = await import("./lib/session-recovery.server");
    const r = await verifyOrRecoverSession({ cookieHeader, hostname, touch: isDoc, clientId }, await liveRecoveryDeps());
    setCookies = recoveryCookies(r);
    if (r.session) {
      if (maintenance?.active) {
        const { isMasterAdmin } = await import("./lib/domain-session.server");
        isMaster = await isMasterAdmin(r.session.userId);
      }
      if (status === "prelaunch" && market.kind === "regional") {
        const { hasTesterRole } = await import("./lib/tester-gate.server");
        isTester = await hasTesterRole(r.session.userId);
        authorized = isTester;
      } else {
        authorized = true;
      }
    }
  }
  setCookies = [...setCookies, ...cidCookieOut];
  const withCookies = (res: Response) => {
    for (const c of setCookies) res.headers.append("Set-Cookie", c);
    return res;
  };
  if (maintenance?.active && !isMaster) {
    const { maintenanceHtml } = await import("./lib/maintenance.server");
    return withCookies(new Response(maintenanceHtml(maintenance), { status: 503, headers: { "content-type": "text/html; charset=utf-8", "Retry-After": "3600" } }));
  }
  const decision = decideServing({ role, status, pathname: url.pathname, isTester });
  const outcome = nav.adminNavigationOutcome({ adminNav, gate: decision.kind, authorized, pathname: url.pathname });
  if (outcome === "clean") return withCookies(new Response(null, { status: 302, headers: { Location: nav.withoutAdminNav(url) } }));
  if (outcome === "sign_in") return withCookies(new Response(null, { status: 302, headers: { Location: nav.signInLocation(url) } }));
  if (regional && decision.kind === "serve" && nav.hasClientIdParam(url)) {
    return withCookies(new Response(null, { status: 302, headers: { Location: nav.withoutAdminNav(url) } }));
  }
  switch (decision.kind) {
    case "redirect":
      return redirectToHost
        ? new Response(null, { status: 301, headers: { Location: redirectUrl(request.url, redirectToHost) } })
        : htmlPage(404, "Not found", "This page doesn't exist.");
    case "not_found":
      return htmlPage(404, "Not found", "This page doesn't exist.");
    case "not_available":
      return withCookies(htmlPage(404, "Not available", "This site isn't available yet."));
    case "suspended":
      return htmlPage(503, "Temporarily unavailable", "This site is temporarily unavailable. Please check back later.", { "Retry-After": "3600" });
    default: {
      const result = await next();
      if (setCookies.length) withCookies(result instanceof Response ? result : result.response);
      return result;
    }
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
