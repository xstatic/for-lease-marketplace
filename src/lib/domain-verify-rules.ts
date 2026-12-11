/** Pure rules for marketplace domain verification (DNS, TLS and app routing probe). */
export const VERIFY_PATH = "/.well-known/flm-domain-verify";
/** A status change to Prelaunch/Live needs a primary-domain check no older than this. */
export const VERIFY_FRESH_MS = 5 * 60 * 1000;

const HOST_RE = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const BLOCKED_SUFFIXES = [".local", ".localhost", ".internal", ".lan", ".home", ".corp", ".intranet", ".arpa", ".test", ".invalid", ".example"];

/** Only plain public DNS names: no IP literals, ports, userinfo or internal suffixes. */
export function isVerifiableHostname(host: string): boolean {
  const h = host.toLowerCase();
  if (!HOST_RE.test(h)) return false;
  if (/^[\d.]+$/.test(h)) return false;
  return !BLOCKED_SUFFIXES.some((s) => h === s.slice(1) || h.endsWith(s));
}

function ipv4Private(ip: string): boolean {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a = 0, b = 0] = p;
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
}

/** True for loopback, private, link-local, CGNAT, multicast, reserved and unparseable addresses. */
export function isPrivateAddress(ip: string): boolean {
  const v = ip.trim().toLowerCase();
  if (v.includes(".") && !v.includes(":")) return ipv4Private(v);
  if (!v.includes(":")) return true;
  const mapped = v.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped?.[1]) return ipv4Private(mapped[1]);
  if (v === "::" || v === "::1") return true;
  const first = parseInt(v.split(":")[0] || "0", 16);
  return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00 || first === 0x2001 && v.startsWith("2001:db8");
}

/** The status change needs a successful primary check that is recent enough. */
export function isFreshVerification(verifiedAt: string | null, now: number, ms = VERIFY_FRESH_MS): boolean {
  if (!verifiedAt) return false;
  const t = Date.parse(verifiedAt);
  return Number.isFinite(t) && now - t >= 0 && now - t <= ms;
}

/** Hex HMAC-SHA256 proving the responding app knows the market id behind this host. */
export async function verificationProof(marketId: string, hostname: string, nonce: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(marketId), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`${hostname.toLowerCase()}|${nonce}`));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const validNonce = (n: string | null): n is string => typeof n === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(n);
