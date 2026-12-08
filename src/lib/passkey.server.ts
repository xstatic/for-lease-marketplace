import "reflect-metadata/lite";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from "@simplewebauthn/browser";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { hostnameFromUrl } from "./market.server";
import { formatSender } from "./market-rules";
import type { ActiveDomainSession } from "./domain-session.server";

const CHALLENGE_MS = 5 * 60 * 1000;
const RESEND_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_CODES_PER_HOUR = 5;

type PasskeyRow = {
  id: string; user_id: string; email: string; rp_id: string; credential_id: string;
  public_key: string; counter: number; transports: string[]; device_name: string;
  created_at: string; last_used_at: string | null;
};

function expiry() {
  return new Date(Date.now() + CHALLENGE_MS).toISOString();
}

function validHost(requestUrl: string): string {
  const hostname = hostnameFromUrl(requestUrl);
  if (!/^[a-z0-9.-]+$/.test(hostname) || hostname.includes("..")) throw new Error("This address cannot use passkeys");
  return hostname;
}

export async function passkeysForEmail(email: string, hostname: string): Promise<PasskeyRow[]> {
  const { data, error } = await supabaseAdmin.from("admin_passkeys").select("*")
    .eq("email", email.trim().toLowerCase()).eq("rp_id", hostname);
  if (error) throw new Error("Passkey lookup failed");
  return (data ?? []) as PasskeyRow[];
}

export async function beginAuthentication(requestUrl: string, email: string) {
  const rpID = validHost(requestUrl);
  const normalized = email.trim().toLowerCase();
  const passkeys = await passkeysForEmail(normalized, rpID);
  if (!passkeys.length) return { mfaRequired: false as const };
  const options = await generateAuthenticationOptions({
    rpID,
    allowCredentials: passkeys.map((p) => ({ id: p.credential_id, transports: p.transports })),
    userVerification: "required",
  });
  const { data, error } = await supabaseAdmin.from("admin_webauthn_challenges").insert({
    user_id: passkeys[0]!.user_id, email: normalized, rp_id: rpID, kind: "authentication",
    challenge: options.challenge, expires_at: expiry(),
  }).select("id").single();
  if (error) throw new Error("Passkey sign-in could not be started");
  return { mfaRequired: true as const, challengeId: data.id, options: JSON.stringify(options) };
}

export async function finishAuthentication(requestUrl: string, challengeId: string, response: AuthenticationResponseJSON) {
  const rpID = validHost(requestUrl);
  const { data: challenge } = await supabaseAdmin.from("admin_webauthn_challenges").select("*")
    .eq("id", challengeId).eq("rp_id", rpID).eq("kind", "authentication").maybeSingle();
  if (!challenge || challenge.used_at || Date.parse(challenge.expires_at) <= Date.now()) throw new Error("Passkey verification expired");
  const { data: claimed } = await supabaseAdmin.from("admin_webauthn_challenges")
    .update({ used_at: new Date().toISOString() }).eq("id", challenge.id).is("used_at", null).select("id");
  if (!claimed?.length) throw new Error("Passkey verification was already used");
  const { data: credential } = await supabaseAdmin.from("admin_passkeys").select("*")
    .eq("rp_id", rpID).eq("credential_id", response.id).eq("user_id", challenge.user_id).maybeSingle();
  if (!credential) throw new Error("Passkey is not registered on this domain");
  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: new URL(requestUrl).origin,
      expectedRPID: rpID,
      credential: {
        id: credential.credential_id,
        publicKey: Buffer.from(credential.public_key, "base64url"),
        counter: credential.counter,
        transports: credential.transports,
      },
      requireUserVerification: true,
    });
  } catch {
    throw new Error("Passkey verification failed");
  }
  if (!verification.verified) throw new Error("Passkey verification failed");
  await supabaseAdmin.from("admin_passkeys").update({
    counter: verification.authenticationInfo.newCounter, last_used_at: new Date().toISOString(),
  }).eq("id", credential.id);
  const { data: grant, error } = await supabaseAdmin.from("admin_login_grants").insert({
    user_id: challenge.user_id, rp_id: rpID, expires_at: expiry(),
  }).select("id").single();
  if (error) throw new Error("Passkey sign-in could not be completed");
  await recordSecurityEvent(challenge.user_id, rpID, "passkey_sign_in");
  return { mfaGrantId: grant.id };
}

/** Enforce a passkey only after that identity enrolled one on this exact domain. */
export async function consumeRequiredLoginGrant(requestUrl: string, email: string, userId: string, grantId?: string) {
  const rpID = validHost(requestUrl);
  const { data: enrolled } = await supabaseAdmin.from("admin_passkeys").select("id")
    .eq("user_id", userId).eq("rp_id", rpID).limit(1);
  if (!enrolled?.length) return;
  if (!grantId) throw new Error("Passkey verification is required on this domain");
  const { data } = await supabaseAdmin.from("admin_login_grants").update({ used_at: new Date().toISOString() })
    .eq("id", grantId).eq("user_id", userId).eq("rp_id", rpID).is("used_at", null)
    .gt("expires_at", new Date().toISOString()).select("id");
  if (!data?.length) throw new Error("Passkey verification is expired or was already used");
}

async function hashCode(id: string, code: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${id}:${code}`));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sendAdminEmail(session: ActiveDomainSession, to: string, subject: string, html: string, text: string) {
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

async function recordSecurityEvent(userId: string, rpId: string, eventType: string, detail: Record<string, string> = {}) {
  await supabaseAdmin.from("admin_security_events").insert({ user_id: userId, rp_id: rpId, event_type: eventType, detail });
}

export async function requestSecurityCode(
  session: ActiveDomainSession,
  action: "passkey_enroll" | "passkey_remove",
  resourceId?: string,
) {
  if (action === "passkey_remove") {
    const { data } = await supabaseAdmin.from("admin_passkeys").select("id")
      .eq("id", resourceId ?? "").eq("user_id", session.userId).eq("rp_id", session.hostname).maybeSingle();
    if (!data) throw new Error("That passkey is not registered on this domain");
  }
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
    await sendAdminEmail(session, email, "additional security required", `<div style="font-family:Arial,sans-serif;max-width:520px"><h1>Additional security required</h1><p>Use this single-use code to authorize the requested passkey change:</p><p style="font-size:32px;letter-spacing:6px"><strong>${code}</strong></p><p>This code expires in five minutes.</p></div>`, text);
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

async function consumeSecurityGrant(session: ActiveDomainSession, grantId: string, action: string, resourceId: string | null) {
  const { data } = await supabaseAdmin.from("admin_security_grants").update({ used_at: new Date().toISOString() })
    .eq("id", grantId).eq("user_id", session.userId).eq("rp_id", session.hostname)
    .eq("action", action).is("used_at", null).gt("expires_at", new Date().toISOString()).select("id, resource_id");
  if (!data?.length || (data[0]!.resource_id ?? null) !== resourceId)
    throw new Error("Security verification is expired, already used, or does not match this operation");
}

export async function beginRegistration(session: ActiveDomainSession, grantId: string) {
  const { data: grant } = await supabaseAdmin.from("admin_security_grants").select("id")
    .eq("id", grantId).eq("user_id", session.userId).eq("rp_id", session.hostname)
    .eq("action", "passkey_enroll").is("used_at", null).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (!grant) throw new Error("Security verification is required before adding a passkey");
  const email = await adminEmail(session.userId);
  const { data: existing } = await supabaseAdmin.from("admin_passkeys").select("credential_id, transports")
    .eq("user_id", session.userId).eq("rp_id", session.hostname);
  const options = await generateRegistrationOptions({
    rpName: session.market.displayName, rpID: session.hostname, userName: email,
    userID: new TextEncoder().encode(session.userId), userDisplayName: session.market.displayName,
    attestationType: "none", excludeCredentials: (existing ?? []).map((p) => ({ id: p.credential_id, transports: p.transports })),
    authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
  });
  const { data, error } = await supabaseAdmin.from("admin_webauthn_challenges").insert({
    user_id: session.userId, email, rp_id: session.hostname, kind: "registration",
    challenge: options.challenge, security_grant_id: grantId, expires_at: expiry(),
  }).select("id").single();
  if (error) throw new Error("Passkey registration could not be started");
  return { challengeId: data.id, options: JSON.stringify(options) };
}

export async function finishRegistration(
  session: ActiveDomainSession,
  requestUrl: string,
  challengeId: string,
  deviceName: string,
  response: RegistrationResponseJSON,
) {
  const { data: challenge } = await supabaseAdmin.from("admin_webauthn_challenges").select("*")
    .eq("id", challengeId).eq("user_id", session.userId).eq("rp_id", session.hostname).eq("kind", "registration").maybeSingle();
  if (!challenge?.security_grant_id || challenge.used_at || Date.parse(challenge.expires_at) <= Date.now())
    throw new Error("Passkey registration expired");
  const { data: claimed } = await supabaseAdmin.from("admin_webauthn_challenges")
    .update({ used_at: new Date().toISOString() }).eq("id", challenge.id).is("used_at", null).select("id");
  if (!claimed?.length) throw new Error("Passkey registration was already used");
  await consumeSecurityGrant(session, challenge.security_grant_id, "passkey_enroll", null);
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response, expectedChallenge: challenge.challenge, expectedOrigin: new URL(requestUrl).origin,
      expectedRPID: session.hostname, requireUserVerification: true,
    });
  } catch {
    throw new Error("Passkey registration failed");
  }
  if (!verification.verified) throw new Error("Passkey registration failed");
  const credential = verification.registrationInfo.credential;
  const { error } = await supabaseAdmin.from("admin_passkeys").insert({
    user_id: session.userId, email: challenge.email, rp_id: session.hostname,
    credential_id: credential.id, public_key: Buffer.from(credential.publicKey).toString("base64url"),
    counter: credential.counter, transports: response.response.transports ?? [], device_name: deviceName,
  });
  if (error) throw new Error("This passkey is already registered or could not be saved");
  await recordSecurityEvent(session.userId, session.hostname, "passkey_added", { deviceName });
  const email = await adminEmail(session.userId);
  let notificationSent = true;
  try {
    await sendAdminEmail(session, email, "passkey added", "<p>A passkey was added to your Master Admin account on this domain.</p>", "A passkey was added to your Master Admin account on this domain.");
  } catch (error) {
    notificationSent = false;
    console.error("Passkey-added security notification failed", error);
  }
  return { ok: true, notificationSent };
}

export async function listPasskeys(session: ActiveDomainSession) {
  const { data, error } = await supabaseAdmin.from("admin_passkeys")
    .select("id, device_name, created_at, last_used_at").eq("user_id", session.userId).eq("rp_id", session.hostname).order("created_at");
  if (error) throw new Error("Passkeys could not be loaded");
  return data ?? [];
}

export async function removePasskey(session: ActiveDomainSession, grantId: string, passkeyId: string) {
  const { data: credential } = await supabaseAdmin.from("admin_passkeys").select("id, device_name")
    .eq("id", passkeyId).eq("user_id", session.userId).eq("rp_id", session.hostname).maybeSingle();
  if (!credential) throw new Error("That passkey is not registered on this domain");
  await consumeSecurityGrant(session, grantId, "passkey_remove", passkeyId);
  const { error } = await supabaseAdmin.from("admin_passkeys").delete()
    .eq("id", passkeyId).eq("user_id", session.userId).eq("rp_id", session.hostname);
  if (error) throw new Error("Passkey could not be removed");
  await recordSecurityEvent(session.userId, session.hostname, "passkey_removed", { deviceName: credential.device_name });
  const email = await adminEmail(session.userId);
  let notificationSent = true;
  try {
    await sendAdminEmail(session, email, "passkey removed", "<p>A passkey was removed from your Master Admin account on this domain.</p>", "A passkey was removed from your Master Admin account on this domain.");
  } catch (error) {
    notificationSent = false;
    console.error("Passkey-removed security notification failed", error);
  }
  return { ok: true, notificationSent };
}
