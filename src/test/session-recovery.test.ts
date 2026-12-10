import { describe, expect, it } from "vitest";
import { verifyOrRecoverSession, recoveryCookies, type RecoveryDeps } from "@/lib/session-recovery.server";
import {
  adminNavHref, adminNavigationOutcome, isDocumentRequest, newestPair, safeReturnTo, signInLocation, withoutAdminNav,
} from "@/lib/session-recovery-rules";
import { SESSION_INACTIVITY_MS } from "@/lib/session-rules";
import type { ResolvedMarket } from "@/lib/market.server";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const jwt = (o: { sub?: string; sid?: string; iatS?: number; expS?: number }) =>
  `${b64({ alg: "ES256" })}.${b64({ sub: o.sub ?? "u1", session_id: o.sid ?? "s1", iat: o.iatS ?? NOW / 1000 - 60, exp: o.expS ?? NOW / 1000 + 3600 })}.sig`;
const market = { id: "m-daytona", kind: "regional", status: "prelaunch" } as unknown as ResolvedMarket;
const cookies = (at?: string, rt?: string) => [at && `fl_at=${at}`, rt && `fl_rt=${rt}`].filter(Boolean).join("; ") || null;

function world(over: Partial<{ lastActiveAt: string; revokedAt: string | null; marketId: string; validRefresh: Set<string>; forged: Set<string> }> = {}) {
  const calls = { refresh: 0, touch: 0 };
  const flights = new Map<string, { state: "pending" | "done" | "failed"; userId: string | null; sessionId: string | null; createdAt: number }>();
  const validRefresh = over.validRefresh ?? new Set(["rt-1"]);
  const forged = over.forged ?? new Set<string>();
  let t = NOW;
  const deps: RecoveryDeps = {
    now: () => t,
    sleep: async () => { await new Promise((r) => setTimeout(r, 1)); },
    verifyAccessToken: async (tok) => {
      if (forged.has(tok)) return null;
      const exp = JSON.parse(atob((tok.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/"))).exp as number;
      return exp * 1000 > t ? "u1" : null;
    },
    refresh: async (rt) => {
      calls.refresh++;
      await new Promise((r) => setTimeout(r, 5));
      if (!validRefresh.has(rt)) return null;
      validRefresh.delete(rt); // strict rotation: no grace period relied upon
      const next = `rt-${calls.refresh + 1}`;
      validRefresh.add(next);
      return { accessToken: jwt({ iatS: t / 1000, expS: t / 1000 + 3600 }), refreshToken: next, userId: "u1" };
    },
    marketForHost: async (h) => (h === "daytonabeachforlease.com" ? market : null),
    bindingRow: async () => ({ marketId: over.marketId ?? "m-daytona", lastActiveAt: over.lastActiveAt ?? new Date(NOW - 3_600_000).toISOString(), revokedAt: over.revokedAt ?? null }),
    touch: async () => { calls.touch++; },
    claimFlight: async (h) => { if (flights.has(h)) return false; flights.set(h, { state: "pending", userId: null, sessionId: null, createdAt: t }); return true; },
    finishFlight: async (h, r) => { const f = flights.get(h); if (f) Object.assign(f, r ? { state: "done", userId: r.userId, sessionId: r.sessionId } : { state: "failed" }); },
    readFlight: async (h) => flights.get(h) ?? null,
  };
  return { deps, calls, flights, advance: (ms: number) => { t += ms; } };
}
const host = "daytonabeachforlease.com";

describe("silent session recovery", () => {
  it("authorizes a valid access token without refreshing", async () => {
    const w = world();
    const r = await verifyOrRecoverSession({ cookieHeader: cookies(jwt({}), "rt-1"), hostname: host, touch: false }, w.deps);
    expect(r.via).toBe("access");
    expect(w.calls.refresh).toBe(0);
  });

  it("recovers an expired access token by refreshing, then stores the rotated pair", async () => {
    const w = world();
    const r = await verifyOrRecoverSession({ cookieHeader: cookies(jwt({ expS: NOW / 1000 - 10 }), "rt-1"), hostname: host, touch: false }, w.deps);
    expect(r.via).toBe("refresh");
    expect(r.tokens?.refreshToken).toBe("rt-2");
    expect(recoveryCookies(r).join("\n")).toMatch(/fl_rt=rt-2; Path=\/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax/);
  });

  it("never authorizes on expired claims alone (no refresh token)", async () => {
    const w = world();
    const r = await verifyOrRecoverSession({ cookieHeader: cookies(jwt({ expS: NOW / 1000 - 10 })), hostname: host, touch: false }, w.deps);
    expect(r.session).toBeNull();
    expect(r.clear).toBe(true);
  });

  it("recovers after the browser is reopened with a 2-hour-old access token", async () => {
    const w = world();
    const at = jwt({ iatS: NOW / 1000 - 7200, expS: NOW / 1000 - 3600 });
    const r = await verifyOrRecoverSession({ cookieHeader: cookies(at, "rt-1"), hostname: host, touch: true }, w.deps);
    expect(r.session?.market.id).toBe("m-daytona");
    expect(w.calls.touch).toBe(1);
  });

  it("rejects a forged access token and a forged refresh token", async () => {
    const forgedAt = jwt({ sub: "attacker" });
    const w = world({ forged: new Set([forgedAt]) });
    const r = await verifyOrRecoverSession({ cookieHeader: cookies(forgedAt, "rt-forged"), hostname: host, touch: false }, w.deps);
    expect(r.session).toBeNull();
    expect(r.clear).toBe(true);
  });

  it("rejects a session revoked on this domain even with a valid token, without refreshing", async () => {
    const w = world({ revokedAt: new Date(NOW - 1000).toISOString() });
    const r = await verifyOrRecoverSession({ cookieHeader: cookies(jwt({}), "rt-1"), hostname: host, touch: false }, w.deps);
    expect(r.session).toBeNull();
    expect(w.calls.refresh).toBe(0);
  });

  it("rejects recovery after network-wide sign-out revoked refresh tokens", async () => {
    const w = world({ validRefresh: new Set() });
    const r = await verifyOrRecoverSession({ cookieHeader: cookies(jwt({ expS: NOW / 1000 - 10 }), "rt-1"), hostname: host, touch: false }, w.deps);
    expect(r.session).toBeNull();
    expect(r.clear).toBe(true);
  });

  it("rejects a session inactive for 30 days even though its refresh token still works", async () => {
    const w = world({ lastActiveAt: new Date(NOW - SESSION_INACTIVITY_MS - 1000).toISOString() });
    const r = await verifyOrRecoverSession({ cookieHeader: cookies(jwt({ expS: NOW / 1000 - 10 }), "rt-1"), hostname: host, touch: true }, w.deps);
    expect(r.session).toBeNull();
    expect(w.calls.touch).toBe(0);
  });

  it("rejects a session bound to another marketplace", async () => {
    const w = world({ marketId: "m-miami" });
    const r = await verifyOrRecoverSession({ cookieHeader: cookies(jwt({}), "rt-1"), hostname: host, touch: false }, w.deps);
    expect(r.session).toBeNull();
  });

  it("does not let a refresh or background request extend inactivity; only page views do", async () => {
    const w = world();
    await verifyOrRecoverSession({ cookieHeader: cookies(jwt({ expS: NOW / 1000 - 10 }), "rt-1"), hostname: host, touch: false }, w.deps);
    await verifyOrRecoverSession({ cookieHeader: cookies(jwt({})), hostname: host, touch: false }, w.deps);
    expect(w.calls.touch).toBe(0);
    await verifyOrRecoverSession({ cookieHeader: cookies(jwt({})), hostname: host, touch: true }, w.deps);
    expect(w.calls.touch).toBe(1);
  });
});

describe("concurrent refresh is single-flight", () => {
  it("spends a refresh token once across five concurrent requests and authorizes all of them", async () => {
    const w = world();
    const expired = cookies(jwt({ expS: NOW / 1000 - 10 }), "rt-1");
    const results = await Promise.all(
      Array.from({ length: 5 }, () => verifyOrRecoverSession({ cookieHeader: expired, hostname: host, touch: false }, w.deps)),
    );
    expect(w.calls.refresh).toBe(1);
    expect(results.every((r) => r.session !== null)).toBe(true);
    expect(results.filter((r) => r.tokens !== null)).toHaveLength(1);
  });

  it("does not reuse a peer's refresh outside the short window", async () => {
    const w = world();
    const expired = cookies(jwt({ expS: NOW / 1000 - 10 }), "rt-1");
    await verifyOrRecoverSession({ cookieHeader: expired, hostname: host, touch: false }, w.deps);
    w.advance(61_000);
    const late = await verifyOrRecoverSession({ cookieHeader: expired, hostname: host, touch: false }, w.deps);
    expect(late.session).toBeNull();
    expect(w.calls.refresh).toBe(1);
  });

  it("fails every waiter when the shared refresh is rejected", async () => {
    const w = world({ validRefresh: new Set() });
    const expired = cookies(jwt({ expS: NOW / 1000 - 10 }), "rt-1");
    const results = await Promise.all([1, 2, 3].map(() => verifyOrRecoverSession({ cookieHeader: expired, hostname: host, touch: false }, w.deps)));
    expect(results.every((r) => r.session === null && r.clear)).toBe(true);
    expect(w.calls.refresh).toBe(1);
  });

  it("keeps the most recently issued pair when browser and cookies disagree", () => {
    const older = { accessToken: jwt({ iatS: NOW / 1000 - 600 }) };
    const newer = { accessToken: jwt({ iatS: NOW / 1000 }) };
    expect(newestPair(older, newer)).toBe(newer);
    expect(newestPair(newer, older)).toBe(newer);
    expect(newestPair(null, older)).toBe(older);
  });
});

describe("administrative marketplace navigation", () => {
  const base = { pathname: "/" };
  it("opens an authenticated Prelaunch or Live marketplace and removes the indicator", () => {
    expect(adminNavigationOutcome({ ...base, adminNav: true, gate: "serve", authorized: true })).toBe("clean");
  });
  it("sends an unauthenticated switch to the local sign-in page on Prelaunch and Live", () => {
    expect(adminNavigationOutcome({ ...base, adminNav: true, gate: "not_available", authorized: false })).toBe("sign_in");
    expect(adminNavigationOutcome({ ...base, adminNav: true, gate: "serve", authorized: false })).toBe("sign_in");
  });
  it("never grants access: a signed-in non-tester on Prelaunch still gets the unavailable page", () => {
    expect(adminNavigationOutcome({ ...base, adminNav: true, gate: "not_available", authorized: true })).toBeNull();
  });
  it("leaves ordinary visitors alone (Live public, Prelaunch unavailable page)", () => {
    expect(adminNavigationOutcome({ ...base, adminNav: false, gate: "serve", authorized: false })).toBeNull();
    expect(adminNavigationOutcome({ ...base, adminNav: false, gate: "not_available", authorized: false })).toBeNull();
  });
  it("lets 404, redirect and suspended answers win over the indicator", () => {
    for (const gate of ["not_found", "redirect", "suspended"] as const) {
      expect(adminNavigationOutcome({ ...base, adminNav: true, gate, authorized: true })).toBeNull();
    }
  });
  it("builds a credential-free switch link and a sign-in redirect that returns here", () => {
    expect(adminNavHref("miamibeachforlease.com")).toBe("https://miamibeachforlease.com/?fl_nav=admin");
    const u = new URL("https://miamibeachforlease.com/search?category=commercial&fl_nav=admin");
    expect(withoutAdminNav(u)).toBe("/search?category=commercial");
    expect(signInLocation(u)).toBe("/account?return_to=%2Fsearch%3Fcategory%3Dcommercial");
  });
});

describe("return_to validation", () => {
  it("keeps same-site paths", () => {
    expect(safeReturnTo("/l/123-main-st?x=1#photos")).toBe("/l/123-main-st?x=1#photos");
  });
  it.each(["https://evil.example/", "//evil.example", "/\\evil.example", "javascript:alert(1)", "evil.example", "/%0d%0aLocation:x".replace("%0d%0a", "\r\n"), "", undefined, 42])(
    "rejects %s", (v) => { expect(safeReturnTo(v)).toBe("/"); },
  );
  it("does not loop back to the sign-in page", () => {
    expect(safeReturnTo("/account?return_to=/")).toBe("/");
  });
});

describe("page-view detection", () => {
  const h = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });
  it("counts top-level documents only", () => {
    expect(isDocumentRequest(h({ "sec-fetch-dest": "document" }), "/")).toBe(true);
    expect(isDocumentRequest(h({ "sec-fetch-dest": "empty" }), "/")).toBe(false);
    expect(isDocumentRequest(h({ "sec-fetch-dest": "document" }), "/_serverFn/abc")).toBe(false);
  });
});
