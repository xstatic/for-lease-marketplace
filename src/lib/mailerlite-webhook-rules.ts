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
