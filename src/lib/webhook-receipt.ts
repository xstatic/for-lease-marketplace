/**
 * Durable webhook receipt, shared by every provider integration (see the webhook standard in AGENTS.md).
 * Authenticate, store the event, hand it to background processing, and answer inside one time budget that
 * covers the whole request. Anything that prevents a confirmed handoff answers 503 so the provider retries.
 */
export type ReceivedEvent = { eventKey: string; eventType: string; payload: unknown };
export type ReceiptResult = { status: number; body: { ok: boolean; duplicate?: true; reason?: string } };

export type ReceiptSteps = {
  /** Read and verify the request. A rejection is final for this delivery (401/400/413). */
  authenticate(signal: AbortSignal): Promise<{ ok: true; event: ReceivedEvent } | { ok: false; status: number }>;
  /** Idempotently store the authenticated event; report whether it has already been fully processed. */
  store(event: ReceivedEvent, signal: AbortSignal): Promise<{ processed: boolean }>;
  /** Idempotently start background processing for the stored event. */
  handoff(event: ReceivedEvent, signal: AbortSignal): Promise<void>;
};

/** Comfortably inside MailerLite's observed ~3 s delivery timeout. */
export const WEBHOOK_ACK_BUDGET_MS = 2000;

export async function receiveWebhook(steps: ReceiptSteps, budgetMs = WEBHOOK_ACK_BUDGET_MS): Promise<ReceiptResult> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<ReceiptResult>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      console.error("Webhook receipt exceeded its acknowledgment budget", budgetMs);
      resolve({ status: 503, body: { ok: false, reason: "timeout" } });
    }, budgetMs);
  });
  const work = (async (): Promise<ReceiptResult> => {
    try {
      const auth = await steps.authenticate(controller.signal);
      if (!auth.ok) return { status: auth.status, body: { ok: false } };
      const stored = await steps.store(auth.event, controller.signal);
      if (stored.processed) return { status: 200, body: { ok: true, duplicate: true } };
      await steps.handoff(auth.event, controller.signal);
      return { status: 200, body: { ok: true } };
    } catch (error) {
      if (!controller.signal.aborted) console.error("Webhook receipt failed", error instanceof Error ? error.message : "unknown error");
      return { status: 503, body: { ok: false, reason: "unavailable" } };
    }
  })();
  try { return await Promise.race([work, expired]); } finally { clearTimeout(timer); }
}
