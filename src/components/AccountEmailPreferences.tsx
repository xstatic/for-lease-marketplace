import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getAccountEmailPreferences, saveAccountEmailPreferences } from "@/lib/subscription.functions";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";

type Preferences = Awaited<ReturnType<typeof getAccountEmailPreferences>>;
type Result = { ok: boolean; message: string; status: string } | null;

export function AccountEmailPreferences() {
  const load = useServerFn(getAccountEmailPreferences);
  const save = useServerFn(saveAccountEmailPreferences);
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [statewide, setStatewide] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result>(null);
  const refresh = useCallback(async () => {
    try {
      const data = await load();
      setPrefs(data);
      setSelected(new Set(data.markets.filter((m) => m.selected).map((m) => m.id)));
      setStatewide(data.statewide?.selected ?? false);
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Email preferences could not be loaded"); }
  }, [load]);
  useEffect(() => { void refresh(); }, [refresh]);
  const toggle = (id: string, checked: boolean) => setSelected((current) => { const next = new Set(current); if (checked) next.add(id); else next.delete(id); return next; });
  const submit = async () => {
    if (busy) return;
    setBusy(true); setResult(null);
    try { const r = await save({ data: { marketIds: [...selected], statewide } }); setResult(r); await refresh(); }
    catch (e) { setResult({ ok: false, status: "unconfirmed", message: e instanceof Error ? e.message : "Preferences could not be saved" }); }
    finally { setBusy(false); }
  };
  const statusLabel = (status: string, syncStatus: string | null) => syncStatus === "failed" ? "Synchronization failed — retry" : status === "active" ? "Active" : status === "unconfirmed" ? "Pending MailerLite confirmation" : status === "unsubscribed" ? "Not subscribed" : status;
  return (
    <section className="rounded-lg border border-border bg-card p-5" aria-labelledby="email-preferences">
      <h2 id="email-preferences" className="text-lg font-semibold">Account Email Preferences</h2>
      <p className="mt-1 text-sm text-muted-foreground">Optional marketing emails only. These settings do not change your account, marketplace memberships or sign-in session.</p>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      {!prefs && !error && <p className="mt-4 text-sm text-muted-foreground">Loading preferences…</p>}
      {prefs && <>
        {prefs.providerStatus === "unsubscribed" && <p className="mt-3 rounded border border-border p-3 text-sm">You are globally unsubscribed in MailerLite. Saving a new selection requests fresh confirmed consent; it does not reactivate you automatically.</p>}
        <fieldset className="mt-5">
          <legend className="text-sm font-semibold">Regional subscriptions</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setSelected(new Set(prefs.markets.map((m) => m.id)))}>Select All regional</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setSelected(new Set())}>Deselect All regional</Button>
          </div>
          <div className="mt-3 grid gap-3">
            {prefs.markets.map((m) => <label key={m.id} className="flex items-start gap-3 rounded border border-border p-3 text-sm">
              <Checkbox checked={selected.has(m.id)} onCheckedChange={(v) => toggle(m.id, v === true)} />
              <span><strong>{m.name}</strong><span className="mt-1 block text-xs text-muted-foreground">{statusLabel(m.status, m.syncStatus)}</span>{m.syncError && <span className="mt-1 block text-xs text-destructive">{m.syncError}</span>}</span>
            </label>)}
          </div>
        </fieldset>
        {prefs.statewide && <label className="mt-4 flex items-start gap-3 rounded border border-border p-3 text-sm">
          <Checkbox checked={statewide} onCheckedChange={(v) => setStatewide(v === true)} />
          <span><strong>Florida Statewide — For Lease In Florida</strong><span className="mt-1 block text-xs text-muted-foreground">Statewide rental updates, news and new marketplace announcements. {statusLabel(prefs.statewide.status, prefs.statewide.syncStatus)}</span></span>
        </label>}
        <Button type="button" className="mt-5" disabled={busy} onClick={() => void submit()}>{busy ? "Saving…" : "Save Email Preferences"}</Button>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">New subscriptions use MailerLite’s native confirmation. Regional removal does not globally unsubscribe you. To stop all MailerLite marketing, use the unsubscribe link in any marketing email.</p>
        {result && <p role="status" className={`mt-3 rounded border p-3 text-sm ${result.ok ? "border-primary" : "border-destructive"}`}>{result.message}</p>}
      </>}
    </section>
  );
}
