import { supabaseAdmin } from "@/integrations/supabase/client.server";

export async function hasTesterRole(userId: string): Promise<boolean> {
  const { data: roles } = await supabaseAdmin
    .from("user_roles").select("role").eq("user_id", userId).in("role", ["master_admin", "uat_tester"]);
  return (roles ?? []).length > 0;
}

/**
 * True only for a verified (or silently recovered) session bound to this regional market whose
 * user holds Master Admin or UAT Tester. Does not renew inactivity (page views do that).
 */
export async function isVerifiedTester(request: Request, marketId: string): Promise<boolean> {
  const { recoverForRequest } = await import("./session-recovery.server");
  const { session } = await recoverForRequest(request);
  if (!session || session.market.id !== marketId || session.market.kind !== "regional") return false;
  return hasTesterRole(session.userId);
}
