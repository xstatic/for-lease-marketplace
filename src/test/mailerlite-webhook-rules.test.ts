import { describe, expect, it } from "vitest";
import { constantTimeEqual, mailerLiteSignature, validMailerLiteSignature, webhookEventKey } from "@/lib/mailerlite-webhook-rules";

describe("MailerLite webhook security", () => {
  it("validates the HMAC-SHA256 signature against the raw request body", async () => {
    const body = '{"type":"subscriber.active","email":"person@example.com"}';
    const signature = await mailerLiteSignature(body, "test-secret");
    expect(await validMailerLiteSignature(body, signature, "test-secret")).toBe(true);
    expect(await validMailerLiteSignature(`${body} `, signature, "test-secret")).toBe(false);
    expect(await validMailerLiteSignature(body, signature, "wrong-secret")).toBe(false);
  });
  it("rejects missing, malformed and differently sized signatures", async () => {
    expect(await validMailerLiteSignature("{}", null, "secret")).toBe(false);
    expect(await validMailerLiteSignature("{}", "abc", "secret")).toBe(false);
    expect(constantTimeEqual("aa", "a")).toBe(false);
  });
  it("deduplicates identical deliveries but not changed events", async () => {
    expect(await webhookEventKey('{"id":1}')).toBe(await webhookEventKey('{"id":1}'));
    expect(await webhookEventKey('{"id":1}')).not.toBe(await webhookEventKey('{"id":2}'));
  });
});
