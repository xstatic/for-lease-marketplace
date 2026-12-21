import { networkSettings } from "./network-settings.server";
import { FLIF_DESCRIPTOR, maintenanceActive } from "./gate3cd-rules";
import { geographicMarketName } from "./market-names";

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
    descriptor: !network && market ? `${geographicMarketName(market.display_name)} Rental Marketplace` : FLIF_DESCRIPTOR,
    brandColor: network ? "#1f2937" : market?.brand_color ?? "#1f2937",
    message: (network ? settings.maintenance_message : market?.maintenance_message) ?? null,
    estimatedRestore: (network ? settings.maintenance_estimated_restore : market?.maintenance_estimated_restore) ?? null,
  };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const PALM_PATHS = [
  "M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h2l1-1 1 1h4",
  "M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-3l-1-1-1 1h-3",
  "M5.89 9.71c-2.15 2.15-2.3 5.47-.35 7.43l4.24-4.25.7-.7.71-.71 2.12-2.12c-1.95-1.96-5.27-1.8-7.42.35",
  "M11 15.5c.5 2.5-.17 4.5-1 6.5h4c2-5.5-.5-12-1-14",
];

/** Same palm mark, name and descriptor hierarchy as the shared MarketLogo component, for the framework-free 503 page. */
function brandMarkHtml(name: string, descriptor: string, color: string): string {
  const paths = PALM_PATHS.map((d) => `<path d="${d}"/>`).join("");
  return `<div class="brand"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg><div><div class="brand-name">${escapeHtml(name)}</div><div class="brand-sub">${escapeHtml(descriptor)}</div></div></div>`;
}

export function maintenanceHtml(input: { name: string; descriptor?: string; brandColor: string; message: string | null; estimatedRestore: string | null }): string {
  const restore = input.estimatedRestore ? new Date(input.estimatedRestore).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC" : null;
  const color = /^#[0-9a-f]{6}$/i.test(input.brandColor) ? input.brandColor : "#1f2937";
  const custom = input.message?.trim() || null;
  const body = custom
    ? `<p>${escapeHtml(custom)}</p>`
    : `<p>This marketplace is temporarily unavailable while we perform scheduled maintenance. Please check back later.</p>`;
  const style = "*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#f7f5ef;color:#172433;font-family:Arial,sans-serif}main{width:100%;max-width:660px}section{background:white;border:1px solid #e4dfd4;border-radius:20px;padding:42px;box-shadow:0 18px 50px #17243318}.brand{display:flex;align-items:center;gap:10px}.brand svg{flex-shrink:0}.brand-name{font-family:Georgia,serif;font-size:24px;font-weight:700;line-height:1}.brand-sub{margin-top:5px;font-size:10px;font-weight:600;letter-spacing:.02em;text-transform:uppercase}h1{font-family:Georgia,serif;font-size:38px;line-height:1.15;margin:28px 0 18px}p{line-height:1.65;color:#52606d}small{display:block;margin-top:30px;padding-top:20px;border-top:1px solid #e4dfd4;color:#68737d;line-height:1.7}small a{color:inherit}@media(max-width:520px){section{padding:28px}h1{font-size:30px}}";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Maintenance | ${escapeHtml(input.name)}</title><style>${style}</style></head><body><main><section>${brandMarkHtml(input.name, input.descriptor ?? "A Florida Rental Marketplace", color)}<h1>We’ll be back shortly.</h1>${body}${restore ? `<p><strong>Estimated restoration:</strong> ${escapeHtml(restore)}</p>` : ""}<p>Existing accounts, listings and subscriptions are unchanged.</p><small>Owned and operated by X-Static Media Group.<br>Part of the <a href="https://forleaseinflorida.com">For Lease In Florida</a> rental network.</small></section></main></body></html>`;
}
