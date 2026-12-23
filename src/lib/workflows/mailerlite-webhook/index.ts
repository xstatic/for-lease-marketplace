import { createWorkflow } from "@lovable.dev/workflows-sdk";
import { z } from "zod";
import { loadEventSubscribers, markEventProcessed, reconcileSubscriber, recordEventFailure } from "@/lib/mailerlite-reconcile.server";

/** Processes one stored MailerLite webhook event after the webhook request has been acknowledged. */
export const mailerliteWebhook = createWorkflow({
  id: "mailerlite-webhook",
  version: "v1",
  description: "Updates email subscription records after MailerLite reports a subscriber change.",
  input: z.object({ eventKey: z.string().regex(/^[a-f0-9]{64}$/) }),
}).handler(async (ctx) => {
  let failure: string | null = null;
  try {
    const subscribers = await ctx.step("load-event", () => loadEventSubscribers(ctx.input.eventKey), {
      retry: { maxAttempts: 5, backoff: "exponential", baseMs: 2000 },
      meta: {
        title: "Load the stored event",
        description: "Reads the saved MailerLite notification and lists the subscribers it mentions. Does nothing more when the notification was already fully processed.",
      },
    });
    for (const subscriber of subscribers) await ctx.step(`reconcile-${subscriber.key}`, () => reconcileSubscriber(subscriber), {
      retry: { maxAttempts: 5, backoff: "exponential", baseMs: 2000 },
      meta: {
        title: "Update one subscriber",
        description: `Reads the subscriber's current status and groups from MailerLite and updates the marketplace's subscription records to match.
- Records a consent history entry only when a subscription's status actually changes, so repeats never add duplicates.
- Never changes where a subscription originally came from.
- Never reactivates a group the person removed themselves, unless MailerLite reports they were added to it again.
- Ignores a state older than one already applied.`,
        group: { id: "subscribers", label: "Subscribers in the event" },
      },
    });
    await ctx.step("mark-processed", () => markEventProcessed(ctx.input.eventKey), {
      retry: { maxAttempts: 5, backoff: "exponential", baseMs: 2000 },
      meta: {
        title: "Mark the event processed",
        description: "Marks the saved notification as processed, only after every subscriber in it was updated successfully.",
      },
    });
  } catch (error) {
    failure = error instanceof Error ? error.message : "Webhook processing failed";
  }
  if (failure !== null) {
    const reason = failure;
    await ctx.step("record-failure", () => recordEventFailure(ctx.input.eventKey, reason), {
      retry: { maxAttempts: 3, backoff: "exponential", baseMs: 1000 },
      meta: {
        title: "Record the failure",
        description: "Saves why processing failed and leaves the notification unprocessed, so it can be run again safely from Workflows.",
        branches: [{ id: "processing-failed", description: "Processing failed after all automatic retries" }],
      },
    });
    throw new Error(reason);
  }
});
