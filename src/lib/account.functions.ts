import { createServerFn } from "@tanstack/react-start";
import { deleteCookie, getRequest, setCookie } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  accountStatus, consumeAction, requestJoin, requestRecovery, requestSignup, sessionIdOf, signInOnMarket,
} from "./account.server";
import { ACCOUNT_TYPES } from "./market-rules";

const creds = z.object({ email: z.string().trim().email().max(254), password: z.string().min(8).max(128) });
const choice = z
  .object({ accountType: z.enum(ACCOUNT_TYPES), isLicensedAgent: z.boolean().default(false) })
  .refine((v) => !v.isLicensedAgent || v.accountType === "landlord", { message: "Licensed designation is for Landlord accounts only" });

const COOKIE = "fl_at"; // mirrors SESSION_COOKIE in tester-gate.server.ts
const setSessionCookie = (token: string) =>
  setCookie(COOKIE, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });

export const signIn = createServerFn({ method: "POST" })
  .inputValidator((d) => creds.parse(d))
  .handler(async ({ data }) => {
    const r = await signInOnMarket(getRequest().url, data.email, data.password);
    if ("session" in r && r.session) setSessionCookie(r.session.accessToken);
    return r;
  });

export const signUp = createServerFn({ method: "POST" })
  .inputValidator((d) => creds.and(choice).parse(d))
  .handler(({ data }) =>
    requestSignup(getRequest().url, data.email, data.password, { accountType: data.accountType, isLicensedAgent: data.isLicensedAgent }),
  );

export const requestPasswordReset = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ email: z.string().trim().email().max(254) }).parse(d))
  .handler(({ data }) => requestRecovery(getRequest().url, data.email));

export const confirmLink = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ actionId: z.string().uuid(), newPassword: z.string().min(8).max(128).optional() }).parse(d))
  .handler(async ({ data }) => {
    const r = await consumeAction(getRequest().url, data.actionId, data.newPassword);
    if ("session" in r && r.session) setSessionCookie(r.session.accessToken);
    return r;
  });

const bearer = () => (getRequest().headers.get("authorization") ?? "").replace("Bearer ", "");

export const joinMarket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => choice.parse(d))
  .handler(({ context, data }) =>
    requestJoin(getRequest().url, context.userId, sessionIdOf(bearer()), { accountType: data.accountType, isLicensedAgent: data.isLicensedAgent }),
  );

export const getAccountStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => accountStatus(getRequest().url, context.userId, sessionIdOf(bearer())));

/** Keeps the HttpOnly page-gate cookie in step with the browser session after token refresh. */
export const syncSessionCookie = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(() => {
    setSessionCookie(bearer());
    return { ok: true };
  });

export const clearSessionCookie = createServerFn({ method: "POST" }).handler(() => {
  deleteCookie(COOKIE, { path: "/" });
  return { ok: true };
});
