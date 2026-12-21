import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { networkSettings } from "./network-settings.server";
import { listMailerLiteGroups, removeMailerLiteGroup, upsertMailerLiteSubscriber } from "./mailerlite.server";
import {
  mayRequestMarketing, normalizeEmail, statusFromWebhook, subscriptionMessage, uniqueStrings, webhookSubscriptionScope,
  type MarketingSource, type SubscriberStatus,
} from "./gate3cd-rules";

export type GroupSelection = { marketId: string | null; groupId: string };
type SubscriberRow = {
  id: string;
  email: string;
  normalized_email: string;
  user_id: string | null;
  provider_subscriber_id: string | null;
  provider_status: SubscriberStatus;
};

function toSubscriberRow<T extends { provider_status: string }>(row: T): T & { provider_status: SubscriberStatus } {
  return { ...row, provider_status: row.provider_status as SubscriberStatus };
}

async function validatedSelections(selections: GroupSelection[]): Promise<GroupSelection[]> {
  const unique = [...new Map(selections.map((s) => [s.groupId, s])).values()];
  if (!unique.length) return [];
  const settings = await networkSettings();
  const marketIds = unique.flatMap((s) => s.marketId ? [s.marketId] : []);
  const { data: markets, error } = marketIds.length
    ? await supabaseAdmin.from("markets").select("id, mailerlite_group_id, status").in("id", marketIds).eq("kind", "regional")
    : { data: [], error: null };
  if (error) throw new Error("Marketplace subscriptions are unavailable");
  for (const selection of unique) {
    if (selection.marketId === null) {
      if (!settings.statewide_mailerlite_group_id || selection.groupId !== settings.statewide_mailerlite_group_id)
        throw new Error("The statewide subscription is not configured");
      continue;
    }
    const market = (markets ?? []).find((m) => m.id === selection.marketId);
    if (!market || market.mailerlite_group_id !== selection.groupId || market.status === "archived" || market.status === "suspended")
      throw new Error("A selected marketplace subscription is not available");
  }
  return unique;
}

async function subscriberForEmail(email: string, userId: string | null): Promise<SubscriberRow | null> {
  const normalized = normalizeEmail(email);
  const { data, error } = await supabaseAdmin.from("marketing_subscribers").select("id, email, normalized_email, user_id, provider_subscriber_id, provider_status")
    .eq("normalized_email", normalized).maybeSingle();
  if (error) throw new Error("Subscription identity could not be checked");
  if (data && userId && !data.user_id) {
    await supabaseAdmin.from("marketing_subscribers").update({ user_id: userId, updated_at: new Date().toISOString() }).eq("id", data.id);
    return toSubscriberRow({ ...data, user_id: userId });
  }
  return data ? toSubscriberRow(data) : null;
}

async function ensureSubscriber(email: string, userId: string | null): Promise<SubscriberRow> {
  const normalized = normalizeEmail(email);
  const existing = await subscriberForEmail(normalized, userId);
  if (existing) return existing;
  const { data, error } = await supabaseAdmin.from("marketing_subscribers")
    .insert({ email: normalized, normalized_email: normalized, user_id: userId })
    .select("id, email, normalized_email, user_id, provider_subscriber_id, provider_status").single();
  if (error || !data) {
    // A concurrent request may have won the unique normalized-email insert.
    const raced = await subscriberForEmail(normalized, userId);
    if (raced) return raced;
    throw new Error("Subscription could not be recorded");
  }
  return toSubscriberRow(data);
}

export type SubscriptionResult = {
  ok: boolean;
  status: SubscriberStatus;
  message: string;
  syncError?: string;
};

/** One shared implementation for Coming Soon, FLIF, registration and Account Email Preferences. */
export async function recordAndSyncSubscription(input: {
  email: string;
  userId?: string | null;
  source: Exclude<MarketingSource, "mailerlite_webhook">;
  selections: GroupSelection[];
}): Promise<SubscriptionResult> {
  const email = normalizeEmail(input.email);
  const selections = await validatedSelections(input.selections);
  if (!selections.length) return { ok: false, status: "unconfirmed", message: "Select at least one email subscription." };
  const existing = await subscriberForEmail(email, input.userId ?? null);
  if (!mayRequestMarketing(existing?.provider_status ?? null)) {
    return { ok: false, status: existing!.provider_status, message: "This address cannot be reactivated automatically. Contact the marketplace for help." };
  }
  const subscriber = existing ?? await ensureSubscriber(email, input.userId ?? null);
  const now = new Date().toISOString();
  for (const selection of selections) {
    const status: SubscriberStatus = subscriber.provider_status === "active" ? "active" : "unconfirmed";
    const { error } = await supabaseAdmin.from("marketing_subscriptions").upsert({
      subscriber_id: subscriber.id,
      market_id: selection.marketId,
      group_id: selection.groupId,
      source: input.source,
      status,
      consented_at: now,
      confirmed_at: status === "active" ? now : null,
      sync_status: "pending",
      sync_error: null,
      updated_at: now,
    }, { onConflict: "subscriber_id,group_id" });
    if (error) throw new Error("Consent could not be recorded");
    await supabaseAdmin.from("marketing_consent_events").insert({
      subscriber_id: subscriber.id, market_id: selection.marketId, group_id: selection.groupId, source: input.source, action: "opt_in", occurred_at: now,
    });
  }

  try {
    // No status/double_optin override: MailerLite's native account-wide confirmation governs every source.
    const provider = await upsertMailerLiteSubscriber(email, uniqueStrings(selections.map((s) => s.groupId)));
    const providerStatus = provider.status as SubscriberStatus;
    const confirmedAt = providerStatus === "active" ? now : null;
    await supabaseAdmin.from("marketing_subscribers").update({
      provider_subscriber_id: provider.id,
      provider_status: providerStatus,
      sync_status: "synced",
      sync_error: null,
      last_synced_at: now,
      updated_at: now,
    }).eq("id", subscriber.id);
    await supabaseAdmin.from("marketing_subscriptions").update({
      status: providerStatus,
      confirmed_at: confirmedAt,
      sync_status: "synced",
      sync_error: null,
      last_synced_at: now,
      updated_at: now,
    }).eq("subscriber_id", subscriber.id).in("group_id", selections.map((s) => s.groupId));
    return { ok: true, status: providerStatus, message: subscriptionMessage(providerStatus) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "MailerLite synchronization failed";
    console.error("Marketing subscription synchronization failed", message);
    await supabaseAdmin.from("marketing_subscribers").update({ sync_status: "failed", sync_error: message, updated_at: now }).eq("id", subscriber.id);
    await supabaseAdmin.from("marketing_subscriptions").update({ sync_status: "failed", sync_error: message, updated_at: now })
      .eq("subscriber_id", subscriber.id).in("group_id", selections.map((s) => s.groupId));
    return {
      ok: false,
      status: subscriber.provider_status,
      message: "We received your request but couldn't finish setting up your subscription. Please try again; no subscription is confirmed yet.",
      syncError: message,
    };
  }
}

export async function comingSoonSubscription(requestUrl: string, email: string) {
  const { hostnameFromUrl, lookupHost } = await import("./market.server");
  const { role, market } = await lookupHost(hostnameFromUrl(requestUrl));
  if (role !== "primary" || !market || market.kind !== "regional" || !["draft", "prelaunch"].includes(market.status))
    return { ok: false, status: "unconfirmed" as const, message: "This subscription form is not available." };
  const { data } = await supabaseAdmin.from("markets").select("mailerlite_group_id").eq("id", market.id).single();
  if (!data?.mailerlite_group_id) return { ok: false, status: "unconfirmed" as const, message: "Launch notifications are not configured yet." };
  return recordAndSyncSubscription({ email, source: "coming_soon", selections: [{ marketId: market.id, groupId: data.mailerlite_group_id }] });
}

export async function flifSubscription(requestUrl: string, email: string, marketIds: string[], statewide: boolean) {
  const { hostnameFromUrl } = await import("./market.server");
  const { lookupDirectoryHost } = await import("./directory.server");
  const directory = await lookupDirectoryHost(hostnameFromUrl(requestUrl));
  if (!directory || directory.role !== "primary") return { ok: false, status: "unconfirmed" as const, message: "This subscription form is not available." };
  const settings = await networkSettings();
  const requestedIds = uniqueStrings(marketIds);
  const { data: markets } = requestedIds.length
    ? await supabaseAdmin.from("markets").select("id, mailerlite_group_id, status").in("id", requestedIds).eq("kind", "regional")
    : { data: [] };
  if ((markets ?? []).length !== requestedIds.length) return { ok: false, status: "unconfirmed" as const, message: "A selected marketplace subscription is not available." };
  const selections: GroupSelection[] = (markets ?? []).flatMap((m) => m.mailerlite_group_id && m.status !== "archived" && m.status !== "suspended"
    ? [{ marketId: m.id, groupId: m.mailerlite_group_id }] : []);
  if (statewide && settings.statewide_mailerlite_group_id)
    selections.push({ marketId: null, groupId: settings.statewide_mailerlite_group_id });
  return recordAndSyncSubscription({ email, source: "flif", selections });
}

export async function accountPreferences(userId: string) {
  const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(userId);
  const email = authUser.user?.email;
  if (!email) throw new Error("No account email is available");
  const [settings, marketsResult, subscriber] = await Promise.all([
    networkSettings(),
    supabaseAdmin.from("markets").select("id, slug, display_name, mailerlite_group_id, status").eq("kind", "regional").in("status", ["draft", "prelaunch", "live"]).order("display_name"),
    subscriberForEmail(email, userId),
  ]);
  if (marketsResult.error) throw new Error("Email preferences are unavailable");
  const { data: subscriptions } = subscriber
    ? await supabaseAdmin.from("marketing_subscriptions").select("group_id, status, sync_status, sync_error").eq("subscriber_id", subscriber.id)
    : { data: [] };
  const stateFor = (groupId: string) => {
    const row = (subscriptions ?? []).find((s) => s.group_id === groupId);
    return { selected: row ? row.status !== "unsubscribed" && row.status !== "deleted" : false, status: row?.status ?? "unsubscribed", syncStatus: row?.sync_status ?? null };
  };
  return {
    email,
    providerStatus: subscriber?.provider_status ?? null,
    markets: (marketsResult.data ?? []).flatMap((m) => m.mailerlite_group_id ? [{
      id: m.id, slug: m.slug, name: m.display_name, groupId: m.mailerlite_group_id, ...stateFor(m.mailerlite_group_id),
    }] : []),
    statewide: settings.statewide_mailerlite_group_id ? { groupId: settings.statewide_mailerlite_group_id, name: "For Lease In Florida", ...stateFor(settings.statewide_mailerlite_group_id) } : null,
  };
}

export async function saveAccountPreferences(userId: string, selectedMarketIds: string[], statewide: boolean): Promise<SubscriptionResult> {
  const prefs = await accountPreferences(userId);
  if (!mayRequestMarketing(prefs.providerStatus)) return { ok: false, status: prefs.providerStatus!, message: "This address cannot be reactivated automatically. Contact the marketplace for help." };
  const selected = new Set(selectedMarketIds);
  const selections: GroupSelection[] = prefs.markets.filter((m) => selected.has(m.id)).map((m) => ({ marketId: m.id, groupId: m.groupId }));
  if (statewide && prefs.statewide) selections.push({ marketId: null, groupId: prefs.statewide.groupId });
  const selectedGroups = new Set(selections.map((s) => s.groupId));
  const current = [...prefs.markets.map((m) => ({ groupId: m.groupId, marketId: m.id, selected: m.selected })), ...(prefs.statewide ? [{ groupId: prefs.statewide.groupId, marketId: null, selected: prefs.statewide.selected }] : [])];
  const removals = current.filter((g) => g.selected && !selectedGroups.has(g.groupId));
  const subscriber = await subscriberForEmail(prefs.email, userId);
  const now = new Date().toISOString();

  try {
    for (const removal of removals) {
      if (subscriber?.provider_subscriber_id) await removeMailerLiteGroup(subscriber.provider_subscriber_id, removal.groupId);
      if (subscriber) {
        await supabaseAdmin.from("marketing_subscriptions").update({ status: "unsubscribed", unsubscribed_at: now, sync_status: "synced", sync_error: null, updated_at: now })
          .eq("subscriber_id", subscriber.id).eq("group_id", removal.groupId);
        await supabaseAdmin.from("marketing_consent_events").insert({ subscriber_id: subscriber.id, market_id: removal.marketId, group_id: removal.groupId, source: "account_preferences", action: "opt_out", occurred_at: now });
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Group removal failed";
    console.error("Marketing group removal failed", message);
    if (subscriber) await supabaseAdmin.from("marketing_subscriptions").update({ sync_status: "failed", sync_error: message, updated_at: now })
      .eq("subscriber_id", subscriber.id).in("group_id", removals.map((r) => r.groupId));
    return { ok: false, status: subscriber?.provider_status ?? "unconfirmed", message: "Some of your changes could not be saved. Please try again.", syncError: message };
  }

  if (!selections.length) return { ok: true, status: subscriber?.provider_status ?? "unsubscribed", message: "Your regional and statewide email subscriptions have been removed." };
  return recordAndSyncSubscription({ email: prefs.email, userId, source: "account_preferences", selections });
}

export async function processMailerLiteEvent(rawBody: string): Promise<void> {
  const payload = JSON.parse(rawBody) as Record<string, unknown>;
  const eventType = String(payload["type"] ?? payload["event"] ?? "");
  const nested = payload["subscriber"];
  const subscriberData = (nested && typeof nested === "object" ? nested : payload) as Record<string, unknown>;
  const email = typeof subscriberData["email"] === "string" ? normalizeEmail(subscriberData["email"]) : null;
  if (!email) return;
  const providerId = typeof subscriberData["id"] === "string" ? subscriberData["id"] : null;
  const groupData = payload["group"] as { id?: unknown } | undefined;
  const groupId = typeof groupData?.id === "string" ? groupData.id : null;
  const status = statusFromWebhook(eventType, typeof subscriberData["status"] === "string" ? subscriberData["status"] : undefined);
  if (!status) return;
  let subscriber = await subscriberForEmail(email, null);
  if (!subscriber && (eventType === "subscriber.created" || eventType === "subscriber.active" || eventType === "subscriber.added_to_group")) {
    subscriber = await ensureSubscriber(email, null);
  }
  if (!subscriber) return;
  const now = new Date().toISOString();
  const globalEvent = ["subscriber.unsubscribed", "subscriber.bounced", "subscriber.spam_reported", "subscriber.deleted", "subscriber.active", "subscriber.updated"].includes(eventType);
  if (globalEvent) {
    await supabaseAdmin.from("marketing_subscribers").update({ provider_subscriber_id: providerId ?? subscriber.provider_subscriber_id, provider_status: status, sync_status: "synced", sync_error: null, last_synced_at: now, updated_at: now }).eq("id", subscriber.id);
    const update = {
      status,
      confirmed_at: status === "active" ? now : null,
      unsubscribed_at: status === "unsubscribed" ? now : null,
      sync_status: "synced", sync_error: null, last_synced_at: now, updated_at: now,
    };
    if (webhookSubscriptionScope(status) === "exclude-unsubscribed") {
      // Confirmation activates newly pending consent and existing active groups, never a group explicitly removed earlier.
      await supabaseAdmin.from("marketing_subscriptions").update(update).eq("subscriber_id", subscriber.id).neq("status", "unsubscribed");
    } else {
      await supabaseAdmin.from("marketing_subscriptions").update(update).eq("subscriber_id", subscriber.id);
    }
  }
  if (groupId && (eventType === "subscriber.added_to_group" || eventType === "subscriber.removed_from_group")) {
    const { data: market } = await supabaseAdmin.from("markets").select("id").eq("mailerlite_group_id", groupId).maybeSingle();
    const settings = await networkSettings();
    const marketId = market?.id ?? (settings.statewide_mailerlite_group_id === groupId ? null : undefined);
    if (marketId !== undefined) {
      await supabaseAdmin.from("marketing_subscriptions").upsert({
        subscriber_id: subscriber.id, market_id: marketId, group_id: groupId, source: "mailerlite_webhook", status,
        confirmed_at: status === "active" ? now : null, unsubscribed_at: status === "unsubscribed" ? now : null,
        sync_status: "synced", sync_error: null, last_synced_at: now, updated_at: now,
      }, { onConflict: "subscriber_id,group_id" });
      await supabaseAdmin.from("marketing_consent_events").insert({
        subscriber_id: subscriber.id, market_id: marketId, group_id: groupId, source: "mailerlite_webhook",
        action: eventType === "subscriber.removed_from_group" ? "opt_out" : status === "active" ? "confirmed" : "opt_in", occurred_at: now,
      });
    }
  }
  if (globalEvent) {
    const { data: subs } = await supabaseAdmin.from("marketing_subscriptions").select("market_id, group_id").eq("subscriber_id", subscriber.id);
    const action = eventType === "subscriber.unsubscribed" ? "unsubscribed" : eventType === "subscriber.bounced" ? "bounced" : eventType === "subscriber.spam_reported" ? "spam_reported" : eventType === "subscriber.deleted" ? "deleted" : status === "active" ? "confirmed" : "opt_in";
    for (const sub of subs ?? []) await supabaseAdmin.from("marketing_consent_events").insert({ subscriber_id: subscriber.id, market_id: sub.market_id, group_id: sub.group_id, source: "mailerlite_webhook", action, occurred_at: now });
  }
}

export async function subscriptionAdminSummary() {
  const [settings, marketsResult, issuesResult] = await Promise.all([
    publicNetworkSettingsSafe(),
    supabaseAdmin.from("markets").select("id, slug, display_name, status, mailerlite_group_id").eq("kind", "regional").order("display_name"),
    supabaseAdmin.from("marketing_subscriptions").select("market_id, group_id, sync_status, sync_error, last_synced_at").order("last_synced_at", { ascending: false }).limit(200),
  ]);
  if (marketsResult.error) throw new Error("Email marketing settings are unavailable");
  const groups = await listMailerLiteGroups();
  const rows = marketsResult.data ?? [];
  const issues = issuesResult.data ?? [];
  return {
    settings,
    groups,
    markets: rows.map((m) => ({
      ...m,
      syncIssues: issues.filter((i) => i.market_id === m.id && i.sync_status === "failed").length,
      latestIssue: issues.find((i) => i.market_id === m.id && i.sync_error)?.sync_error ?? null,
      lastSyncedAt: issues.find((i) => i.market_id === m.id && i.last_synced_at)?.last_synced_at ?? null,
    })),
  };
}

async function publicNetworkSettingsSafe() {
  const { publicNetworkSettings } = await import("./network-settings.server");
  return publicNetworkSettings();
}
