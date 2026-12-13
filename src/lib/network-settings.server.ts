import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type NetworkSettings = {
  coming_soon_headline: string;
  coming_soon_description: string;
  coming_soon_image_url: string | null;
  statewide_mailerlite_group_id: string | null;
  network_maintenance_enabled: boolean;
  maintenance_message: string | null;
  maintenance_estimated_restore: string | null;
  mailerlite_webhook_id: string | null;
  mailerlite_webhook_url: string | null;
  mailerlite_webhook_secret: string | null;
};

export async function networkSettings(): Promise<NetworkSettings> {
  const { data, error } = await supabaseAdmin.from("network_settings").select("*").eq("id", true).single();
  if (error || !data) throw new Error("Network settings are unavailable");
  return data;
}

export async function publicNetworkSettings() {
  const settings = await networkSettings();
  return {
    coming_soon_headline: settings.coming_soon_headline,
    coming_soon_description: settings.coming_soon_description,
    coming_soon_image_url: settings.coming_soon_image_url,
    statewide_mailerlite_group_id: settings.statewide_mailerlite_group_id,
    network_maintenance_enabled: settings.network_maintenance_enabled,
    maintenance_message: settings.maintenance_message,
    maintenance_estimated_restore: settings.maintenance_estimated_restore,
    mailerlite_webhook_id: settings.mailerlite_webhook_id,
    mailerlite_webhook_url: settings.mailerlite_webhook_url,
  };
}
