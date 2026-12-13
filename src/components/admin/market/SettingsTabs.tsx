import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MarketLogo } from "@/components/MarketLogo";
import { recheckMarketDomain, setMarketplaceStatus, updateMarketplace, type MarketConfig } from "@/lib/market-manager.functions";
import { MARKET_STATUSES, marketStatusLabel, type MarketStatus } from "@/lib/market-manager-rules";

export function Panel({ title, children, note }: { title: string; children: ReactNode; note?: ReactNode }) {
  return (
    <section className="mt-5 rounded-xl border border-border bg-card p-5 shadow-property">
      <h2 className="text-sm font-semibold">{title}</h2>
      {note && <div className="mt-1 text-xs text-muted-foreground">{note}</div>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export const field = "grid gap-1.5 text-sm";

type Patch = Partial<Record<"display_name" | "brand_color" | "email_from_name" | "seo_title" | "seo_description", string>> & { email_from_address?: string | null };

function useSave(slug: string) {
  const save = useServerFn(updateMarketplace);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const run = async (patch: Patch) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await save({ data: { slug, patch } });
      if ("error" in r) toast.error(r.error); else { toast.success("Saved"); await router.invalidate(); }
    } catch { toast.error("Changes could not be saved"); } finally { setBusy(false); }
  };
  return { busy, run };
}

function SaveForm({ onSubmit, busy, children }: { onSubmit: () => void; busy: boolean; children: ReactNode }) {
  return (
    <form className="grid max-w-xl gap-4" onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit(); }}>
      {children}
      <div><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button></div>
    </form>
  );
}

export function GeneralTab({ data }: { data: MarketConfig }) {
  const m = data.market;
  const { busy, run } = useSave(m.slug);
  const [name, setName] = useState(m.display_name);
  const [status, setStatus] = useState<MarketStatus>(m.status);
  const [blockers, setBlockers] = useState<string[]>([]);
  const [changing, setChanging] = useState(false);
  const change = useServerFn(setMarketplaceStatus);
  const router = useRouter();
  const primary = data.domains.find((d) => d.role === "primary")?.hostname;

  const applyStatus = async () => {
    if (changing) return;
    setChanging(true);
    try {
      const r = await change({ data: { slug: m.slug, status } });
      if ("error" in r) { setBlockers([...(r.blockers ?? [])]); toast.error(r.error); }
      else { setBlockers([]); toast.success(`Status is now ${marketStatusLabel(status)}`); await router.invalidate(); }
    } catch { toast.error("Status could not be changed"); } finally { setChanging(false); }
  };

  return <>
    <Panel title="Marketplace">
      <SaveForm busy={busy} onSubmit={() => void run({ display_name: name })}>
        <label className={field}>Marketplace name<Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} /></label>
        <p className="text-xs text-muted-foreground">Admin screens show the place name only ({m.geographic_name}). Slug: {m.slug}</p>
      </SaveForm>
    </Panel>
    <Panel title="Status" note={<>Current status: <strong className="text-foreground">{marketStatusLabel(m.status)}</strong></>}>
      <div className="grid max-w-xl gap-3 sm:flex sm:items-end">
        <label className={`${field} min-w-0 flex-1`}>Change to
          <select value={status} onChange={(e) => setStatus(e.target.value as MarketStatus)} className="h-9 rounded-md border border-input bg-card px-2 text-sm">
            {MARKET_STATUSES.map((s) => <option key={s} value={s}>{marketStatusLabel(s)}</option>)}
          </select>
        </label>
        <Button type="button" variant="secondary" disabled={changing || status === m.status} onClick={() => void applyStatus()}>{changing ? "Checking…" : "Apply status"}</Button>
      </div>
      {blockers.length > 0 && (
        <ul role="alert" className="mt-3 grid gap-1 text-sm text-destructive">{blockers.map((b) => <li key={b}>• {b}</li>)}</ul>
      )}
    </Panel>
    <DomainsPanel data={data} primary={primary ?? null} />
  </>;
}

export function BrandingTab({ data }: { data: MarketConfig }) {
  const m = data.market;
  const { busy, run } = useSave(m.slug);
  const [color, setColor] = useState(m.brand_color);
  return (
    <Panel title="Branding">
      <SaveForm busy={busy} onSubmit={() => void run({ brand_color: color })}>
        <label className={field}>Brand color
          <span className="flex items-center gap-3">
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-14 rounded border border-input bg-card" aria-label="Brand color picker" />
            <Input value={color} onChange={(e) => setColor(e.target.value)} pattern="#[0-9a-fA-F]{6}" className="max-w-[8rem]" />
          </span>
        </label>
        <div className="rounded-lg border border-border bg-background p-4">
          <p className="mb-3 text-xs uppercase tracking-widest text-muted-foreground">Marketplace logo</p>
          <MarketLogo domainLabel={m.display_name} shortName={m.geographic_name} />
        </div>
      </SaveForm>
    </Panel>
  );
}

export function EmailTab({ data }: { data: MarketConfig }) {
  const m = data.market;
  const { busy, run } = useSave(m.slug);
  const [name, setName] = useState(m.email_from_name ?? "");
  const [address, setAddress] = useState(m.email_from_address ?? "");
  return (
    <Panel title="Email sender" note="Account emails are sent from this name and address. The domain must be verified in Resend manually.">
      <SaveForm busy={busy} onSubmit={() => void run({ email_from_name: name, email_from_address: address || null })}>
        <label className={field}>Sender name<Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></label>
        <label className={field}>Sender address<Input type="email" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={254} /></label>
      </SaveForm>
    </Panel>
  );
}

export function SeoTab({ data }: { data: MarketConfig }) {
  const m = data.market;
  const { busy, run } = useSave(m.slug);
  const [title, setTitle] = useState(m.seo_title ?? "");
  const [desc, setDesc] = useState(m.seo_description ?? "");
  return (
    <Panel title="Search engine listing" note="Pages stay hidden from search engines until launch.">
      <SaveForm busy={busy} onSubmit={() => void run({ seo_title: title, seo_description: desc })}>
        <label className={field}>Title <span className="text-xs text-muted-foreground">{title.length}/70</span><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={70} /></label>
        <label className={field}>Description <span className="text-xs text-muted-foreground">{desc.length}/170</span><Textarea value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={170} rows={3} /></label>
      </SaveForm>
    </Panel>
  );
}

function DomainsPanel({ data, primary }: { data: MarketConfig; primary: string | null }) {
  const recheck = useServerFn(recheckMarketDomain);
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (hostname: string) => {
    if (busy) return;
    setBusy(hostname);
    try {
      const r = await recheck({ data: { slug: data.market.slug, hostname } });
      if ("error" in r) toast.error(r.error);
      else if (r.ok) toast.success(`${hostname} is Provisioned`);
      else toast.warning(`${hostname} is Unprovisioned: ${r.message ?? "check failed"}`);
      await router.invalidate();
    } catch { toast.error("Domain check could not be completed"); } finally { setBusy(null); }
  };
  return (
    <Panel title="Domains" note="Provisioned means the domain answers over secure HTTPS, without redirecting elsewhere, and is serving this marketplace. Prelaunch and Live require a fresh successful check of the primary domain.">
      <ul className="divide-y divide-border rounded-lg border border-border text-sm">
        {data.domains.map((d) => {
          const ok = d.verification_status === "provisioned";
          return (
            <li key={d.hostname} className="grid gap-2 px-3 py-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <span className="min-w-0">
                <span className="block truncate">{d.hostname} <span className="text-xs capitalize text-muted-foreground">· {d.role}</span></span>
                <span className="block text-xs text-muted-foreground">{d.last_checked_at ? `Checked ${new Date(d.last_checked_at).toLocaleString()}` : "Not checked yet"}{!ok && d.verification_error ? ` · ${d.verification_error}` : ""}</span>
              </span>
              <span className="flex items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ok ? "bg-success text-success-foreground" : "bg-warning text-warning-foreground"}`}>{ok ? "Provisioned" : "Unprovisioned"}</span>
                {d.role !== "reserved" && <Button type="button" size="sm" variant="secondary" disabled={busy !== null} onClick={() => void run(d.hostname)}>{busy === d.hostname ? "Checking…" : "Recheck Domain"}</Button>}
              </span>
            </li>
          );
        })}
      </ul>
      {primary && <ol className="mt-4 list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
        <li>Connect {primary} (and www.{primary}) to the published app in Project settings → Domains.</li>
        <li>Verify {primary} as a sending domain in Resend.</li>
        <li>Confirm the Email tab sender uses @{primary}.</li>
      </ol>}
    </Panel>
  );
}
