import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireActiveDomainSession, sessionIdFromAccessToken } from "./domain-session.server";
import { readCookie, SESSION_COOKIE } from "./session-rules";

/**
 * True only for a valid, active session bound to this market whose user holds
 * Master Admin or UAT Tester. Authenticated visits renew rolling inactivity.
 */
export async function isVerifiedTester(cookieHeader: string | null, marketId: string, requestUrl: string): Promise<boolean> {
  const token = readCookie(cookieHeader, SESSION_COOKIE);
  if (!token) return false;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) return false;
  try {
    const session = await requireActiveDomainSession(
      new Request(requestUrl, { headers: { cookie: cookieHeader ?? "" } }),
      data.user.id,
      sessionIdFromAccessToken(token),
    );
    if (session.market.id !== marketId || session.market.kind !== "regional") return false;
  } catch {
    return false;
  }
  const { data: roles } = await supabaseAdmin
    .from("user_roles").select("role").eq("user_id", data.user.id).in("role", ["master_admin", "uat_tester"]);
  return (roles ?? []).length > 0;
}
