import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { adminSessionFromCookie, isMasterAdmin } from "./domain-session.server";
import { hostnameFromUrl, lookupHost } from "./market.server";
import { anonClient, finishSession } from "./account.server";
import { managementDirectoryOrder } from "./session-rules";

export type ManagementDirectoryItem = {
  id: string;
  slug: string;
  name: string;
  hostname: string;
  brandColor: string;
  status: "live" | "prelaunch" | "draft";
  coverage: string[];
};

export async function requireManagementHost(requestUrl: string) {
  const hostname = hostnameFromUrl(requestUrl);
  const { role, market } = await lookupHost(hostname);
  if (role !== "primary" || !market || market.kind !== "management" || market.status !== "live")
    throw new Error("For Lease Manager is not available on this address");
  return { hostname, market };
}

export async function managementDirectory(): Promise<ManagementDirectoryItem[]> {
  const { data, error } = await supabaseAdmin.from("market_domains")
    .select("hostname, markets!inner(id, slug, display_name, brand_color, status, kind)")
    .eq("role", "primary").eq("markets.kind", "regional")
    .in("markets.status", ["live", "prelaunch", "draft"]);
  if (error) throw new Error("Marketplace directory unavailable");
  const rows = (data ?? []).flatMap((row) => {
    const m = row.markets;
    return m.status === "live" || m.status === "prelaunch" || m.status === "draft"
      ? [{ id: m.id, slug: m.slug, name: m.display_name, hostname: row.hostname, brandColor: m.brand_color, status: m.status }]
      : [];
  });
  const ids = rows.map((r) => r.id);
  const { data: areas } = ids.length
    ? await supabaseAdmin.from("market_local_areas").select("market_id, name").in("market_id", ids).order("name")
    : { data: [] };
  return rows.map((row) => ({
    ...row,
    coverage: (areas ?? []).filter((a) => a.market_id === row.id).map((a) => a.name),
  })).sort(managementDirectoryOrder);
}

export async function managementHomepage(request: Request) {
  let host;
  try {
    host = await requireManagementHost(request.url);
  } catch {
    return null;
  }
  const [directory, admin] = await Promise.all([managementDirectory(), adminSessionFromCookie(request)]);
  return {
    hostname: host.hostname,
    directory,
    adminAuthenticated: admin?.market.id === host.market.id,
  };
}

export async function signInManagement(requestUrl: string, email: string, password: string, mfaGrantId?: string) {
  const { market } = await requireManagementHost(requestUrl);
  const normalized = email.trim().toLowerCase();
  if (normalized !== "admin@forleasemanager.com") return { error: "Email or password is incorrect." } as const;
  const { data, error } = await anonClient().auth.signInWithPassword({ email: normalized, password });
  if (error || !data.session) return { error: "Email or password is incorrect, or the email isn't confirmed." } as const;
  if (!(await isMasterAdmin(data.session.user.id))) return { error: "This account is not authorized for Master Admin access." } as const;
  const { consumeRequiredLoginGrant } = await import("./passkey.server");
  await consumeRequiredLoginGrant(requestUrl, normalized, data.session.user.id, mfaGrantId);
  return { session: await finishSession(data.session, market.id, market.slug) } as const;
}

export async function managementAdminAccount(request: Request) {
  let host;
  try {
    host = await requireManagementHost(request.url);
  } catch {
    return null;
  }
  const session = await adminSessionFromCookie(request);
  if (!session || session.market.id !== host.market.id) return null;
  const [{ data: user }, { listPasskeys }] = await Promise.all([
    supabaseAdmin.auth.admin.getUserById(session.userId),
    import("./passkey.server"),
  ]);
  return {
    email: user.user?.email ?? "Master Admin",
    hostname: host.hostname,
    passkeys: await listPasskeys(session),
  };
}
