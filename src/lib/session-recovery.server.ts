import { setCookie, deleteCookie } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { hostnameFromUrl, lookupHost, type ResolvedMarket } from "./market.server";
import { readCookie, SESSION_COOKIE, SESSION_COOKIE_MAX_AGE, SESSION_INACTIVITY_MS, sessionIsActive } from "./session-rules";
import {
  accessTokenUnexpired, decodeJwtClaims, PEER_REFRESH_WINDOW_MS, REFRESH_COOKIE, serializeCookie,
} from "./session-recovery-rules";

export type RecoveredSession = { userId: string; sessionId: string; market: ResolvedMarket; hostname: string };
export type TokenPair = { accessToken: string; refreshToken: string };
export type RecoveryResult = {
  session: RecoveredSession | null;
  /** New tokens to store (only after a successful refresh this request performed). */
  tokens: TokenPair | null;
  /** Stored cookies are definitely unusable and should be removed. */
  clear: boolean;
  via: "access" | "refresh" | "peer" | "none";
};
type Flight = { state: "pending" | "done" | "failed"; userId: string | null; sessionId: string | null; createdAt: number };

export type RecoveryDeps = {
  now(): number;
  sleep(ms: number): Promise<void>;
  /** Auth-server verification of an access token; user id or null. */
  verifyAccessToken(token: string): Promise<string | null>;
  /** Auth-server refresh grant; null when the refresh token is rejected. */
  refresh(refreshToken: string): Promise<(TokenPair & { userId: string }) | null>;
  marketForHost(hostname: string): Promise<ResolvedMarket | null>;
  bindingRow(userId: string, sessionId: string): Promise<{ marketId: string; lastActiveAt: string; revokedAt: string | null } | null>;
  touch(session: RecoveredSession, clientId?: string | null): Promise<void>;
  /** Single-flight store keyed by a one-way hash of the refresh token being spent. */
  claimFlight(hash: string): Promise<boolean>;
  finishFlight(hash: string, result: { userId: string; sessionId: string } | null): Promise<void>;
  readFlight(hash: string): Promise<Flight | null>;
};

export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const NONE = (clear: boolean): RecoveryResult => ({ session: null, tokens: null, clear, via: "none" });

async function boundHere(deps: RecoveryDeps, userId: string, sessionId: string, hostname: string): Promise<RecoveredSession | null> {
  const market = await deps.marketForHost(hostname);
  if (!market) return null;
  const row = await deps.bindingRow(userId, sessionId);
  if (!row || row.marketId !== market.id) return null;
  if (!sessionIsActive({ lastActiveAt: row.lastActiveAt, revokedAt: row.revokedAt }, deps.now())) return null;
  return { userId, sessionId, market, hostname };
}

/**
 * Shared verification for cookie-carried sessions. A valid access token is verified by the auth
 * server; an expired one is never trusted — the refresh token is spent (once, single-flight across
 * concurrent requests) and the new token is verified before any binding check. Only `touch: true`
 * (a person's page view) renews the rolling 30-day inactivity window.
 */
export async function verifyOrRecoverSession(
  input: { cookieHeader: string | null; hostname: string; touch: boolean; clientId?: string | null },
  deps: RecoveryDeps,
): Promise<RecoveryResult> {
  const at = readCookie(input.cookieHeader, SESSION_COOKIE);
  const rt = readCookie(input.cookieHeader, REFRESH_COOKIE);
  const done = async (r: RecoveryResult) => {
    if (r.session && input.touch) await deps.touch(r.session, input.clientId ?? null);
    return r;
  };

  if (at && accessTokenUnexpired(at, deps.now())) {
    const userId = await deps.verifyAccessToken(at);
    const sid = decodeJwtClaims(at)?.sessionId;
    if (userId && sid) {
      const s = await boundHere(deps, userId, sid, input.hostname);
      // A verified token whose binding is revoked/expired/elsewhere is final: no refresh.
      return s ? done({ session: s, tokens: null, clear: false, via: "access" }) : NONE(true);
    }
  }
  if (!rt) return NONE(Boolean(at));

  const hash = await sha256(rt);
  if (await deps.claimFlight(hash)) {
    const fresh = await deps.refresh(rt);
    const sid = fresh ? decodeJwtClaims(fresh.accessToken)?.sessionId : null;
    const verifiedUser = fresh ? await deps.verifyAccessToken(fresh.accessToken) : null;
    if (!fresh || !sid || verifiedUser !== fresh.userId) {
      await deps.finishFlight(hash, null);
      return NONE(true);
    }
    const s = await boundHere(deps, fresh.userId, sid, input.hostname);
    await deps.finishFlight(hash, s ? { userId: s.userId, sessionId: s.sessionId } : null);
    if (!s) return NONE(true);
    return done({ session: s, tokens: { accessToken: fresh.accessToken, refreshToken: fresh.refreshToken }, clear: false, via: "refresh" });
  }

  // Another request is spending this exact refresh token: wait for its verified outcome.
  for (let i = 0; i < 20; i++) {
    const f = await deps.readFlight(hash);
    if (!f) return NONE(false);
    if (f.state === "failed") return NONE(true); // this refresh token is known to be rejected
    if (f.state === "done") {
      if (deps.now() - f.createdAt > PEER_REFRESH_WINDOW_MS || !f.userId || !f.sessionId) return NONE(false);
      const s = await boundHere(deps, f.userId, f.sessionId, input.hostname);
      return s ? done({ session: s, tokens: null, clear: false, via: "peer" }) : NONE(false);
    }
    await deps.sleep(150);
  }
  return NONE(false);
}

/** Set-Cookie header values for a recovery result (host-only, HttpOnly, Secure, Lax). */
export function recoveryCookies(r: RecoveryResult): string[] {
  if (r.tokens) {
    return [
      serializeCookie(SESSION_COOKIE, r.tokens.accessToken, SESSION_COOKIE_MAX_AGE),
      serializeCookie(REFRESH_COOKIE, r.tokens.refreshToken, SESSION_COOKIE_MAX_AGE),
    ];
  }
  return r.clear ? [serializeCookie(SESSION_COOKIE, "", 0), serializeCookie(REFRESH_COOKIE, "", 0)] : [];
}

/** Production dependencies: auth server over HTTP, bindings and flights via the server-only admin client. */
export async function liveRecoveryDeps(): Promise<RecoveryDeps> {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  return {
    now: () => Date.now(),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    async verifyAccessToken(token) {
      const { data, error } = await supabaseAdmin.auth.getUser(token);
      return error || !data.user ? null : data.user.id;
    },
    async refresh(refreshToken) {
      if (!url || !key) throw new Error("Authentication is not configured");
      // Direct grant call: never put a user session onto the shared admin client.
      const res = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: { apikey: key, "content-type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!res.ok) return null;
      const j = (await res.json()) as { access_token?: string; refresh_token?: string; user?: { id?: string } };
      return j.access_token && j.refresh_token && j.user?.id
        ? { accessToken: j.access_token, refreshToken: j.refresh_token, userId: j.user.id }
        : null;
    },
    async marketForHost(hostname) {
      const { role, market } = await lookupHost(hostname);
      return role === "primary" && market ? market : null;
    },
    async bindingRow(userId, sessionId) {
      const { data, error } = await supabaseAdmin.from("session_markets")
        .select("market_id, last_active_at, revoked_at").eq("session_id", sessionId).eq("user_id", userId).maybeSingle();
      if (error || !data) return null;
      return { marketId: data.market_id, lastActiveAt: data.last_active_at, revokedAt: data.revoked_at };
    },
    async touch(s, clientId) {
      // client_instance_id is informational (switcher badges); it never authorizes anything.
      const { error } = await supabaseAdmin.from("session_markets")
        .update({ last_active_at: new Date().toISOString(), ...(clientId ? { client_instance_id: clientId } : {}) })
        .eq("session_id", s.sessionId).eq("user_id", s.userId).eq("market_id", s.market.id)
        .is("revoked_at", null).gt("last_active_at", new Date(Date.now() - SESSION_INACTIVITY_MS).toISOString());
      if (error) throw new Error("Session activity could not be recorded");
    },
    async claimFlight(hash) {
      await supabaseAdmin.from("session_refresh_flights").delete().lt("created_at", new Date(Date.now() - 86_400_000).toISOString());
      const { error } = await supabaseAdmin.from("session_refresh_flights").insert({ rt_hash: hash });
      if (!error) return true;
      if (error.code === "23505") return false;
      throw new Error("Session recovery unavailable");
    },
    async finishFlight(hash, result) {
      await supabaseAdmin.from("session_refresh_flights")
        .update(result ? { state: "done", user_id: result.userId, session_id: result.sessionId } : { state: "failed" })
        .eq("rt_hash", hash);
    },
    async readFlight(hash) {
      const { data } = await supabaseAdmin.from("session_refresh_flights")
        .select("state, user_id, session_id, created_at").eq("rt_hash", hash).maybeSingle();
      return data
        ? { state: data.state as Flight["state"], userId: data.user_id, sessionId: data.session_id, createdAt: Date.parse(data.created_at) }
        : null;
    },
  };
}

const perRequest = new WeakMap<Request, Promise<RecoveryResult>>();

/** Recover once per request (server functions / SSR) and store any new or cleared cookies. */
export function recoverForRequest(request: Request): Promise<RecoveryResult> {
  const cached = perRequest.get(request);
  if (cached) return cached;
  const p = (async () => {
    const r = await verifyOrRecoverSession(
      { cookieHeader: request.headers.get("cookie"), hostname: hostnameFromUrl(request.url), touch: false },
      await liveRecoveryDeps(),
    );
    const opts = { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: SESSION_COOKIE_MAX_AGE } as const;
    try {
      if (r.tokens) {
        setCookie(SESSION_COOKIE, r.tokens.accessToken, opts);
        setCookie(REFRESH_COOKIE, r.tokens.refreshToken, opts);
      } else if (r.clear) {
        deleteCookie(SESSION_COOKIE, { path: "/" });
        deleteCookie(REFRESH_COOKIE, { path: "/" });
      }
    } catch { /* outside a handler: nothing to store */ }
    return r;
  })();
  perRequest.set(request, p);
  return p;
}
