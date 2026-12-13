import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";

async function admin() {
  const { requireCommandAdmin } = await import("./market-manager.server");
  await requireCommandAdmin(getRequest());
}

export const getEmailMarketingManager = createServerFn({ method: "GET" }).handler(async () => {
  try { await admin(); } catch { return null; }
  const { emailMarketingManager } = await import("./email-marketing.server");
  return emailMarketingManager();
});

export const assignMailerLiteGroup = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug: z.string().max(80).nullable(), groupId: z.string().max(100).nullable() }).parse(d))
  .handler(async ({ data }) => {
    await admin();
    const { assignEmailGroup } = await import("./email-marketing.server");
    return assignEmailGroup(data.slug, data.groupId);
  });

export const registerMailerLite = createServerFn({ method: "POST" }).handler(async () => {
  await admin();
  const { registerEmailWebhook } = await import("./email-marketing.server");
  return registerEmailWebhook();
});

export const exportMailerLiteGroup = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ groupId: z.string().min(1).max(100) }).parse(d))
  .handler(async ({ data }) => {
    await admin();
    const { exportEmailGroup } = await import("./email-marketing.server");
    return exportEmailGroup(data.groupId);
  });

export const getNetworkSettings = createServerFn({ method: "GET" }).handler(async () => {
  try { await admin(); } catch { return null; }
  const { publicNetworkSettings } = await import("./network-settings.server");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { geographicMarketName } = await import("./market-names");
  const [settings, marketsResult] = await Promise.all([
    publicNetworkSettings(),
    supabaseAdmin.from("markets").select("id, slug, display_name, status, maintenance_enabled, maintenance_message, maintenance_estimated_restore").eq("kind", "regional").order("display_name"),
  ]);
  if (marketsResult.error) throw new Error("Marketplace settings are unavailable");
  return {
    settings,
    markets: marketsResult.data.map((m) => ({ ...m, name: geographicMarketName(m.display_name), domain: null as string | null })),
  };
});

export const saveComingSoonTemplate = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    headline: z.string().trim().min(3).max(140),
    description: z.string().trim().min(10).max(500),
    imageUrl: z.string().trim().max(1000).nullable(),
  }).parse(d))
  .handler(async ({ data }) => {
    await admin();
    if (data.imageUrl && !/^https:\/\//i.test(data.imageUrl)) return { error: "Imagery must use an absolute HTTPS URL" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("network_settings").update({ coming_soon_headline: data.headline, coming_soon_description: data.description, coming_soon_image_url: data.imageUrl || null, updated_at: new Date().toISOString() }).eq("id", true);
    return error ? { error: "Coming Soon template could not be saved" } : { ok: true };
  });

const maintenanceInput = z.object({
  slug: z.string().max(80).nullable(),
  enabled: z.boolean(),
  message: z.string().trim().max(500).nullable(),
  estimatedRestore: z.string().datetime().nullable(),
});

export const saveMaintenance = createServerFn({ method: "POST" })
  .inputValidator((d) => maintenanceInput.parse(d))
  .handler(async ({ data }) => {
    await admin();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.slug === null) {
      const { error } = await supabaseAdmin.from("network_settings").update({ network_maintenance_enabled: data.enabled, maintenance_message: data.message, maintenance_estimated_restore: data.estimatedRestore, updated_at: new Date().toISOString() }).eq("id", true);
      return error ? { error: "Network maintenance settings could not be saved" } : { ok: true };
    }
    const { error } = await supabaseAdmin.from("markets").update({ maintenance_enabled: data.enabled, maintenance_message: data.message, maintenance_estimated_restore: data.estimatedRestore }).eq("slug", data.slug).eq("kind", "regional");
    return error ? { error: "Marketplace maintenance settings could not be saved" } : { ok: true };
  });
