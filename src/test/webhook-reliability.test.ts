import { describe, expect, it, vi } from "vitest";
import { receiveWebhook, type ReceiptSteps, type ReceivedEvent } from "@/lib/webhook-receipt";
import { subscriberRefs } from "@/lib/mailerlite-webhook-rules";

vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));
const { reconcileSubscriber } = await import("@/lib/mailerlite-reconcile.server");
const { mailerLiteTime } = await import("@/lib/mailerlite.server");

const event: ReceivedEvent = { eventKey: "a".repeat(64), eventType: "batch", payload: { events: [] } };

/** In-memory stand-in for the event table and the workflow service's idempotent start. */
function harness(options: { handoffFailures?: number; storeDelayMs?: number; handoffDelayMs?: number } = {}) {
  const stored = new Map<string, { processed: boolean }>();
  const runs = new Map<string, number>();
  let failures = options.handoffFailures ?? 0;
  const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => { clearTimeout(t); reject(new Error("aborted")); });
  });
  const steps: ReceiptSteps = {
    authenticate: async () => ({ ok: true, event }),
    store: async (e, signal) => {
      if (options.storeDelayMs) await wait(options.storeDelayMs, signal);
      const row = stored.get(e.eventKey) ?? { processed: false };
      stored.set(e.eventKey, row);
      return { processed: row.processed };
    },
    handoff: async (e, signal) => {
      if (options.handoffDelayMs) await wait(options.handoffDelayMs, signal);
      if (failures > 0) { failures--; throw new Error("workflow service unavailable"); }
      runs.set(e.eventKey, runs.get(e.eventKey) ?? 1); // same key never starts a second run
    },
  };
  return { steps, stored, runs };
}

describe("durable webhook receipt", () => {
  it("stores the event, hands it off and acknowledges with 200", async () => {
    const h = harness();
    expect(await receiveWebhook(h.steps)).toEqual({ status: 200, body: { ok: true } });
    expect(h.stored.has(event.eventKey)).toBe(true);
    expect(h.runs.get(event.eventKey)).toBe(1);
  });

  it("rejects an unauthenticated delivery without storing or starting anything", async () => {
    const h = harness();
    const store = vi.spyOn(h.steps, "store");
    h.steps.authenticate = async () => ({ ok: false, status: 401 });
    expect((await receiveWebhook(h.steps)).status).toBe(401);
    expect(store).not.toHaveBeenCalled();
    expect(h.runs.size).toBe(0);
  });

  it("answers 503 when the handoff fails, keeps the stored event, and the provider's retry starts processing once", async () => {
    const h = harness({ handoffFailures: 1 });
    expect((await receiveWebhook(h.steps)).status).toBe(503);
    expect(h.stored.get(event.eventKey)).toEqual({ processed: false });
    expect(h.runs.size).toBe(0);
    expect((await receiveWebhook(h.steps)).status).toBe(200);
    expect(h.runs.get(event.eventKey)).toBe(1);
  });

  it("duplicate and concurrent deliveries of one event start a single run", async () => {
    const h = harness();
    const results = await Promise.all([receiveWebhook(h.steps), receiveWebhook(h.steps), receiveWebhook(h.steps)]);
    expect(results.every((r) => r.status === 200)).toBe(true);
    expect(h.stored.size).toBe(1);
    expect([...h.runs.values()]).toEqual([1]);
  });

  it("acknowledges an already processed event without starting another run", async () => {
    const h = harness();
    h.stored.set(event.eventKey, { processed: true });
    const handoff = vi.spyOn(h.steps, "handoff");
    expect(await receiveWebhook(h.steps)).toEqual({ status: 200, body: { ok: true, duplicate: true } });
    expect(handoff).not.toHaveBeenCalled();
  });

  it("applies one time budget to the whole request and answers 503 instead of holding the connection", async () => {
    for (const slow of [{ storeDelayMs: 500 }, { handoffDelayMs: 500 }]) {
      const h = harness(slow);
      const started = Date.now();
      const result = await receiveWebhook(h.steps, 60);
      expect(result).toEqual({ status: 503, body: { ok: false, reason: "timeout" } });
      expect(Date.now() - started).toBeLessThan(300);
      expect(h.runs.size).toBe(0);
    }
  });

  it("counts slow authentication against the same budget", async () => {
    const h = harness();
    h.steps.authenticate = () => new Promise(() => undefined);
    expect((await receiveWebhook(h.steps, 40)).status).toBe(503);
  });
});

describe("MailerLite event interpretation", () => {
  const batch = { events: [
    { type: "subscriber.active", subscriber: { id: "207590670003602654", email: "Person@Example.com", status: "active" } },
    { type: "subscriber.added_to_group", subscriber: { id: "207590670003602654", email: "person@example.com", status: "active" }, group: { id: "g1" } },
    { type: "subscriber.added_to_group", subscriber: { id: "207590670003602654", email: "person@example.com", status: "active" }, group: { id: "g1" } },
    { type: "subscriber.removed_from_group", subscriber: { id: 42, email: "other@example.com", status: "active" }, group: { id: "g2" } },
  ] };

  it("collapses a batch to one entry per subscriber with its explicit group actions", () => {
    expect(subscriberRefs(batch)).toEqual([
      { key: "207590670003602654", providerId: "207590670003602654", email: "person@example.com", create: true, added: ["g1"], removed: [] },
      { key: "42", providerId: "42", email: "other@example.com", create: false, added: [], removed: ["g2"] },
    ]);
  });

  it("reads a single unbatched event and refuses a stored payload that is not an event", () => {
    expect(subscriberRefs({ type: "subscriber.unsubscribed", id: "9", email: "x@example.com", status: "unsubscribed" }))
      .toEqual([{ key: "9", providerId: "9", email: "x@example.com", create: false, added: [], removed: [] }]);
    expect(() => subscriberRefs({ events: "nope" })).toThrow();
  });

  it("reads MailerLite's zone-less timestamps as UTC", () => {
    expect(mailerLiteTime("2026-12-22 21:31:46")).toBe("2026-12-22T21:31:46.000Z");
    expect(mailerLiteTime(null)).toBeNull();
    expect(mailerLiteTime("soon")).toBeNull();
  });
});

describe("reconciliation against MailerLite's current state", () => {
  const ref = { key: "1", providerId: "1", email: "person@example.com", create: true, added: ["g1", "g9"], removed: ["g2", "g3"] };
  const current = { id: "1", email: "person@example.com", status: "active" as const, groupIds: ["g1", "g2"], updatedAt: "2026-12-22T21:31:46.000Z", confirmedAt: "2026-12-22T21:31:46.000Z", unsubscribedAt: null };

  it("applies the provider's state, not the event's, and only group actions the provider still confirms", async () => {
    const apply = vi.fn(async () => "applied");
    await reconcileSubscriber(ref, { fetchSubscriber: async () => current, apply, now: () => "2026-12-23T00:00:00.000Z" });
    expect(apply).toHaveBeenCalledWith({
      email: "person@example.com", providerId: "1", status: "active", groupIds: ["g1", "g2"], added: ["g1"], removed: ["g3"], create: true,
      providerUpdatedAt: "2026-12-22T21:31:46.000Z", observedAt: "2026-12-23T00:00:00.000Z", confirmedAt: "2026-12-22T21:31:46.000Z", unsubscribedAt: null,
    });
  });

  it("takes the observation time before reading the provider", async () => {
    const order: string[] = [];
    await reconcileSubscriber(ref, {
      now: () => { order.push("now"); return "2026-12-23T00:00:00.000Z"; },
      fetchSubscriber: async () => { order.push("fetch"); return current; },
      apply: async () => "applied",
    });
    expect(order).toEqual(["now", "fetch"]);
  });

  it("treats a subscriber MailerLite no longer has as deleted and never creates one", async () => {
    const apply = vi.fn(async () => "unknown");
    await reconcileSubscriber(ref, { fetchSubscriber: async () => null, apply, now: () => "2026-12-23T00:00:00.000Z" });
    expect(apply).toHaveBeenCalledWith(expect.objectContaining({ status: "deleted", groupIds: [], create: false, added: [], removed: [] }));
  });

  it("fails without applying anything when the provider read fails, and succeeds on the retry", async () => {
    const apply = vi.fn(async () => "applied");
    let attempts = 0;
    const deps = { apply, now: () => "2026-12-23T00:00:00.000Z", fetchSubscriber: async () => { if (++attempts === 1) throw new Error("MailerLite request failed (429)"); return current; } };
    await expect(reconcileSubscriber(ref, deps)).rejects.toThrow("429");
    expect(apply).not.toHaveBeenCalled();
    expect(await reconcileSubscriber(ref, deps)).toBe("applied");
    expect(apply).toHaveBeenCalledTimes(1);
  });
});
