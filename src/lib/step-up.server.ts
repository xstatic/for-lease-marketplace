import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { formatSender } from "./market-rules";
import type { ActiveDomainSession } from "./domain-session.server";

/** Action-scoped single-use email verification for sensitive admin operations (not login MFA). */
import type { StepUpAction } from "./step-up-rules";

const CHALLENGE_MS = 5 * 60 * 1000;
const RESEND_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_CODES_PER_HOUR = 5;

function expiry() {
  return new Date(Date.now() + CHALLENGE_MS).toISOString();
}

async function hashCode(id: string, code: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${id}:${code}`));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sendAdminEmail(session: ActiveDomainSession, to: string, subject: string, html: string, text: string) {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const resendKey = process.env["RESEND_API_KEY"];
  if (!lovableKey || !resendKey) throw new Error("Email sending is not configured yet");
  const { data: market } = await supabaseAdmin.from("markets")
    .select("display_name, email_from_name, email_from_address").eq("id", session.market.id).single();
  if (!market) throw new Error("Sender is not configured");
  const from = formatSender(market.email_from_name, market.email_from_address);
  const res = await fetch("https://connector-gateway.lovable.dev/resend/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": resendKey },
    body: JSON.stringify({ from, to: [to], subject: `${market.display_name}: ${subject}`, html, text }),
  });
  if (!res.ok) {
    const body = await res.text();
    console.error(`Resend send failed [${res.status}]: ${body}`);
    throw new Error(`Email could not be sent [${res.status}]`);
  }
}

async function adminEmail(userId: string): Promise<string> {
  const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (!data.user?.email) throw new Error("The admin account has no verified email");
  return data.user.email.toLowerCase();
}

export async function recordSecurityEvent(userId: string, rpId: string, eventType: string, detail: Record<string, string> = {}) {
  await supabaseAdmin.from("admin_security_events").insert({ user_id: userId, rp_id: rpId, event_type: eventType, detail });
}

export async function requestSecurityCode(
  session: ActiveDomainSession,
  action: StepUpAction,
  resourceId?: string,
) {
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { data: recent } = await supabaseAdmin.from("admin_security_challenges").select("created_at, last_sent_at")
    .eq("user_id", session.userId).eq("rp_id", session.hostname).gte("created_at", hourAgo).order("created_at", { ascending: false });
  if ((recent ?? []).length >= MAX_CODES_PER_HOUR) throw new Error("Too many security codes requested; try again later");
  if (recent?.[0] && Date.now() - Date.parse(recent[0].last_sent_at) < RESEND_MS) throw new Error("Please wait one minute before requesting another code");
  const email = await adminEmail(session.userId);
  const id = crypto.randomUUID();
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, "0");
  const { error } = await supabaseAdmin.from("admin_security_challenges").insert({
    id, user_id: session.userId, rp_id: session.hostname, action, resource_id: resourceId ?? null,
    code_hash: await hashCode(id, code), expires_at: expiry(),
  });
  if (error) throw new Error("Security verification could not be started");
  const text = `Additional security required\n\nYour single-use code is ${code}. It expires in five minutes.`;
  try {
    await sendAdminEmail(session, email, "additional security required", `<div style="font-family:Arial,sans-serif;max-width:520px"><h1>Additional security required</h1><p>Use this single-use code to authorize the requested sensitive operation:</p><p style="font-size:32px;letter-spacing:6px"><strong>${code}</strong></p><p>This code expires in five minutes.</p></div>`, text);
  } catch (error) {
    await supabaseAdmin.from("admin_security_challenges").delete().eq("id", id);
    throw error;
  }
  await recordSecurityEvent(session.userId, session.hostname, "security_code_sent", { action });
  return { challengeId: id, message: "A six-digit security code was sent to your verified account email." };
}

export async function verifySecurityCode(session: ActiveDomainSession, challengeId: string, code: string) {
  const { data: challenge } = await supabaseAdmin.from("admin_security_challenges").select("*")
    .eq("id", challengeId).eq("user_id", session.userId).eq("rp_id", session.hostname).maybeSingle();
  if (!challenge || challenge.used_at || Date.parse(challenge.expires_at) <= Date.now() || challenge.attempts >= MAX_ATTEMPTS)
    throw new Error("This security code is expired or unavailable");
  const { data: attempt } = await supabaseAdmin.from("admin_security_challenges")
    .update({ attempts: challenge.attempts + 1 }).eq("id", challenge.id)
    .eq("attempts", challenge.attempts).lt("attempts", MAX_ATTEMPTS).select("attempts");
  if (!attempt?.length) throw new Error("This security code is expired or unavailable");
  if (await hashCode(challenge.id, code) !== challenge.code_hash) throw new Error("The security code is incorrect");
  const { data: claimed } = await supabaseAdmin.from("admin_security_challenges")
    .update({ used_at: new Date().toISOString() }).eq("id", challenge.id).is("used_at", null).select("id");
  if (!claimed?.length) throw new Error("This security code was already used");
  const { data: grant, error } = await supabaseAdmin.from("admin_security_grants").insert({
    user_id: session.userId, rp_id: session.hostname, action: challenge.action,
    resource_id: challenge.resource_id, expires_at: expiry(),
  }).select("id").single();
  if (error) throw new Error("Security verification could not be completed");
  await recordSecurityEvent(session.userId, session.hostname, "security_code_verified", { action: challenge.action });
  return { grantId: grant.id, action: challenge.action };
}

export async function consumeSecurityGrant(session: ActiveDomainSession, grantId: string, action: StepUpAction, resourceId: string | null) {
  const { data } = await supabaseAdmin.from("admin_security_grants").update({ used_at: new Date().toISOString() })
    .eq("id", grantId).eq("user_id", session.userId).eq("rp_id", session.hostname)
    .eq("action", action).is("used_at", null).gt("expires_at", new Date().toISOString()).select("id, resource_id");
  if (!data?.length || (data[0]!.resource_id ?? null) !== resourceId)
    throw new Error("Security verification is expired, already used, or does not match this operation");
}

