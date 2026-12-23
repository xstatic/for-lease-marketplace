import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getMailerLiteSubscriber, type MailerLiteSubscriberState } from "./mailerlite.server";
import { subscriberRefs, type SubscriberRef } from "./mailerlite-webhook-rules";

export type AppliedState = {
  email: string; providerId: string | null; status: string; groupIds: string[]; added: string[]; removed: string[];
  create: boolean; providerUpdatedAt: string | null; observedAt: string; confirmedAt: string | null; unsubscribedAt: string | null;
};
export type ReconcileDeps = {
  fetchSubscriber(idOrEmail: string): Promise<MailerLiteSubscriberState | null>;
  apply(state: AppliedState): Promise<string>;
  now(): string;
};

const LOCAL_STATUSES = new Set(["active", "unconfirmed", "unsubscribed", "bounced", "junk"]);

async function applyState(state: AppliedState): Promise<string> {
  const { data, error } = await supabaseAdmin.rpc("apply_mailerlite_subscriber_state", {
    _email: state.email, _provider_id: state.providerId as string, _status: state.status, _group_ids: state.groupIds,
    _added: state.added, _removed: state.removed, _create: state.create,
    _provider_updated_at: state.providerUpdatedAt as string, _observed_at: state.observedAt,
    _confirmed_at: state.confirmedAt as string, _unsubscribed_at: state.unsubscribedAt as string,
  });
  if (error) throw new Error(`Subscriber state could not be applied: ${error.message}`);
  return String(data);
}

const liveDeps: ReconcileDeps = { fetchSubscriber: getMailerLiteSubscriber, apply: applyState, now: () => new Date().toISOString() };

/** Read the stored event. An already processed event yields no work. */
export async function loadEventSubscribers(eventKey: string): Promise<SubscriberRef[]> {
  const { data, error } = await supabaseAdmin.from("mailerlite_webhook_events").select("payload, processed_at").eq("event_key", eventKey).maybeSingle();
  if (error) throw new Error(`Stored webhook event could not be read: ${error.message}`);
  if (!data) throw new Error("Stored webhook event was not found");
  if (data.processed_at) return [];
  if (data.payload === null) throw new Error("Stored webhook event has no payload to process");
  return subscriberRefs(data.payload);
}

/**
 * Bring one subscriber's local records in line with MailerLite's current state. The observation time is
 * taken before the read, and the database applies the state atomically and refuses older states, so
 * retries, duplicates and out-of-order deliveries converge on the same result.
 */
export async function reconcileSubscriber(ref: SubscriberRef, deps: ReconcileDeps = liveDeps): Promise<string> {
  const observedAt = deps.now();
  const current = await deps.fetchSubscriber(ref.providerId ?? ref.email);
  if (current && !LOCAL_STATUSES.has(current.status)) throw new Error(`Unexpected MailerLite subscriber status: ${current.status}`);
  return deps.apply(current ? {
    email: current.email, providerId: current.id, status: current.status, groupIds: current.groupIds,
    added: ref.added.filter((g) => current.groupIds.includes(g)), removed: ref.removed.filter((g) => !current.groupIds.includes(g)),
    create: ref.create, providerUpdatedAt: current.updatedAt, observedAt, confirmedAt: current.confirmedAt, unsubscribedAt: current.unsubscribedAt,
  } : {
    email: ref.email, providerId: ref.providerId, status: "deleted", groupIds: [], added: [], removed: [],
    create: false, providerUpdatedAt: null, observedAt, confirmedAt: null, unsubscribedAt: null,
  });
}

export async function markEventProcessed(eventKey: string): Promise<void> {
  const { error } = await supabaseAdmin.from("mailerlite_webhook_events").update({ processed_at: new Date().toISOString(), error: null }).eq("event_key", eventKey).is("processed_at", null);
  if (error) throw new Error(`Webhook event could not be marked processed: ${error.message}`);
}

/** Keeps the event unprocessed with its failure reason, so it can be replayed. */
export async function recordEventFailure(eventKey: string, message: string): Promise<void> {
  const { error } = await supabaseAdmin.from("mailerlite_webhook_events").update({ error: message.slice(0, 500) }).eq("event_key", eventKey).is("processed_at", null);
  if (error) throw new Error(`Webhook failure could not be recorded: ${error.message}`);
}
