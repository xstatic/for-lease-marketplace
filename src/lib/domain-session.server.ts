import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { hostnameFromUrl, lookupHost, type ResolvedMarket } from "./market.server";
import { readCookie, SESSION_COOKIE, sessionIsActive } from "./session-rules";

export type ActiveDomainSession = {
  userId: string;
  sessionId: string;
  market: ResolvedMarket;
  hostname: string;
};

export function sessionIdFromAccessToken(token: string): string {
  const part = token.split(".")[1] ?? "";
  const claims = JSON.parse(Buffer.from(part, "base64url").toString()) as { session_id?: string };
  if (!claims.session_id) throw new Error("Session has no session_id");
  return claims.session_id;
}

async function activeBinding(userId: string, sessionId: string, hostname: string): Promise<ActiveDomainSession | null> {
  const { role, market } = await lookupHost(hostname);
  if (role !== "primary" || !market) return null;
  const { data: binding, error } = await supabaseAdmin
    .from("session_markets")
    .select("market_id, last_active_at, revoked_at")
    .eq("session_id", sessionId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !binding || binding.market_id !== market.id) return null;
  if (!sessionIsActive({ lastActiveAt: binding.last_active_at, revokedAt: binding.revoked_at })) return null;
  return { userId, sessionId, market, hostname };
}

async function touchBinding(session: ActiveDomainSession): Promise<void> {
  const { error } = await supabaseAdmin
    .from("session_markets")
    .update({ last_active_at: new Date().toISOString() })
    .eq("session_id", session.sessionId)
    .eq("user_id", session.userId)
    .eq("market_id", session.market.id)
    .is("revoked_at", null)
    .gt("last_active_at", new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString());
  if (error) throw new Error("Session activity could not be recorded");
}

/** Verify and renew the bearer session against the request's own hostname. */
export async function requireActiveDomainSession(
  request: Request,
  userId: string,
  sessionId: string,
): Promise<ActiveDomainSession> {
  const session = await activeBinding(userId, sessionId, hostnameFromUrl(request.url));
  if (!session) throw new Error("Unauthorized: This domain session is expired, revoked, or not bound here");
  await touchBinding(session);
  return session;
}

export async function isMasterAdmin(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "master_admin")
    .maybeSingle();
  return Boolean(data);
}

/** Cookie-based SSR/session bootstrap. Never trusts a user id or market supplied by the browser. */
export async function adminSessionFromCookie(request: Request): Promise<ActiveDomainSession | null> {
  const token = readCookie(request.headers.get("cookie"), SESSION_COOKIE);
  if (!token) return null;
  let sessionId: string;
  try {
    sessionId = sessionIdFromAccessToken(token);
  } catch {
    return null;
  }
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user || !(await isMasterAdmin(data.user.id))) return null;
  try {
    return await requireActiveDomainSession(request, data.user.id, sessionId);
  } catch {
    return null;
  }
}

export const requireMasterAdmin = createMiddleware({ type: "function" }).server(async ({ next, context }) => {
  const { userId } = context as unknown as { userId?: string };
  if (!userId || !(await isMasterAdmin(userId))) throw new Error("Forbidden");
  return next();
});

/** Add after requireSupabaseAuth on private server functions. */
export const requireDomainSession = createMiddleware({ type: "function" }).server(async ({ next, context }) => {
  const request = getRequest();
  const { userId } = context as unknown as { userId?: string };
  if (!userId) throw new Error("Unauthorized: authenticated user context is required");
  const token = (request.headers.get("authorization") ?? "").replace("Bearer ", "");
  const session = await requireActiveDomainSession(request, userId, sessionIdFromAccessToken(token));
  return next({ context: { domainSession: session } });
});
