import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireDomainSession } from "./domain-session.middleware";
import { geographicMarketName } from "./market-names";

/** Master Admin only: every market, read on the server with the privileged client. */
export const adminListMarkets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireDomainSession])
  .handler(async ({ context }) => {
    const { data: isAdmin, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "master_admin" });
    if (error || !isAdmin) throw new Response("Forbidden", { status: 403 });
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("markets").select("slug, display_name, status").eq("kind", "regional").order("slug");
    return (data ?? []).map((m) => ({ slug: m.slug, name: geographicMarketName(m.display_name), status: m.status }));
  });
