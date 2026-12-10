import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { adminSessionFromCookie } from "./domain-session.server";
import { requireManagementHost, managementDirectory } from "./management.server";
import { resolveScope, summarize, type DashListing, type DashMember, type DashInquiry } from "./dashboard-rules";
import { geographicMarketName } from "./market-names";

export async function dashboardData(request: Request, selected: string | undefined) {
  let host;
  try { host = await requireManagementHost(request.url); } catch { return null; }
  const session = await adminSessionFromCookie(request);
  if (!session || session.market.id !== host.market.id) return null;
  const directory = await managementDirectory();
  const markets = directory.map((d) => ({ id: d.id, slug: d.slug, name: geographicMarketName(d.name), hostname: d.hostname, status: d.status }));
  const ids = markets.map((m) => m.id);
  const [listings, members, inquiries, events] = await Promise.all([
    supabaseAdmin.from("listings").select("market_id, status, category, is_claimed, is_test_inventory").in("market_id", ids),
    supabaseAdmin.from("market_memberships").select("market_id, account_type, revoked_at").in("market_id", ids),
    supabaseAdmin.from("listing_inquiries").select("market_id, created_at").in("market_id", ids),
    supabaseAdmin.from("admin_security_events").select("id, event_type, created_at").order("created_at", { ascending: false }).limit(8),
  ]);
  if (listings.error || members.error || inquiries.error || events.error) throw new Error("Dashboard data unavailable");
  const scope = resolveScope(selected, markets);
  return {
    hostname: host.hostname,
    scope,
    allMarkets: markets,
    summary: summarize(scope, markets, (listings.data ?? []) as DashListing[], (members.data ?? []) as DashMember[], (inquiries.data ?? []) as DashInquiry[], new Date()),
    events: (events.data ?? []).map((e) => ({ id: e.id, type: e.event_type, at: e.created_at })),
  };
}
