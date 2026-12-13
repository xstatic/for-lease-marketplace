import { networkSettings } from "./network-settings.server";
import { maintenanceActive } from "./gate3cd-rules";

export async function maintenanceForMarket(marketId: string | null) {
  const settings = await networkSettings();
  let market: { maintenance_enabled: boolean; maintenance_message: string | null; maintenance_estimated_restore: string | null; display_name: string; brand_color: string } | null = null;
  if (marketId) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("markets").select("maintenance_enabled, maintenance_message, maintenance_estimated_restore, display_name, brand_color").eq("id", marketId).single();
    market = data;
  }
  const network = settings.network_maintenance_enabled;
  const active = maintenanceActive(network, market?.maintenance_enabled ?? false);
  return {
    active,
    network,
    name: network ? "For Lease In Florida" : market?.display_name ?? "For Lease In Florida",
    brandColor: network ? "#1f2937" : market?.brand_color ?? "#1f2937",
    message: (network ? settings.maintenance_message : market?.maintenance_message) ?? null,
    estimatedRestore: (network ? settings.maintenance_estimated_restore : market?.maintenance_estimated_restore) ?? null,
  };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function maintenanceHtml(input: { name: string; brandColor: string; message: string | null; estimatedRestore: string | null }): string {
  const restore = input.estimatedRestore ? new Date(input.estimatedRestore).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC" : null;
  const color = /^#[0-9a-f]{6}$/i.test(input.brandColor) ? input.brandColor : "#1f2937";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Maintenance | ${escapeHtml(input.name)}</title><style>body{margin:0;background:#f7f5ef;color:#172433;font-family:Arial,sans-serif}main{max-width:660px;margin:8vh auto;padding:32px}section{background:white;border:1px solid #e4dfD4;border-radius:20px;padding:42px;box-shadow:0 18px 50px #17243318}.mark{color:${color};font-size:42px}h1{font-family:Georgia,serif;font-size:38px;line-height:1.15;margin:18px 0}p{line-height:1.65;color:#52606d}small{display:block;margin-top:30px;padding-top:20px;border-top:1px solid #e4dfd4;color:#68737d}</style></head><body><main><section><div class="mark" aria-hidden="true">🌴</div><div>${escapeHtml(input.name)}</div><h1>We’ll be back shortly.</h1><p>${escapeHtml(input.message || "This marketplace is temporarily unavailable while we perform scheduled maintenance.")}</p>${restore ? `<p><strong>Estimated restoration:</strong> ${escapeHtml(restore)}</p>` : ""}<p>Please check back later. Existing accounts, listings and subscriptions are unchanged.</p><small>Owned and operated by X-Static Media Group.</small></section></main></body></html>`;
}
