import { z } from "zod";

async function hmacSha256(rawBody: string, secret: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody)));
}

function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function mailerLiteSignature(rawBody: string, secret: string): Promise<string> {
  return hex(await hmacSha256(rawBody, secret));
}

/** Constant-time comparison for equally sized signatures; length mismatch is always rejected. */
export function constantTimeEqual(left: string, right: string): boolean {
  const a = new TextEncoder().encode(left.toLowerCase());
  const b = new TextEncoder().encode(right.toLowerCase());
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

export async function validMailerLiteSignature(rawBody: string, supplied: string | null, secret: string): Promise<boolean> {
  if (!supplied || !/^[a-f0-9]{64}$/i.test(supplied)) return false;
  return constantTimeEqual(await mailerLiteSignature(rawBody, secret), supplied);
}

export async function webhookEventKey(rawBody: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawBody))));
}

const subscriberShape = z.object({ id: z.union([z.string().min(1).max(100), z.number()]).optional(), email: z.string().email().max(254), status: z.string().max(30).optional() }).passthrough();
const eventShape = z.object({
  type: z.string().max(80).optional(),
  event: z.string().max(80).optional(),
  subscriber: subscriberShape.optional(),
  group: z.object({ id: z.union([z.string().min(1).max(100), z.number()]) }).passthrough().optional(),
  id: z.union([z.string().max(100), z.number()]).optional(),
  email: z.string().email().max(254).optional(),
}).passthrough();
export const mailerLiteWebhookPayload = eventShape.extend({ events: z.array(eventShape).min(1).max(100).optional() });

export type SubscriberRef = {
  /** Stable step identifier within one stored event. */
  key: string;
  providerId: string | null;
  email: string;
  /** The events allow creating a local subscriber that does not exist yet. */
  create: boolean;
  added: string[];
  removed: string[];
};

const CREATING = new Set(["subscriber.created", "subscriber.active", "subscriber.added_to_group"]);

/**
 * The distinct subscribers a stored webhook body refers to. Events only say who changed and which
 * explicit group actions happened; the resulting state always comes from the provider's current record.
 */
export function subscriberRefs(body: unknown): SubscriberRef[] {
  const parsed = mailerLiteWebhookPayload.safeParse(body);
  if (!parsed.success) throw new Error("Stored webhook payload is not a valid MailerLite event");
  const refs = new Map<string, SubscriberRef>();
  for (const item of parsed.data.events ?? [parsed.data]) {
    const subject = item.subscriber ?? item;
    if (typeof subject.email !== "string") continue;
    const email = subject.email.trim().toLowerCase();
    const type = String(item.type ?? item.event ?? "");
    const providerId = subject.id === undefined || subject.id === "" ? null : String(subject.id);
    let ref = refs.get(email);
    if (!ref) {
      ref = { key: providerId && /^[A-Za-z0-9_-]{1,64}$/.test(providerId) ? providerId : `n${refs.size}`, providerId, email, create: false, added: [], removed: [] };
      refs.set(email, ref);
    }
    if (!ref.providerId && providerId) ref.providerId = providerId;
    if (CREATING.has(type)) ref.create = true;
    const groupId = item.group ? String(item.group.id) : null;
    if (groupId && type === "subscriber.added_to_group" && !ref.added.includes(groupId)) ref.added.push(groupId);
    if (groupId && type === "subscriber.removed_from_group" && !ref.removed.includes(groupId)) ref.removed.push(groupId);
  }
  return [...refs.values()];
}
