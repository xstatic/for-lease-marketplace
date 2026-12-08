import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { addTestPoint } from "@/lib/points.functions";
import { getAccountStatus, joinMarket, requestPasswordReset, signIn, signUp } from "@/lib/account.functions";

export const Route = createFileRoute("/poc-check/account")({
  ssr: false,
  head: () => ({ meta: [{ title: "Marketplace POC Account Test" }, { name: "description", content: "Regional account isolation diagnostics." }, { property: "og:title", content: "Marketplace POC Account Test" }, { property: "og:description", content: "Regional account isolation diagnostics." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AccountTest,
});

type Status = Awaited<ReturnType<typeof getAccountStatus>>;
type Rec = { id: string; body: string; market_id: string };

function AccountTest() {
  const doSignIn = useServerFn(signIn), doSignUp = useServerFn(signUp), doReset = useServerFn(requestPasswordReset);
  const doAddPoint = useServerFn(addTestPoint);
  const [pt, setPt] = useState({ label: "", lat: "", lng: "" });
  const doJoin = useServerFn(joinMarket), loadStatus = useServerFn(getAccountStatus);
  const [email, setEmail] = useState(""), [password, setPassword] = useState("");
  const [msg, setMsg] = useState(""), [status, setStatus] = useState<Status | null>(null);
  const [records, setRecords] = useState<Rec[]>([]), [body, setBody] = useState("");

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) { setStatus(null); setRecords([]); return; }
    setStatus(await loadStatus());
    const r = await supabase.from("test_records").select("id, body, market_id").order("created_at");
    setRecords(r.data ?? []);
  }, [loadStatus]);
  useEffect(() => { void refresh(); }, [refresh]);

  const run = (fn: () => Promise<void>) => async (e?: FormEvent) => {
    e?.preventDefault();
    try { await fn(); } catch (err) { setMsg(err instanceof Error ? err.message : "Something went wrong"); }
  };

  const onSignIn = run(async () => {
    const r = await doSignIn({ data: { email, password } });
    if ("error" in r) { setMsg(r.error ?? ""); return; }
    await supabase.auth.setSession({ access_token: r.session.accessToken, refresh_token: r.session.refreshToken });
    setMsg(r.session.member ? "Signed in." : "Signed in. You're not a member of this market yet.");
    await refresh();
  });

  return (
    <main className="min-h-screen bg-background px-6 py-10 text-foreground">
      <div className="mx-auto max-w-2xl space-y-8">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Phase 0 POC · account test · synthetic data</p>
        {msg && <p role="status" data-poc="message" className="rounded border border-border p-3 text-sm">{msg}</p>}

        {!status ? (
          <form className="grid gap-3" onSubmit={onSignIn}>
            <label className="grid gap-1 text-sm">Email<input className="rounded border border-border px-3 py-2" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
            <label className="grid gap-1 text-sm">Password<input className="rounded border border-border px-3 py-2" type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} /></label>
            <div className="flex flex-wrap gap-2">
              <button className="rounded bg-primary px-4 py-2 text-primary-foreground" type="submit">Sign in</button>
              <button className="rounded border border-border px-4 py-2" type="button" onClick={run(async () => setMsg((await doSignUp({ data: { email, password, accountType: "renter", isLicensedAgent: false } })).message))}>Create account</button>
              <button className="rounded border border-border px-4 py-2" type="button" onClick={run(async () => setMsg((await doReset({ data: { email } })).message))}>Reset password</button>
            </div>
          </form>
        ) : (
          <section className="space-y-4">
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1 font-mono text-sm">
              <dt className="text-muted-foreground">market</dt><dd data-poc="market">{status.hostMarket}</dd>
              <dt className="text-muted-foreground">session bound here</dt><dd data-poc="bound">{String(status.boundToThisMarket)}</dd>
              <dt className="text-muted-foreground">member here</dt><dd data-poc="member">{String(status.memberHere)}</dd>
              <dt className="text-muted-foreground">memberships</dt><dd>{status.memberships.map((m) => `${m.market}${m.active ? "" : " (revoked)"}`).join(", ") || "none"}</dd>
            </dl>
            {!status.memberHere && (
              <button className="rounded bg-primary px-4 py-2 text-primary-foreground" onClick={run(async () => setMsg((await doJoin({ data: { accountType: "renter", isLicensedAgent: false } })).message))}>Join this market</button>
            )}
            {status.memberHere && status.boundToThisMarket && (
              <>
                <ul className="list-disc pl-6 text-sm" data-poc="records">{records.map((r) => <li key={r.id}>{r.body}</li>)}</ul>
                <form className="flex gap-2" onSubmit={run(async () => {
                  const { error } = await supabase.from("test_records").insert({ body });
                  setMsg(error ? error.message : "Saved."); setBody(""); await refresh();
                })}>
                  <input className="min-w-0 flex-1 rounded border border-border px-3 py-2" value={body} onChange={(e) => setBody(e.target.value)} required maxLength={200} placeholder="Synthetic note" />
                  <button className="rounded border border-border px-4 py-2" type="submit">Add</button>
                </form>
                <form className="grid gap-2 sm:grid-cols-4" onSubmit={run(async () => {
                  setMsg((await doAddPoint({ data: { label: pt.label, lat: Number(pt.lat), lng: Number(pt.lng) } })).message);
                })}>
                  <label className="grid gap-1 text-sm">Point label<input className="rounded border border-border px-3 py-2" value={pt.label} onChange={(e) => setPt({ ...pt, label: e.target.value })} required maxLength={100} /></label>
                  <label className="grid gap-1 text-sm">Latitude<input className="rounded border border-border px-3 py-2" inputMode="decimal" value={pt.lat} onChange={(e) => setPt({ ...pt, lat: e.target.value })} required /></label>
                  <label className="grid gap-1 text-sm">Longitude<input className="rounded border border-border px-3 py-2" inputMode="decimal" value={pt.lng} onChange={(e) => setPt({ ...pt, lng: e.target.value })} required /></label>
                  <button className="self-end rounded border border-border px-4 py-2" type="submit">Add point</button>
                </form>
              </>
            )}
            <button className="rounded border border-border px-4 py-2" onClick={run(async () => { await supabase.auth.signOut({ scope: "local" }); setMsg("Signed out."); await refresh(); })}>Sign out</button>
          </section>
        )}
      </div>
    </main>
  );
}
