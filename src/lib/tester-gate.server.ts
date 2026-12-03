import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** HttpOnly, host-only cookie carrying the access token so page requests can be gated server-side. */
export const SESSION_COOKIE = "fl_at";

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

function sessionIdFromToken(token: string): string | null {
  try {
    const claims = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()) as { session_id?: string };
    return claims.session_id ?? null;
  } catch {
    return null;
  }
}

/**
 * True only when the request carries a valid session that is bound to this market
 * and the user holds Master Admin or UAT Tester. Verified against the auth server.
 */
export async function isVerifiedTester(cookieHeader: string | null, marketId: string): Promise<boolean> {
  const token = readCookie(cookieHeader, SESSION_COOKIE);
  if (!token) return false;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) return false;
  const sessionId = sessionIdFromToken(token);
  if (!sessionId) return false;
  const { data: bound } = await supabaseAdmin
    .from("session_markets").select("market_id").eq("session_id", sessionId).eq("user_id", data.user.id).maybeSingle();
  if (bound?.market_id !== marketId) return false;
  const { data: roles } = await supabaseAdmin
    .from("user_roles").select("role").eq("user_id", data.user.id).in("role", ["master_admin", "uat_tester"]);
  return (roles ?? []).length > 0;
}
