/**
 * Pure session-recovery and admin-navigation rules shared by middleware, server code,
 * the browser and tests. Nothing here authorizes anyone: callers verify tokens first.
 */
export const REFRESH_COOKIE = "fl_rt";
/** Non-sensitive admin navigation intent (`?fl_nav=admin`). Never confers access. */
export const ADMIN_NAV_PARAM = "fl_nav";
export const ADMIN_NAV_VALUE = "admin";
/** Informational browser identifier (cookie + one-hop switcher param). Never confers access. */
export const CLIENT_ID_COOKIE = "fl_cid";
export const CLIENT_ID_PARAM = "fl_cid";
export const CLIENT_ID_MAX_AGE = 400 * 24 * 60 * 60;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const validClientId = (v: unknown): string | null =>
  typeof v === "string" && UUID_RE.test(v.toLowerCase()) ? v.toLowerCase() : null;
/** Adopt a switcher-carried id first, else keep the cookie, else mint one. */
export function resolveClientId(param: string | null, cookie: string | null, mint: () => string): string {
  return validClientId(param) ?? validClientId(cookie) ?? mint();
}
/** Badge per destination: SWITCH only when this browser holds a live binding there. */
export function switcherBadge(hostMarketId: string, activeMarketIds: ReadonlySet<string>): "switch" | "sign_in" {
  return activeMarketIds.has(hostMarketId) ? "switch" : "sign_in";
}
/** A concurrent request may reuse a peer's verified refresh of the same token only this long. */
export const PEER_REFRESH_WINDOW_MS = 60_000;
const EXPIRY_SKEW_S = 30;

export type JwtClaims = { exp: number | null; iat: number | null; sessionId: string | null; sub: string | null };

/** Read claims for routing decisions only; signatures are verified by the auth server. */
export function decodeJwtClaims(token: string | null | undefined): JwtClaims | null {
  const part = token?.split(".")[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
    const c = JSON.parse(atob(b64)) as Record<string, unknown>;
    const num = (v: unknown) => (typeof v === "number" ? v : null);
    const str = (v: unknown) => (typeof v === "string" ? v : null);
    return { exp: num(c["exp"]), iat: num(c["iat"]), sessionId: str(c["session_id"]), sub: str(c["sub"]) };
  } catch {
    return null;
  }
}

/** True when the token's own expiry says it is still worth verifying. */
export function accessTokenUnexpired(token: string | null | undefined, nowMs = Date.now()): boolean {
  const exp = decodeJwtClaims(token)?.exp;
  return exp !== null && exp !== undefined && exp - EXPIRY_SKEW_S > nowMs / 1000;
}

/** Of two verified token pairs, the one issued last (ties keep the first). */
export function newestPair<T extends { accessToken: string }>(a: T | null, b: T | null): T | null {
  if (!a) return b;
  if (!b) return a;
  const ia = decodeJwtClaims(a.accessToken)?.iat ?? 0;
  const ib = decodeJwtClaims(b.accessToken)?.iat ?? 0;
  return ib > ia ? b : a;
}

/** Only same-origin relative paths; anything else (absolute, protocol-relative, backslash) → "/". */
export function safeReturnTo(raw: unknown): string {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 2048) return "/";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return "/";
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(raw)) return "/";
  try {
    const base = "https://return-to.invalid";
    const u = new URL(raw, base);
    if (u.origin !== base) return "/";
    u.searchParams.delete(ADMIN_NAV_PARAM);
    u.searchParams.delete(CLIENT_ID_PARAM);
    const path = `${u.pathname}${u.search}${u.hash}`;
    return path === "/account" || path.startsWith("/account?") || path.startsWith("/account/") ? "/" : path;
  } catch {
    return "/";
  }
}

export const hasAdminNavIntent = (url: URL) => url.searchParams.get(ADMIN_NAV_PARAM) === ADMIN_NAV_VALUE;

/** Same path + query with the intent indicator removed. */
export function withoutAdminNav(url: URL): string {
  const u = new URL(url.href);
  u.searchParams.delete(ADMIN_NAV_PARAM);
  u.searchParams.delete(CLIENT_ID_PARAM);
  return `${u.pathname}${u.search}`;
}

export const adminNavHref = (hostname: string, clientId?: string | null) => {
  const cid = validClientId(clientId);
  return `https://${hostname}/?${ADMIN_NAV_PARAM}=${ADMIN_NAV_VALUE}${cid ? `&${CLIENT_ID_PARAM}=${cid}` : ""}`;
};
export const hasClientIdParam = (url: URL) => url.searchParams.has(CLIENT_ID_PARAM);

export const signInLocation = (url: URL) => `/account?return_to=${encodeURIComponent(safeReturnTo(withoutAdminNav(url)))}`;

/** A top-level page view by the person (not a background fetch or server function call). */
export function isDocumentRequest(headers: { get(name: string): string | null }, pathname: string): boolean {
  if (pathname.startsWith("/_serverFn/")) return false;
  const dest = headers.get("sec-fetch-dest");
  if (dest !== null) return dest === "document";
  return (headers.get("accept") ?? "").includes("text/html");
}

export type GateKind = "serve" | "redirect" | "not_found" | "not_available" | "suspended" | "needs_tester";
export type NavOutcome = "clean" | "sign_in" | null;

/**
 * What an admin-navigation intent changes. Structural answers (404/301/503) always win;
 * an unauthorized visitor only ever gets the public sign-in page, never content.
 */
export function adminNavigationOutcome(input: { adminNav: boolean; gate: GateKind; authorized: boolean; pathname: string }): NavOutcome {
  if (!input.adminNav) return null;
  if (input.gate !== "serve" && input.gate !== "not_available") return null;
  if (input.authorized) return input.gate === "serve" ? "clean" : null;
  if (input.pathname === "/account" || input.pathname.startsWith("/account/")) return null;
  return "sign_in";
}

const cookieAttrs = (maxAge: number) => `Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
export const serializeCookie = (name: string, value: string, maxAge: number) =>
  `${name}=${encodeURIComponent(value)}; ${cookieAttrs(maxAge)}`;
