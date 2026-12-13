import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { listMailerLiteGroups, mailerLiteGroupSubscribers, registerMailerLiteWebhook } from "./mailerlite.server";
import { subscriptionAdminSummary } from "./subscription.server";
import { subscriberCsv, MAILERLITE_WEBHOOK_PATH } from "./gate3cd-rules";
import { networkSettings } from "./network-settings.server";

export async function emailMarketingManager() {
  try {
    return { connection: "connected" as const, ...(await subscriptionAdminSummary()) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "MailerLite connection failed";
    const { data: markets } = await supabaseAdmin.from("markets").select("id, slug, display_name, status, mailerlite_group_id").eq("kind", "regional").order("display_name");
    const settings = await networkSettings();
    return {
      connection: "error" as const,
      connectionError: message,
      groups: [],
      markets: (markets ?? []).map((m) => ({ ...m, syncIssues: 0, latestIssue: null, lastSyncedAt: null })),
      settings: {
        coming_soon_headline: settings.coming_soon_headline,
        coming_soon_description: settings.coming_soon_description,
        coming_soon_image_url: settings.coming_soon_image_url,
        statewide_mailerlite_group_id: settings.statewide_mailerlite_group_id,
        network_maintenance_enabled: settings.network_maintenance_enabled,
        maintenance_message: settings.maintenance_message,
        maintenance_estimated_restore: settings.maintenance_estimated_restore,
        mailerlite_webhook_id: settings.mailerlite_webhook_id,
        mailerlite_webhook_url: settings.mailerlite_webhook_url,
      },
    };
  }
}

export async function assignEmailGroup(slug: string | null, groupId: string | null) {
  if (groupId) {
    const groups = await listMailerLiteGroups();
    if (!groups.some((g) => g.id === groupId)) return { error: "Select an existing MailerLite group" } as const;
  }
  if (slug === null) {
    const { error } = await supabaseAdmin.from("network_settings").update({ statewide_mailerlite_group_id: groupId, updated_at: new Date().toISOString() }).eq("id", true);
    return error ? { error: "Statewide group assignment could not be saved" } as const : { ok: true } as const;
  }
  const { error } = await supabaseAdmin.from("markets").update({ mailerlite_group_id: groupId }).eq("slug", slug).eq("kind", "regional");
  return error ? { error: "Marketplace group assignment could not be saved" } as const : { ok: true } as const;
}

export async function registerEmailWebhook() {
  const url = `https://forleasemanager.com${MAILERLITE_WEBHOOK_PATH}`;
  const webhook = await registerMailerLiteWebhook(url);
  if (!webhook.secret) return { error: "MailerLite did not return the webhook signing secret. No endpoint was enabled locally." } as const;
  const { error } = await supabaseAdmin.from("network_settings").update({
    mailerlite_webhook_id: webhook.id,
    mailerlite_webhook_url: webhook.url,
    mailerlite_webhook_secret: webhook.secret,
    updated_at: new Date().toISOString(),
  }).eq("id", true);
  if (error) return { error: "Webhook was registered but its signing secret could not be stored" } as const;
  return { ok: true, id: webhook.id, url: webhook.url } as const;
}

export async function exportEmailGroup(groupId: string) {
  const groups = await listMailerLiteGroups();
  const group = groups.find((g) => g.id === groupId);
  if (!group) return { error: "MailerLite group not found" } as const;
  const rows = await mailerLiteGroupSubscribers(groupId);
  return { filename: `${group.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-subscribers.csv`, csv: subscriberCsv(rows) } as const;
}
