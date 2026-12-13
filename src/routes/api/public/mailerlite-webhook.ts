import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const subscriber = z.object({ id: z.string().min(1).max(100), email: z.string().email().max(254), status: z.string().max(30) }).passthrough();
const event = z.object({
  type: z.string().max(80).optional(),
  event: z.string().max(80).optional(),
  subscriber: subscriber.optional(),
  group: z.object({ id: z.string().min(1).max(100), name: z.string().optional() }).passthrough().optional(),
  id: z.string().max(100).optional(),
  email: z.string().email().max(254).optional(),
  status: z.string().max(30).optional(),
}).passthrough();
const payload = event.extend({ events: z.array(event).min(1).max(100).optional() });

export const Route = createFileRoute("/api/public/mailerlite-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawBody = await request.text();
        if (rawBody.length > 1_000_000) return Response.json({ ok: false }, { status: 413 });
        const { networkSettings } = await import("@/lib/network-settings.server");
        const settings = await networkSettings();
        if (!settings.mailerlite_webhook_secret) return Response.json({ ok: false }, { status: 503 });
        const { validMailerLiteSignature, webhookEventKey } = await import("@/lib/mailerlite-webhook-rules");
        if (!await validMailerLiteSignature(rawBody, request.headers.get("Signature"), settings.mailerlite_webhook_secret))
          return Response.json({ ok: false }, { status: 401 });
        let json: unknown;
        try { json = JSON.parse(rawBody); } catch { return Response.json({ ok: false }, { status: 400 }); }
        const parsed = payload.safeParse(json);
        if (!parsed.success) return Response.json({ ok: false }, { status: 400 });
        const events = parsed.data.events ?? [parsed.data];
        const eventType = parsed.data.events ? "batch" : String(parsed.data.type ?? parsed.data.event ?? "unknown");
        const eventKey = await webhookEventKey(rawBody);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: claimed } = await supabaseAdmin.from("mailerlite_webhook_events").upsert({ event_key: eventKey, event_type: eventType, error: null }, { onConflict: "event_key", ignoreDuplicates: true }).select("event_key");
        if (!claimed?.length) {
          const { data: previous } = await supabaseAdmin.from("mailerlite_webhook_events").select("processed_at").eq("event_key", eventKey).single();
          if (previous?.processed_at) return Response.json({ ok: true, duplicate: true });
        }
        try {
          const { processMailerLiteEvent } = await import("@/lib/subscription.server");
          for (const item of events) await processMailerLiteEvent(JSON.stringify(item));
          await supabaseAdmin.from("mailerlite_webhook_events").update({ processed_at: new Date().toISOString(), error: null }).eq("event_key", eventKey);
          return Response.json({ ok: true });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Webhook processing failed";
          console.error("MailerLite webhook processing failed", message);
          await supabaseAdmin.from("mailerlite_webhook_events").update({ error: message }).eq("event_key", eventKey);
          return Response.json({ ok: false }, { status: 500 });
        }
      },
    },
  },
});
