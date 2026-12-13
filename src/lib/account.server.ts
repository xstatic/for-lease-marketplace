import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { hostnameFromUrl, resolveMarketByHostname, type ResolvedMarket } from "./market.server";
import { formatSender, type AccountType } from "./market-rules";
import { isMasterAdmin, sessionIdFromAccessToken } from "./domain-session.server";

export const MANAGEMENT_ADMIN_EMAIL = "admin@forleasemanager.com";

export type AccountChoice = { accountType: AccountType; isLicensedAgent: boolean };

/** Fresh anon client per call (no shared session state between requests). */
export function anonClient() {
  return createClient<Database>(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
  });
}

export const sessionIdOf = sessionIdFromAccessToken;

/** Market for the request's own hostname; throws when the host is unmapped. */
export async function requireHostMarket(requestUrl: string): Promise<ResolvedMarket & { host: string }> {
  const host = hostnameFromUrl(requestUrl);
  const market = await resolveMarketByHostname(host);
  if (!market || market.kind !== "regional") throw new Error("No regional market is configured for this address.");
  return { ...market, host };
}

export async function hasActiveMembership(userId: string, marketId: string) {
  const { data } = await supabaseAdmin
    .from("market_memberships")
    .select("user_id")
    .eq("user_id", userId)
    .eq("market_id", marketId)
    .is("revoked_at", null)
    .maybeSingle();
  // Master Admins have administrative access to every market (matches has_active_membership in the database).
  return !!data || (await isMasterAdmin(userId));
}

/** Informational browser id from this request's cookie (switcher badges only; never authorization). */
async function requestClientId(): Promise<string | null> {
  try {
    const { getRequest } = await import("@tanstack/react-start/server");
    const { readCookie } = await import("./session-rules");
    const { CLIENT_ID_COOKIE, validClientId } = await import("./session-recovery-rules");
    return validClientId(readCookie(getRequest().headers.get("cookie"), CLIENT_ID_COOKIE));
  } catch {
    return null;
  }
}

/** Bind a new session to exactly one market (insert-once). */
async function bindSession(accessToken: string, userId: string, marketId: string) {
  const { error } = await supabaseAdmin
    .from("session_markets")
    .insert({ session_id: sessionIdOf(accessToken), user_id: userId, market_id: marketId, client_instance_id: await requestClientId() });
  if (error) throw new Error(`Session binding failed: ${error.message}`);
}

export type BoundSession = { accessToken: string; refreshToken: string; member: boolean; market: string };

export async function finishSession(
  session: { access_token: string; refresh_token: string; user: { id: string } },
  marketId: string,
  slug: string,
): Promise<BoundSession> {
  await bindSession(session.access_token, session.user.id, marketId);
  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    member: await hasActiveMembership(session.user.id, marketId),
    market: slug,
  };
}

export async function signInOnMarket(requestUrl: string, email: string, password: string) {
  const market = await requireHostMarket(requestUrl);
  const { data, error } = await anonClient().auth.signInWithPassword({ email, password });
  if (error || !data.session) return { error: "Email or password is incorrect, or the email isn't confirmed." } as const;
  return { session: await finishSession(data.session, market.id, market.slug) } as const;
}

/** Regional market, or the live management domain (recovery only), for the request's own hostname. */
async function requireAuthHost(requestUrl: string): Promise<ResolvedMarket & { host: string }> {
  const host = hostnameFromUrl(requestUrl);
  const market = await resolveMarketByHostname(host);
  if (!market || (market.kind !== "regional" && !(market.kind === "management" && market.status === "live")))
    throw new Error("No market is configured for this address.");
  return { ...market, host };
}

async function marketSender(marketId: string) {
  const { data } = await supabaseAdmin.from("markets").select("email_from_name, email_from_address, display_name, brand_color").eq("id", marketId).single();
  if (!data) throw new Error("Market not found");
  return { ...data, from: formatSender(data.email_from_name, data.email_from_address) };
}

const GATEWAY_URL = "https://connector-gateway.lovable.dev/resend";

async function sendMarketEmail(marketId: string, to: string, subject: string, intro: string, link: string, cta: string) {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const resendKey = process.env["RESEND_API_KEY"];
  if (!lovableKey || !resendKey) throw new Error("Email sending is not configured yet");
  const m = await marketSender(marketId);
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px">
<h2 style="color:${m.brand_color}">${m.display_name}</h2><p>${intro}</p>
<p><a href="${link}" style="background:${m.brand_color};color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">${cta}</a></p>
<p style="color:#666;font-size:12px">This link works once, only on ${new URL(link).host}, and expires in 1 hour.</p></div>`;
  const res = await fetch(`${GATEWAY_URL}/emails`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": resendKey },
    body: JSON.stringify({ from: m.from, to: [to], subject: `${m.display_name}: ${subject}`, html, text: `${intro}\n\n${link}` }),
  });
  if (!res.ok) {
    const body = await res.text();
    console.error(`Resend send failed [${res.status}]: ${body}`);
    throw new Error(`Email could not be sent [${res.status}]`);
  }
}

async function createAction(kind: "signup" | "recovery" | "join", marketId: string, email: string, userId: string | null, tokenHash: string | null, choice?: AccountChoice) {
  const { data, error } = await supabaseAdmin
    .from("email_actions")
    .insert({ kind, market_id: marketId, email, user_id: userId, token_hash: tokenHash, account_type: choice?.accountType ?? null, is_licensed_agent: choice?.isLicensedAgent ?? false })
    .select("id")
    .single();
  if (error) throw new Error(`Could not create link: ${error.message}`);
  return data.id;
}

const actionLink = (host: string, id: string) => `https://${host}/auth/confirm?a=${id}`;

export async function requestSignup(requestUrl: string, email: string, password: string, choice: AccountChoice, marketing: { regional: boolean; statewide: boolean } = { regional: false, statewide: false }) {
  const market = await requireHostMarket(requestUrl);
  const { data, error } = await supabaseAdmin.auth.admin.generateLink({ type: "signup", email, password });
  if (error || !data.properties?.hashed_token) {
    console.error("generateLink signup failed", error?.message);
    return { ok: false, message: "That email can't be registered." };
  }
  const id = await createAction("signup", market.id, email, data.user?.id ?? null, data.properties.hashed_token, choice);
  await sendMarketEmail(market.id, email, "confirm your account", "Confirm your email to finish creating your account.", actionLink(market.host, id), "Confirm email");
  let marketingMessage = "";
  if (marketing.regional || marketing.statewide) {
    try {
      const { data: config } = await supabaseAdmin.from("markets").select("mailerlite_group_id").eq("id", market.id).single();
      const { networkSettings } = await import("./network-settings.server");
      const settings = await networkSettings();
      const selections = [
        ...(marketing.regional && config?.mailerlite_group_id ? [{ marketId: market.id, groupId: config.mailerlite_group_id }] : []),
        ...(marketing.statewide && settings.statewide_mailerlite_group_id ? [{ marketId: null, groupId: settings.statewide_mailerlite_group_id }] : []),
      ];
      if (!selections.length) {
        marketingMessage = " Marketing updates are not configured yet; account registration is unaffected.";
      } else {
        const { recordAndSyncSubscription } = await import("./subscription.server");
        const result = await recordAndSyncSubscription({ email, source: "registration", selections });
        marketingMessage = result.ok ? " Also check your email for MailerLite’s separate marketing confirmation." : " Your marketing consent was recorded, but MailerLite synchronization needs a retry from Account Email Preferences.";
      }
    } catch (error) {
      console.error("Registration marketing sync failed", error instanceof Error ? error.message : "unknown");
      marketingMessage = " Account creation is unaffected; marketing synchronization can be retried from Account Email Preferences.";
    }
  }
  return { ok: true, message: `Check your email to confirm your account.${marketingMessage}` };
}

export async function requestRecovery(requestUrl: string, email: string) {
  const market = await requireAuthHost(requestUrl);
  const generic = { ok: true, message: "If that account exists, a reset email is on its way." };
  // Management domain: only the designated Master Admin identity can recover; same answer otherwise.
  if (market.kind === "management" && email.trim().toLowerCase() !== MANAGEMENT_ADMIN_EMAIL) return generic;
  const { data, error } = await supabaseAdmin.auth.admin.generateLink({ type: "recovery", email });
  // Same answer whether or not the account exists.
  if (!error && data.properties?.hashed_token && data.user) {
    const id = await createAction("recovery", market.id, email, data.user.id, data.properties.hashed_token);
    await sendMarketEmail(market.id, email, "reset your password", "Use this link to choose a new password.", actionLink(market.host, id), "Reset password");
  }
  return generic;
}

export async function requestJoin(requestUrl: string, userId: string, sessionId: string, choice: AccountChoice) {
  const market = await requireHostMarket(requestUrl);
  const { data: bound } = await supabaseAdmin.from("session_markets").select("market_id").eq("session_id", sessionId).maybeSingle();
  if (bound?.market_id !== market.id) return { ok: false, message: "This session isn't signed in on this market." };
  const { data: u } = await supabaseAdmin.auth.admin.getUserById(userId);
  const email = u.user?.email;
  if (!email) return { ok: false, message: "No email on this account." };
  const id = await createAction("join", market.id, email, userId, null, choice);
  await sendMarketEmail(market.id, email, "confirm joining", `Confirm that you want to join ${market.displayName}.`, actionLink(market.host, id), "Join market");
  return { ok: true, message: "Check your email to confirm joining this market." };
}

/** Consume an emailed link on the host it was issued for. */
export async function consumeAction(requestUrl: string, actionId: string, newPassword?: string) {
  const market = await requireAuthHost(requestUrl);
  const management = market.kind === "management";
  const { data: a } = await supabaseAdmin.from("email_actions").select("*").eq("id", actionId).maybeSingle();
  if (!a || a.market_id !== market.id || (management && a.kind !== "recovery")) return { ok: false, message: "This link isn't valid on this address." } as const;
  if (a.used_at || new Date(a.expires_at) < new Date()) return { ok: false, message: "This link has expired or was already used." } as const;
  if (a.kind === "recovery" && !newPassword) return { ok: true, needsPassword: true } as const;

  // Single use: claim the row before acting.
  const { data: claimed } = await supabaseAdmin
    .from("email_actions").update({ used_at: new Date().toISOString() })
    .eq("id", a.id).is("used_at", null).select("id");
  if (!claimed?.length) return { ok: false, message: "This link has expired or was already used." } as const;

  if (a.kind === "join") {
    const { error } = await supabaseAdmin.from("market_memberships")
      .upsert({ user_id: a.user_id!, market_id: market.id, joined_at: new Date().toISOString(), revoked_at: null, account_type: a.account_type ?? "renter", is_licensed_agent: a.is_licensed_agent });
    if (error) throw new Error(error.message);
    return { ok: true, message: "You've joined this market. Sign in again to see your records." } as const;
  }

  const { data, error } = await anonClient().auth.verifyOtp({ type: a.kind === "signup" ? "signup" : "recovery", token_hash: a.token_hash! });
  if (error || !data.session) return { ok: false, message: "This link has expired or was already used." } as const;
  if (a.kind === "signup") {
    await supabaseAdmin.from("market_memberships").upsert({ user_id: data.session.user.id, market_id: market.id, revoked_at: null, account_type: a.account_type ?? "renter", is_licensed_agent: a.is_licensed_agent });
  } else {
    const { error: pe } = await supabaseAdmin.auth.admin.updateUserById(data.session.user.id, { password: newPassword! });
    if (pe) return { ok: false, message: "Password could not be updated." } as const;
  }
  if (management && !(await isMasterAdmin(data.session.user.id)))
    return { ok: true, message: "Password updated." } as const;
  return { ok: true, management, session: await finishSession(data.session, market.id, market.slug) } as const;
}

export async function accountStatus(requestUrl: string, userId: string, sessionId: string) {
  const market = await requireHostMarket(requestUrl);
  const { data: bound } = await supabaseAdmin.from("session_markets").select("market_id").eq("session_id", sessionId).maybeSingle();
  const { data: mm } = await supabaseAdmin.from("market_memberships").select("market_id, revoked_at, account_type, is_licensed_agent, markets(slug)").eq("user_id", userId);
  const { data: adminRole } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", userId).eq("role", "master_admin").maybeSingle();
  const { data: u } = await supabaseAdmin.auth.admin.getUserById(userId);
  const membership = (mm ?? []).find((r) => r.market_id === market.id && !r.revoked_at);
  return {
    email: u.user?.email ?? null,
    masterAdmin: Boolean(adminRole),
    customerMemberHere: Boolean(membership),
    hostname: market.host,
    hostMarket: market.slug,
    boundToThisMarket: bound?.market_id === market.id,
    boundMarketId: bound?.market_id ?? null,
    memberHere: await hasActiveMembership(userId, market.id),
    hostMarketName: market.displayName,
    accountTypeHere: (mm ?? []).find((r) => r.market_id === market.id && !r.revoked_at)?.account_type ?? null,
    licensedHere: (mm ?? []).find((r) => r.market_id === market.id && !r.revoked_at)?.is_licensed_agent ?? false,
    memberships: (mm ?? []).map((r) => ({ market: r.markets?.slug ?? r.market_id, active: !r.revoked_at })),
  };
}
