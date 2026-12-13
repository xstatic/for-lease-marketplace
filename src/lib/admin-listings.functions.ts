import { createServerFn } from "@tanstack/react-start";
import { getRequest, setCookie, deleteCookie } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireDomainSession, requireMasterAdmin } from "./domain-session.middleware";
import type { Json } from "@/integrations/supabase/types";
import { editorErrorMessage, saveListingSchema, VIEW_MODE_COOKIE } from "./listing-editor-rules";
import { geographicMarketName } from "./market-names";

/**
 * Toolbar context. Reveals nothing (no markets, no email) unless the request carries a verified
 * Master Admin session bound to this regional host.
 */
export const getRegionalAdminContext = createServerFn({ method: "GET" }).handler(async () => {
  const request = getRequest();
  const { requestViewerMode, adminDirectory } = await import("./admin-listings.server");
  const { resolveMarketByHostname, hostnameFromUrl } = await import("./market.server");
  const host = hostnameFromUrl(request.url);
  const market = await resolveMarketByHostname(host);
  if (!market || market.kind !== "regional") return { admin: null };
  const viewer = await requestViewerMode(request);
  if (!viewer.isMasterAdmin || !viewer.userId) return { admin: null };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { readCookie, SESSION_INACTIVITY_MS } = await import("./session-rules");
  const { CLIENT_ID_COOKIE, validClientId, switcherBadge } = await import("./session-recovery-rules");
  const clientId = validClientId(readCookie(request.headers.get("cookie"), CLIENT_ID_COOKIE));
  const [{ data: user }, directory, bindings] = await Promise.all([
    supabaseAdmin.auth.admin.getUserById(viewer.userId),
    adminDirectory(),
    clientId
      ? supabaseAdmin.from("session_markets").select("market_id").eq("user_id", viewer.userId).eq("client_instance_id", clientId)
          .is("revoked_at", null).gt("last_active_at", new Date(Date.now() - SESSION_INACTIVITY_MS).toISOString())
      : Promise.resolve({ data: [] as { market_id: string }[] }),
  ]);
  // Badges are informational: the destination still verifies or recovers its own session.
  const active = new Set((bindings.data ?? []).map((b) => b.market_id));
  const markets = directory.markets.map(({ marketId, ...m }) => ({ ...m, badge: switcherBadge(marketId, active) }));
  return { admin: {
    mode: viewer.mode,
    email: user.user?.email ?? "",
    currentHost: host,
    marketName: geographicMarketName(market.displayName),
    marketStatus: market.status,
    markets,
    managementHost: directory.managementHost,
    clientId,
  } };
});

/** View as Visitor toggle: a host-only cookie read by server reads; the sign-in session is untouched. */
export const setViewMode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireDomainSession, requireMasterAdmin])
  .inputValidator((d) => z.object({ mode: z.enum(["admin", "visitor"]) }).parse(d))
  .handler(({ data }) => {
    if (data.mode === "visitor") setCookie(VIEW_MODE_COOKIE, "visitor", { httpOnly: true, secure: true, sameSite: "lax", path: "/" });
    else deleteCookie(VIEW_MODE_COOKIE, { path: "/" });
    return { mode: data.mode };
  });

export const getListingForEdit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireDomainSession, requireMasterAdmin])
  .inputValidator((d) => z.object({ slug: z.string().min(1).max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const { listingForEdit } = await import("./admin-listings.server");
    const listing = await listingForEdit(context.domainSession.market.id, data.slug);
    if (!listing) throw new Error("This listing is not part of this marketplace.");
    return listing;
  });

/** Atomic save: listing, arrangements and media in one database transaction. */
export const saveListingAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireDomainSession, requireMasterAdmin])
  .inputValidator((d) => saveListingSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: savedAt, error } = await supabaseAdmin.rpc("admin_save_listing", {
      _actor: context.userId,
      _market: context.domainSession.market.id,
      _listing: data.listingId,
      _expected_updated_at: data.expectedUpdatedAt,
      _listing_data: data.listing as unknown as Json,
      _arrangements: data.arrangements as unknown as Json,
      _media: data.media as unknown as Json,
    });
    if (error) {
      console.error("saveListingAdmin failed", error.code, error.message);
      return { ok: false as const, message: editorErrorMessage(error.code, error.message) };
    }
    return { ok: true as const, updatedAt: String(savedAt) };
  });
