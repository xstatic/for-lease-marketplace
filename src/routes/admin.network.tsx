import { useState, type FormEvent } from "react";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getNetworkSettings, saveComingSoonTemplate, saveMaintenance } from "@/lib/gate3cd-admin.functions";
import { CommandShell } from "@/components/admin/CommandShell";
import { Panel } from "@/components/admin/market/SettingsTabs";
import { useConfirm } from "@/components/admin/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { resolveScope } from "@/lib/dashboard-rules";

export const Route = createFileRoute("/admin/network")({
  validateSearch: (s: Record<string, unknown>): { market?: string } => typeof s["market"] === "string" && s["market"] ? { market: s["market"] } : {},
  loader: async () => { const data = await getNetworkSettings(); if (!data) throw redirect({ to: "/", replace: true }); return data; },
  head: () => ({ meta: [
    { title: "Network Settings | For Lease Manager" }, { name: "description", content: "Manage Coming Soon content and marketplace maintenance." },
    { property: "og:title", content: "Network Settings | For Lease Manager" }, { property: "og:description", content: "Manage Coming Soon content and marketplace maintenance." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: NetworkSettingsPage,
});

function localDate(value: string | null): string { if (!value) return ""; const d = new Date(value); return Number.isNaN(d.getTime()) ? "" : new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); }

function MaintenanceCard({ slug, title, enabled: initialEnabled, message: initialMessage, restore: initialRestore, onSaved }: { slug: string | null; title: string; enabled: boolean; message: string | null; restore: string | null; onSaved: () => Promise<void> }) {
  const [enabled, setEnabled] = useState(initialEnabled), [message, setMessage] = useState(initialMessage ?? ""), [restore, setRestore] = useState(localDate(initialRestore));
  const [busy, setBusy] = useState(false);
  const save = useServerFn(saveMaintenance);
  const { confirm, dialog } = useConfirm();
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (enabled && !initialEnabled && !await confirm({ title: `Activate ${title} maintenance?`, description: "Visitors and customer transactions will receive a maintenance response. Master Admin access and existing background operations remain available.", confirmLabel: "Activate Maintenance" })) return;
    setBusy(true);
    try {
      const estimatedRestore = restore ? new Date(restore).toISOString() : null;
      const r = await save({ data: { slug, enabled, message: message || null, estimatedRestore } });
      if ("error" in r) toast.error(r.error); else { toast.success(enabled ? "Maintenance activated" : "Normal functionality restored"); await onSaved(); }
    } catch (e) { toast.error(e instanceof Error ? e.message : "Maintenance settings could not be saved"); }
    finally { setBusy(false); }
  };
  return <form onSubmit={submit} className="rounded-lg border border-border p-4">
    <div className="flex items-center justify-between gap-4"><div><h3 className="font-medium">{title}</h3><p className="mt-1 text-xs text-muted-foreground">{initialEnabled ? "Maintenance active" : "Normal operation"}</p></div><Switch checked={enabled} onCheckedChange={setEnabled} aria-label={`${title} maintenance`} /></div>
    <label className="mt-4 grid gap-1.5 text-sm">Optional message<Textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} rows={2} /></label>
    <label className="mt-3 grid gap-1.5 text-sm">Estimated restoration (optional)<Input type="datetime-local" value={restore} onChange={(e) => setRestore(e.target.value)} /></label>
    <Button type="submit" className="mt-4" disabled={busy}>{busy ? "Saving…" : enabled ? "Save & Activate" : "Save & Restore"}</Button>{dialog}
  </form>;
}

function NetworkSettingsPage() {
  const data = Route.useLoaderData();
  const { market } = Route.useSearch();
  const router = useRouter();
  const saveTemplate = useServerFn(saveComingSoonTemplate);
  const [headline, setHeadline] = useState(data.settings.coming_soon_headline), [description, setDescription] = useState(data.settings.coming_soon_description), [imageUrl, setImageUrl] = useState(data.settings.coming_soon_image_url ?? "");
  const [busy, setBusy] = useState(false);
  const scope = resolveScope(market, data.markets.map((m) => ({ ...m, hostname: m.domain ?? "" })));
  const markets = scope === "all" ? data.markets : data.markets.filter((m) => m.slug === scope);
  const invalidate = async () => { await router.invalidate(); };
  const submitTemplate = async (event: FormEvent) => { event.preventDefault(); if (busy) return; setBusy(true); try { const r = await saveTemplate({ data: { headline, description, imageUrl: imageUrl || null } }); if ("error" in r) toast.error(r.error); else { toast.success("Coming Soon template saved"); await invalidate(); } } finally { setBusy(false); } };
  return <CommandShell title="Network Settings" markets={data.markets.map((m) => ({ slug: m.slug, name: m.name }))} scope={scope}>
    <Panel title="Shared Coming Soon template" note="Use {market} and {coverage} placeholders. Market branding and geographic coverage are applied automatically. The existing coastline image is used when no custom HTTPS image is supplied.">
      <form onSubmit={submitTemplate} className="grid max-w-3xl gap-4"><label className="grid gap-1.5 text-sm">Headline<Input value={headline} onChange={(e) => setHeadline(e.target.value)} minLength={3} maxLength={140} required /></label><label className="grid gap-1.5 text-sm">Introductory content<Textarea value={description} onChange={(e) => setDescription(e.target.value)} minLength={10} maxLength={500} rows={4} required /></label><label className="grid gap-1.5 text-sm">Custom image HTTPS URL (optional)<Input type="url" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} maxLength={1000} placeholder="https://…" /></label><div><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save Coming Soon Template"}</Button></div></form>
    </Panel>
    <Panel title="Network-wide maintenance" note="Takes precedence over marketplace settings without overwriting them.">
      <MaintenanceCard key={`network-${data.settings.network_maintenance_enabled}`} slug={null} title="Entire network" enabled={data.settings.network_maintenance_enabled} message={data.settings.maintenance_message} restore={data.settings.maintenance_estimated_restore} onSaved={invalidate} />
    </Panel>
    <Panel title="Marketplace maintenance" note="Each marketplace is controlled independently. Activation always requires confirmation.">
      <div className="grid gap-4 xl:grid-cols-2">{markets.map((m) => <MaintenanceCard key={`${m.slug}-${m.maintenance_enabled}`} slug={m.slug} title={m.name} enabled={m.maintenance_enabled} message={m.maintenance_message} restore={m.maintenance_estimated_restore} onSaved={invalidate} />)}</div>
    </Panel>
  </CommandShell>;
}
