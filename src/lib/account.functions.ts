import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  accountStatus, consumeAction, requestJoin, requestRecovery, requestSignup, sessionIdOf, signInOnMarket,
} from "./account.server";
import { ACCOUNT_TYPES } from "./market-rules";
import { requireDomainSession, requireMasterAdmin } from "./domain-session.middleware";
import { clearSessionCookies, storeSessionCookies } from "./session-cookie.server";

const creds = z.object({ email: z.string().trim().email().max(254), password: z.string().min(8).max(128) });
const choice = z
  .object({ accountType: z.enum(ACCOUNT_TYPES), isLicensedAgent: z.boolean().default(false) })
  .refine((v) => !v.isLicensedAgent || v.accountType === "landlord", { message: "Licensed designation is for Landlord accounts only" });

export const signIn = createServerFn({ method: "POST" })
  .inputValidator((d) => creds.parse(d))
  .handler(async ({ data }) => {
    const r = await signInOnMarket(getRequest().url, data.email, data.password);
    if ("session" in r && r.session) storeSessionCookies(r.session.accessToken, r.session.refreshToken);
    return r;
  });

export const signUp = createServerFn({ method: "POST" })
  .inputValidator((d) => creds.and(choice).and(z.object({ regionalMarketing: z.boolean().default(false), statewideMarketing: z.boolean().default(false) })).parse(d))
  .handler(({ data }) =>
    requestSignup(getRequest().url, data.email, data.password, { accountType: data.accountType, isLicensedAgent: data.isLicensedAgent }, { regional: data.regionalMarketing, statewide: data.statewideMarketing }),
  );

export const requestPasswordReset = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ email: z.string().trim().email().max(254) }).parse(d))
  .handler(({ data }) => requestRecovery(getRequest().url, data.email));

export const confirmLink = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ actionId: z.string().uuid(), newPassword: z.string().min(8).max(128).optional() }).parse(d))
  .handler(async ({ data }) => {
    const r = await consumeAction(getRequest().url, data.actionId, data.newPassword);
    if ("session" in r && r.session) storeSessionCookies(r.session.accessToken, r.session.refreshToken);
    return r;
  });

const bearer = () => (getRequest().headers.get("authorization") ?? "").replace("Bearer ", "");

export const joinMarket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireDomainSession])
  .inputValidator((d) => choice.parse(d))
  .handler(({ context, data }) =>
    requestJoin(getRequest().url, context.userId, sessionIdOf(bearer()), { accountType: data.accountType, isLicensedAgent: data.isLicensedAgent }),
  );

export const getAccountStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireDomainSession])
  .handler(({ context }) => accountStatus(getRequest().url, context.userId, sessionIdOf(bearer())));

/**
 * Reconciles the browser's session with the HttpOnly cookie pair so neither side keeps a spent
 * refresh token: both candidates are verified, the newest issued wins and is stored on both sides.
 * Never renews inactivity.
 */
export const reconcileSession = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ refreshToken: z.string().min(1).max(4096).optional() }).parse(d))
  .handler(async ({ data }) => {
    const { reconcileBrowserSession } = await import("./session-reconcile.server");
    return reconcileBrowserSession(getRequest(), bearer(), data.refreshToken ?? null);
  });

/** A person's in-app navigation: the only client signal that renews the 30-day inactivity window. */
export const recordActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireActiveDomainSession, sessionIdFromAccessToken } = await import("./domain-session.server");
    await requireActiveDomainSession(getRequest(), context.userId, sessionIdFromAccessToken(bearer()), { touch: true });
    return { ok: true };
  });

export const clearSessionCookie = createServerFn({ method: "POST" }).handler(() => {
  clearSessionCookies();
  return { ok: true };
});

export const signOutLocal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireDomainSession])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("session_markets")
      .update({ revoked_at: new Date().toISOString() })
      .eq("session_id", context.domainSession.sessionId)
      .eq("user_id", context.userId)
      .eq("market_id", context.domainSession.market.id)
      .is("revoked_at", null);
    if (error) throw new Error("Sign-out could not be completed");
    clearSessionCookies();
    return { ok: true };
  });

export const signOutNetwork = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireDomainSession, requireMasterAdmin])
  .handler(async ({ context }) => {
    // Capture the exact bearer JWT validated by requireSupabaseAuth before any async work.
    const accessToken = bearer();
    const { globalAuthenticationSignOut } = await import("./auth-logout.server");
    if (accessToken.split(".").length !== 3)
      throw new Error("Network-wide sign-out requires a valid authenticated session. Please sign in again.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("session_markets")
      .update({ revoked_at: new Date().toISOString() })
      .eq("user_id", context.userId)
      .is("revoked_at", null);
    if (error) throw new Error("Network sign-out could not be completed");
    await supabaseAdmin.from("admin_security_events").insert({ user_id: context.userId, rp_id: context.domainSession.hostname, event_type: "network_sign_out" });
    await globalAuthenticationSignOut(accessToken);
    clearSessionCookies();
    return { ok: true };
  });
