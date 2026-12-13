export const FLIF_HOST = "forleaseinflorida.com";
export const FLIF_NAME = "For Lease In Florida";
export const FLIF_DESCRIPTOR = "A Florida Rental Marketplace";
export const MAILERLITE_WEBHOOK_PATH = "/api/public/mailerlite-webhook";

export const MAILERLITE_EVENTS = [
  "subscriber.created",
  "subscriber.updated",
  "subscriber.active",
  "subscriber.unsubscribed",
  "subscriber.added_to_group",
  "subscriber.removed_from_group",
  "subscriber.bounced",
  "subscriber.spam_reported",
  "subscriber.deleted",
] as const;

export type MarketingSource = "coming_soon" | "flif" | "registration" | "account_preferences" | "mailerlite_webhook";
export type SubscriberStatus = "unconfirmed" | "active" | "unsubscribed" | "bounced" | "junk" | "deleted";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function uniqueStrings(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

export function comingSoonCopy(template: string, variables: { market: string; coverage: string }): string {
  return template.replaceAll("{market}", variables.market).replaceAll("{coverage}", variables.coverage);
}

export function maintenanceActive(networkEnabled: boolean, marketEnabled: boolean): boolean {
  return networkEnabled || marketEnabled;
}

export function mayRequestMarketing(status: SubscriberStatus | null): boolean {
  return status !== "bounced" && status !== "junk" && status !== "deleted";
}

export function statusFromWebhook(eventType: string, subscriberStatus: string | undefined): SubscriberStatus | null {
  if (eventType === "subscriber.unsubscribed") return "unsubscribed";
  if (eventType === "subscriber.bounced") return "bounced";
  if (eventType === "subscriber.spam_reported") return "junk";
  if (eventType === "subscriber.deleted") return "deleted";
  if (eventType === "subscriber.removed_from_group") return "unsubscribed";
  if (["subscriber.created", "subscriber.updated", "subscriber.active", "subscriber.added_to_group"].includes(eventType)) {
    return subscriberStatus === "active" ? "active" : "unconfirmed";
  }
  return null;
}

export function subscriptionMessage(status: SubscriberStatus): string {
  if (status === "active") return "Your email preferences are active.";
  return "Check your email to confirm your subscription with MailerLite. Your subscription is pending until you confirm.";
}

export function csvCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function subscriberCsv(rows: { email: string; status: string; groups?: string[] }[]): string {
  return ["email,status", ...rows.map((r) => `${csvCell(r.email)},${csvCell(r.status)}`)].join("\r\n");
}

export function webhookSubscriptionScope(status: SubscriberStatus): "exclude-unsubscribed" | "all" {
  return status === "active" || status === "unconfirmed" ? "exclude-unsubscribed" : "all";
}

/** Directory ordering is shared by FLM and FLIF: Live first, then upcoming, alphabetical within each. */
export function directoryOrder(a: { status: string; name: string }, b: { status: string; name: string }): number {
  return (a.status === "live" ? 0 : 1) - (b.status === "live" ? 0 : 1) || a.name.localeCompare(b.name);
}
