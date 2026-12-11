import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isPrivateAddress, isVerifiableHostname, verificationProof, VERIFY_PATH } from "./domain-verify-rules";

export type DomainCheck = { hostname: string; ok: boolean; error: string | null };

async function resolve(host: string, type: "A" | "AAAA"): Promise<string[]> {
  const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, {
    headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error("DNS lookup failed");
  const j = (await res.json()) as { Status?: number; Answer?: { type: number; data: string }[] };
  const want = type === "A" ? 1 : 28;
  return (j.Answer ?? []).filter((a) => a.type === want).map((a) => a.data);
}

/** DNS → public addresses only → HTTPS (certificate verified by the runtime) → no redirects → market proof. */
export async function probeDomain(hostname: string, marketId: string): Promise<DomainCheck> {
  const fail = (error: string): DomainCheck => ({ hostname, ok: false, error });
  if (!isVerifiableHostname(hostname)) return fail("Not a valid public hostname");
  let addrs: string[];
  try { addrs = [...await resolve(hostname, "A"), ...await resolve(hostname, "AAAA").catch(() => [])]; }
  catch { return fail("DNS lookup failed"); }
  if (!addrs.length) return fail("DNS does not resolve");
  if (addrs.some(isPrivateAddress)) return fail("DNS points to a private or internal address");
  const nonce = crypto.randomUUID().replace(/-/g, "");
  let res: Response;
  try {
    res = await fetch(`https://${hostname}${VERIFY_PATH}?n=${nonce}`, { redirect: "manual", headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  } catch { return fail("HTTPS connection or certificate check failed"); }
  if (res.status >= 300 && res.status < 400) return fail("Domain redirects elsewhere");
  if (res.status !== 200) return fail(`Domain answered with status ${res.status}`);
  const body = (await res.json().catch(() => null)) as { proof?: unknown } | null;
  const expected = await verificationProof(marketId, hostname, nonce);
  if (!body || body.proof !== expected) return fail("Domain is not serving this marketplace");
  return { hostname, ok: true, error: null };
}

/** Probes every domain of a market and records the outcome. */
export async function verifyMarketDomains(marketId: string, only?: string): Promise<DomainCheck[]> {
  let q = supabaseAdmin.from("market_domains").select("hostname").eq("market_id", marketId).neq("role", "reserved");
  if (only) q = q.eq("hostname", only);
  const { data } = await q;
  const checks = await Promise.all((data ?? []).map((d) => probeDomain(d.hostname, marketId)));
  const now = new Date().toISOString();
  await Promise.all(checks.map((c) => supabaseAdmin.from("market_domains").update({
    verification_status: c.ok ? "provisioned" : "unprovisioned", last_checked_at: now, verification_error: c.error,
    ...(c.ok ? { verified_at: now } : {}),
  }).eq("hostname", c.hostname).eq("market_id", marketId)));
  return checks;
}
