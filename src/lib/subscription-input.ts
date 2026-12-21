import { z } from "zod";

/**
 * Marketplace IDs are PostgreSQL uuids: any canonical 8-4-4-4-12 hexadecimal value.
 * Zod's `.uuid()` additionally requires RFC version/variant digits and rejects valid seeded IDs.
 */
export const marketIdSchema = z.string().regex(
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/,
  "Invalid marketplace ID",
);

export const accountPreferencesInput = z.object({ marketIds: z.array(marketIdSchema).max(100), statewide: z.boolean() });

export const flifSubscriptionInput = z.object({
  email: z.string().trim().email().max(254),
  marketIds: z.array(marketIdSchema).max(100),
  statewide: z.boolean(),
});

export const comingSoonSubscriptionInput = z.object({ email: z.string().trim().email().max(254) });

export const SUBSCRIPTION_INPUT_MESSAGE = "Please check your email address and selections, then try again.";
export const SUBSCRIPTION_UNAVAILABLE_MESSAGE = "We couldn't process your request right now. Please try again in a few minutes.";

/** Validates consumer input; the technical reason is logged, never sent to the browser. */
export function parseSubscriptionInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  console.error("Subscription input rejected", result.error.issues.map((i) => `${i.path.join(".")}: ${i.code}`).join("; "));
  throw new Error(SUBSCRIPTION_INPUT_MESSAGE);
}

export type ConsumerSubscriptionResult = { ok: boolean; status: string; message: string };

/** Consumer boundary: only ok/status/message leave the server; failures are logged and replaced by safe copy. */
export async function safeSubscription(label: string, run: () => Promise<ConsumerSubscriptionResult & { syncError?: string }>): Promise<ConsumerSubscriptionResult> {
  try {
    const result = await run();
    if (result.syncError) console.error(`${label} synchronization failed`, result.syncError);
    return { ok: result.ok, status: result.status, message: result.message };
  } catch (error) {
    console.error(`${label} failed`, error instanceof Error ? error.message : "unknown error");
    return { ok: false, status: "unconfirmed", message: SUBSCRIPTION_UNAVAILABLE_MESSAGE };
  }
}

/** Text shown by subscription forms when a request fails before a server result arrives. */
export function consumerErrorMessage(error: unknown): string {
  return error instanceof Error && error.message === SUBSCRIPTION_INPUT_MESSAGE ? SUBSCRIPTION_INPUT_MESSAGE : SUBSCRIPTION_UNAVAILABLE_MESSAGE;
}
