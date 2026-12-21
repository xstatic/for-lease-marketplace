import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Bell, Mail } from "lucide-react";
import { subscribeComingSoon, subscribeFlif } from "@/lib/public-gate3cd.functions";
import type { ManagementDirectoryItem } from "@/lib/management.server";
import { consumerErrorMessage } from "@/lib/subscription-input";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Checkbox } from "./ui/checkbox";

export function SubscriptionStatus({ result }: { result: { ok: boolean; message: string; status: string } | null }) {
  if (!result) return null;
  return <p role="status" className={`mt-4 rounded-lg border p-3 text-sm ${result.ok ? "border-primary/40" : "border-destructive"}`}>{result.message}</p>;
}

export function ComingSoonSubscription({ configured }: { configured: boolean }) {
  const subscribe = useServerFn(subscribeComingSoon);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string; status: string } | null>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setResult(null);
    try { setResult(await subscribe({ data: { email } })); }
    catch (e) { setResult({ ok: false, status: "unconfirmed", message: consumerErrorMessage(e) }); }
    finally { setBusy(false); }
  };
  if (!configured) return <p className="mt-6 text-sm text-muted-foreground">Launch notifications are not configured yet.</p>;
  return (
    <form onSubmit={submit} className="mx-auto mt-7 max-w-lg" aria-label="Launch notifications">
      <label htmlFor="launch-email" className="sr-only">Email address</label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Input id="launch-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email address" className="h-12 flex-1 bg-background" />
        <Button type="submit" size="lg" disabled={busy} className="h-12"><Bell />{busy ? "Submitting…" : "Notify Me When You Launch"}</Button>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">By submitting, you agree to receive marketplace launch and marketing emails. Your email is used only for these updates and is never sold. We&apos;ll send you an email to confirm your subscription, and every marketing email includes an unsubscribe link.</p>
      <SubscriptionStatus result={result} />
    </form>
  );
}

export function FlifSubscription({ markets, statewideConfigured }: { markets: ManagementDirectoryItem[]; statewideConfigured: boolean }) {
  const subscribe = useServerFn(subscribeFlif);
  const [email, setEmail] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [statewide, setStatewide] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string; status: string } | null>(null);
  const eligible = markets;
  const toggle = (id: string, checked: boolean) => setSelected((current) => {
    const next = new Set(current); if (checked) next.add(id); else next.delete(id); return next;
  });
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setResult(null);
    try { setResult(await subscribe({ data: { email, marketIds: [...selected], statewide } })); }
    catch (e) { setResult({ ok: false, status: "unconfirmed", message: consumerErrorMessage(e) }); }
    finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="mx-auto mt-6 max-w-2xl text-left" aria-label="Florida rental updates">
      <label className="grid gap-2 text-sm font-medium">Email address
        <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="h-11 bg-background" />
      </label>
      <fieldset className="mt-5">
        <legend className="text-sm font-semibold">Regional marketplace updates</legend>
        <div className="mt-2 flex gap-3">
          <Button type="button" variant="outline" size="sm" onClick={() => setSelected(new Set(eligible.map((m) => m.id)))}>Select All regional</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setSelected(new Set())}>Deselect All regional</Button>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {eligible.map((m) => <label key={m.id} className="flex items-center gap-3 rounded-lg border border-border bg-background p-3 text-sm"><Checkbox checked={selected.has(m.id)} onCheckedChange={(v) => toggle(m.id, v === true)} />{m.name}</label>)}
        </div>
      </fieldset>
      {statewideConfigured && <label className="mt-5 flex items-start gap-3 rounded-lg border border-border bg-background p-3 text-sm"><Checkbox checked={statewide} onCheckedChange={(v) => setStatewide(v === true)} /><span><strong>Florida Statewide</strong><span className="mt-1 block text-xs text-muted-foreground">Statewide rental updates, news and new marketplace announcements.</span></span></label>}
      <Button type="submit" size="lg" className="mt-5 w-full" disabled={busy}><Mail />{busy ? "Submitting…" : "Confirm My Email Preferences"}</Button>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">All selections are optional. By submitting, you consent to marketing email for only the selections checked above. We&apos;ll send you one email to confirm your subscription. You can change your preferences or unsubscribe at any time using the link in any of our marketing emails.</p>
      <SubscriptionStatus result={result} />
    </form>
  );
}
