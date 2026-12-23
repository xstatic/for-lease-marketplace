import { createFileRoute } from "@tanstack/react-router";

// Receipt only: verify the signature, store the event, hand it to the background workflow and acknowledge.
// All of it, including reading the body, runs inside one acknowledgment budget (src/lib/webhook-receipt.ts).
export const Route = createFileRoute("/api/public/mailerlite-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { receiveWebhook } = await import("@/lib/webhook-receipt");
        const result = await receiveWebhook({
          authenticate: async () => {
            const rawBody = await request.text();
            if (rawBody.length > 1_000_000) return { ok: false, status: 413 };
            const { networkSettings } = await import("@/lib/network-settings.server");
            const settings = await networkSettings();
            if (!settings.mailerlite_webhook_secret) throw new Error("Webhook signing secret is not registered");
            const rules = await import("@/lib/mailerlite-webhook-rules");
            if (!await rules.validMailerLiteSignature(rawBody, request.headers.get("Signature"), settings.mailerlite_webhook_secret))
              return { ok: false, status: 401 };
            let json: unknown;
            try { json = JSON.parse(rawBody); } catch { return { ok: false, status: 400 }; }
            const parsed = rules.mailerLiteWebhookPayload.safeParse(json);
            if (!parsed.success) return { ok: false, status: 400 };
            const eventType = parsed.data.events ? "batch" : String(parsed.data.type ?? parsed.data.event ?? "unknown");
            return { ok: true, event: { eventKey: await rules.webhookEventKey(rawBody), eventType, payload: json } };
          },
          store: async (event, signal) => {
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            const { data, error } = await supabaseAdmin.from("mailerlite_webhook_events")
              .upsert({ event_key: event.eventKey, event_type: event.eventType, payload: event.payload as never }, { onConflict: "event_key" })
              .select("processed_at").abortSignal(signal).single();
            if (error) throw new Error(`Webhook event could not be stored: ${error.message}`);
            return { processed: Boolean(data.processed_at) };
          },
          handoff: async (event, signal) => {
            const { startRun } = await import("@lovable.dev/workflows-sdk");
            const { mailerliteWebhook } = await import("@/lib/workflows/mailerlite-webhook");
            // The key is the body hash: a redelivery starts nothing new, and a failed start leaves the key unused.
            const run = await startRun(mailerliteWebhook, { eventKey: event.eventKey }, { idempotencyKey: event.eventKey, signal });
            if (run.status === "failed" || run.status === "cancelled")
              console.error("MailerLite webhook event is stored but its run needs a manual rerun", event.eventKey, run.runId, run.status);
          },
        });
        return Response.json(result.body, { status: result.status });
      },
    },
  },
});
