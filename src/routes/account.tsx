import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  clearSessionCookie, getAccountStatus, joinMarket, requestPasswordReset, signIn, signOutLocal, signOutNetwork, signUp,
} from "@/lib/account.functions";
import { safeReturnTo } from "@/lib/session-recovery-rules";
import { synchronizeSession } from "@/lib/session-sync";
import { z } from "zod";
import { ACCOUNT_TYPES, ACCOUNT_TYPE_LABELS, type AccountType } from "@/lib/market-rules";
import { AccountEmailPreferences } from "@/components/AccountEmailPreferences";
import { getMarketProbe } from "@/lib/market.functions";

export const Route = createFileRoute("/account")({
  ssr: false,
  validateSearch: z.object({ return_to: z.string().optional() }),
  head: () => ({ meta: [{ title: "Regional Marketplace Account" }, { name: "description", content: "Sign in or create a free regional rental marketplace account." }, { property: "og:title", content: "Regional Marketplace Account" }, { property: "og:description", content: "Sign in or create a free regional rental marketplace account." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: AccountPage,
});

type Status = Awaited<ReturnType<typeof getAccountStatus>>;
type Mode = "signin" | "signup" | "reset";
const input = "rounded border border-border px-3 py-2";

function AccountTypeFields(props: { type: AccountType; licensed: boolean; onType: (t: AccountType) => void; onLicensed: (v: boolean) => void }) {
  return (
    <fieldset className="grid gap-2 text-sm">
      <legend className="mb-1 font-medium">Account type (free)</legend>
      {ACCOUNT_TYPES.map((t) => (
        <label key={t} className="flex items-center gap-2">
          <input type="radio" name="accountType" checked={props.type === t} onChange={() => props.onType(t)} />
          {ACCOUNT_TYPE_LABELS[t]}
        </label>
      ))}
      {props.type === "landlord" && (
        <label className="ml-6 flex items-center gap-2">
          <input type="checkbox" checked={props.licensed} onChange={(e) => props.onLicensed(e.target.checked)} />
          I am a licensed real estate broker or agent
        </label>
      )}
    </fieldset>
  );
}

function AccountPage() {
  const doSignIn = useServerFn(signIn), doSignUp = useServerFn(signUp), doReset = useServerFn(requestPasswordReset);
  const doJoin = useServerFn(joinMarket), loadStatus = useServerFn(getAccountStatus);
  const clearCookie = useServerFn(clearSessionCookie);
  const loadProbe = useServerFn(getMarketProbe);
  const localSignOut = useServerFn(signOutLocal), networkSignOut = useServerFn(signOutNetwork);
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState(""), [password, setPassword] = useState("");
  const [type, setType] = useState<AccountType>("renter"), [licensed, setLicensed] = useState(false);
  const [regionalMarketing, setRegionalMarketing] = useState(false), [statewideMarketing, setStatewideMarketing] = useState(false);
  const [hostMarketName, setHostMarketName] = useState("this marketplace");
  const [msg, setMsg] = useState(""), [status, setStatus] = useState<Status | null>(null), [busy, setBusy] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const { return_to } = Route.useSearch();
  // Continue to the validated same-site destination once this domain's session is in step.
  const continueToReturn = useCallback(async () => {
    if (return_to === undefined) return false;
    await synchronizeSession();
    window.location.assign(safeReturnTo(return_to));
    return true;
  }, [return_to]);

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) { setStatus(null); return; }
    try {
      const st = await loadStatus();
      if (await continueToReturn()) return;
      setStatus(st);
    } catch {
      await supabase.auth.signOut({ scope: "local" });
      await clearCookie();
      setStatus(null);
      setMsg("Your domain session is no longer active. Please sign in again.");
    }
  }, [loadStatus, clearCookie, continueToReturn]);

  useEffect(() => {
    void loadProbe().then((p) => { if (p.market?.displayName) setHostMarketName(p.market.displayName); }).catch(() => undefined);
    void refresh().finally(() => setInitializing(false));
  }, [refresh, loadProbe]);

  const run = (fn: () => Promise<void>) => async (e?: FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    try { await fn(); } catch (err) { setMsg(err instanceof Error ? err.message : "Something went wrong"); } finally { setBusy(false); }
  };
  const choice = { accountType: type, isLicensedAgent: type === "landlord" && licensed };

  const onSubmit = run(async () => {
    if (mode === "reset") { setMsg((await doReset({ data: { email } })).message); return; }
    if (mode === "signup") { setMsg((await doSignUp({ data: { email, password, ...choice, regionalMarketing, statewideMarketing } })).message); return; }
    const r = await doSignIn({ data: { email, password } });
    if ("error" in r) { setMsg(r.error ?? ""); return; }
    await supabase.auth.setSession({ access_token: r.session.accessToken, refresh_token: r.session.refreshToken });
    setMsg(r.session.member ? "Signed in." : "Signed in. You don't have an account on this market yet.");
    await refresh();
  });

  return (
    <main className="min-h-screen bg-background px-6 py-10 text-foreground">
      <div className="mx-auto max-w-md space-y-6">
        <h1 className="text-2xl font-semibold">{status?.hostMarketName ?? hostMarketName}</h1>
        {msg && <p role="status" className="rounded border border-border p-3 text-sm">{msg}</p>}

        {initializing ? (
          <p role="status" className="text-sm text-muted-foreground">Checking your account…</p>
        ) : !status ? (
          <>
            <div className="flex flex-wrap gap-2 text-sm" role="tablist">
              {(["signin", "signup", "reset"] as const).map((m) => (
                <button key={m} type="button" role="tab" aria-selected={mode === m}
                  className={`rounded px-3 py-1 ${mode === m ? "bg-primary text-primary-foreground" : "border border-border"}`}
                  onClick={() => { setMode(m); setMsg(""); }}>
                  {m === "signin" ? "Sign in" : m === "signup" ? "Create account" : "Reset password"}
                </button>
              ))}
            </div>
            <form className="grid gap-3" onSubmit={onSubmit}>
              <label className="grid gap-1 text-sm">Email<input className={input} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
              {mode !== "reset" && (
                <label className="grid gap-1 text-sm">Password<input className={input} type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required /></label>
              )}
              {mode === "signup" && <AccountTypeFields type={type} licensed={licensed} onType={setType} onLicensed={setLicensed} />}
              {mode === "signup" && <fieldset className="grid gap-3 rounded border border-border p-3 text-sm">
                <legend className="px-1 font-medium">Optional email updates</legend>
                <label className="flex items-start gap-2"><input type="checkbox" checked={regionalMarketing} onChange={(e) => setRegionalMarketing(e.target.checked)} />I&apos;d like to receive rental updates, local news and marketing communications from {hostMarketName}.</label>
                <label className="flex items-start gap-2"><input type="checkbox" checked={statewideMarketing} onChange={(e) => setStatewideMarketing(e.target.checked)} />I&apos;d like to receive statewide rental updates, news and new marketplace announcements from For Lease In Florida.</label>
                <p className="text-xs text-muted-foreground">You can manage your email preferences or unsubscribe at any time. You&apos;ll receive a separate email to confirm your marketing subscriptions.</p>
              </fieldset>}
              <button className="rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50" type="submit" disabled={busy}>
                {mode === "signin" ? "Sign in" : mode === "signup" ? "Create free account" : "Send reset email"}
              </button>
            </form>
          </>
        ) : (
          <section className="space-y-4 text-sm">
            <p>Signed in as <strong>{status.email ?? "unknown email"}</strong>{status.masterAdmin && <span className="ml-2 rounded bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">Master Admin</span>}</p>
            {status.masterAdmin && !status.customerMemberHere ? (
              <p>Administrative access to this market. No customer account is needed.</p>
            ) : status.memberHere ? (
              <p>
                Account type on this market: <strong>{status.accountTypeHere ? ACCOUNT_TYPE_LABELS[status.accountTypeHere] : "member"}</strong>
                {status.licensedHere ? " (licensed broker/agent)" : ""}.
              </p>
            ) : (
              <form className="grid gap-3" onSubmit={run(async () => setMsg((await doJoin({ data: choice })).message))}>
                <p>You're signed in, but you don't have an account on this market yet. Joining is free.</p>
                <AccountTypeFields type={type} licensed={licensed} onType={setType} onLicensed={setLicensed} />
                <button className="rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50" type="submit" disabled={busy}>Join this market</button>
              </form>
            )}
            <AccountEmailPreferences />
            <div className="flex flex-wrap gap-2">
              <button className="rounded border border-border px-4 py-2" onClick={run(async () => {
                await localSignOut();
                await supabase.auth.signOut({ scope: "local" });
                await clearCookie();
                setMsg("Signed out on this domain."); await refresh();
              })}>Sign out</button>
              {status.masterAdmin && <button className="rounded border border-destructive px-4 py-2 text-destructive" onClick={run(async () => {
                await networkSignOut();
                await supabase.auth.signOut({ scope: "local" });
                await clearCookie();
                setMsg("Signed out network-wide."); await refresh();
              })}>Sign out network-wide</button>}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
