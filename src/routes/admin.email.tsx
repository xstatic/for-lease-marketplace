import { useState } from "react";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Download, ExternalLink, PlugZap, XCircle } from "lucide-react";
import { toast } from "sonner";
import { assignMailerLiteGroup, exportMailerLiteGroup, getEmailMarketingManager, registerMailerLite } from "@/lib/gate3cd-admin.functions";
import { CommandShell } from "@/components/admin/CommandShell";
import { Panel } from "@/components/admin/market/SettingsTabs";
import { Button } from "@/components/ui/button";
import { resolveScope } from "@/lib/dashboard-rules";
import { geographicMarketName } from "@/lib/market-names";

export const Route = createFileRoute("/admin/email")({
  validateSearch: (s: Record<string, unknown>): { market?: string } => typeof s["market"] === "string" && s["market"] ? { market: s["market"] } : {},
  loader: async () => { const data = await getEmailMarketingManager(); if (!data) throw redirect({ to: "/", replace: true }); return data; },
  head: () => ({ meta: [
    { title: "Email Marketing | For Lease Manager" }, { name: "description", content: "Manage marketplace MailerLite groups and subscription synchronization." },
    { property: "og:title", content: "Email Marketing | For Lease Manager" }, { property: "og:description", content: "Manage marketplace MailerLite groups and subscription synchronization." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: EmailMarketingPage,
});

function EmailMarketingPage() {
  const data = Route.useLoaderData();
  const { market } = Route.useSearch();
  const router = useRouter();
  const assign = useServerFn(assignMailerLiteGroup), register = useServerFn(registerMailerLite), exportGroup = useServerFn(exportMailerLiteGroup);
  const [busy, setBusy] = useState(false);
  const scope = resolveScope(market, data.markets.map((m) => ({ ...m, name: geographicMarketName(m.display_name), hostname: "" })));
  const rows = scope === "all" ? data.markets : data.markets.filter((m) => m.slug === scope);
  const run = async (fn: () => Promise<void>) => { if (busy) return; setBusy(true); try { await fn(); await router.invalidate(); } catch (e) { toast.error(e instanceof Error ? e.message : "Request failed"); } finally { setBusy(false); } };
  const saveGroup = (slug: string | null, groupId: string | null) => void run(async () => { const r = await assign({ data: { slug, groupId } }); if ("error" in r) toast.error(r.error); else toast.success("MailerLite group assignment saved"); });
  const download = (groupId: string) => void run(async () => {
    const r = await exportGroup({ data: { groupId } });
    if ("error" in r) { toast.error(r.error); return; }
    const url = URL.createObjectURL(new Blob([r.csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = r.filename; a.click(); URL.revokeObjectURL(url);
    toast.success("Subscriber export downloaded");
  });
  const groupSelect = (value: string | null, onChange: (value: string | null) => void) => <select value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} className="h-9 rounded-md border border-input bg-card px-2 text-sm"><option value="">Not assigned</option>{data.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>;
  const statewideGroup = data.groups.find((g) => g.id === data.settings.statewide_mailerlite_group_id);
  return (
    <CommandShell title="Email Marketing" markets={data.markets.map((m) => ({ slug: m.slug, name: geographicMarketName(m.display_name) }))} scope={scope}>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="MailerLite connection">
          <p className={`flex items-center gap-2 text-sm font-medium ${data.connection === "connected" ? "text-success" : "text-destructive"}`}>{data.connection === "connected" ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />}{data.connection === "connected" ? "Connected" : "Connection error"}</p>
          {"connectionError" in data && data.connectionError && <p role="alert" className="mt-2 text-sm text-destructive">{data.connectionError}</p>}
          <p className="mt-2 text-xs text-muted-foreground">Existing groups only. Campaign creation, design, sending, automation and reporting stay in MailerLite.</p>
        </Panel>
        <Panel title="Subscription webhook" note={data.settings.mailerlite_webhook_url ? `Registered at ${data.settings.mailerlite_webhook_url}` : "Register once after deployment. Existing matching webhooks are reused, never duplicated."}>
          <div className="flex flex-wrap items-center gap-3"><span className={`rounded-full px-2 py-1 text-xs ${data.settings.mailerlite_webhook_id ? "bg-success text-success-foreground" : "bg-muted text-muted-foreground"}`}>{data.settings.mailerlite_webhook_id ? "Registered" : "Not registered"}</span><Button type="button" disabled={busy} onClick={() => void run(async () => { const r = await register(); if ("error" in r) toast.error(r.error); else toast.success("MailerLite webhook registered and secured"); })}><PlugZap />Register / Refresh Webhook</Button></div>
        </Panel>
      </div>
      <Panel title="Florida Statewide group" note="Used for statewide rental updates, news and new marketplace announcements. No separate announcements group is created.">
        <p className="mb-3 text-xs text-muted-foreground">{statewideGroup ? `${statewideGroup.active_count} active · ${statewideGroup.unconfirmed_count ?? 0} pending confirmation` : "No MailerLite group assigned"}</p>
        <div className="flex flex-wrap items-center gap-3">{groupSelect(data.settings.statewide_mailerlite_group_id, (v) => saveGroup(null, v))}{data.settings.statewide_mailerlite_group_id && <><Button type="button" variant="outline" size="sm" onClick={() => download(data.settings.statewide_mailerlite_group_id!)}><Download />Export</Button><a className="inline-flex items-center gap-1 text-sm text-primary hover:underline" href={`https://app.mailerlite.com/subscribers/groups/${data.settings.statewide_mailerlite_group_id}`} target="_blank" rel="noreferrer">Open in MailerLite<ExternalLink className="size-3" /></a></>}</div>
      </Panel>
      <Panel title="Marketplace group assignments">
        <div className="grid gap-4">
          {rows.map((m) => {
            const group = data.groups.find((g) => g.id === m.mailerlite_group_id);
            return <div key={m.id} className="grid gap-3 rounded-lg border border-border p-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
              <div><h3 className="font-medium">{geographicMarketName(m.display_name)}</h3><p className="mt-1 text-xs text-muted-foreground">{group ? `${group.active_count} active · ${group.unconfirmed_count ?? 0} pending confirmation` : "No MailerLite group assigned"}</p>{m.latestIssue && <p className="mt-2 text-xs text-destructive">{m.latestIssue}</p>}{m.lastSyncedAt && <p className="mt-1 text-xs text-muted-foreground">Last sync {new Date(m.lastSyncedAt).toLocaleString()}</p>}</div>
              <div className="flex flex-wrap items-center gap-2">{groupSelect(m.mailerlite_group_id, (v) => saveGroup(m.slug, v))}{m.mailerlite_group_id && <><Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => download(m.mailerlite_group_id!)}><Download />Export</Button><a className="inline-flex items-center gap-1 text-sm text-primary hover:underline" href={`https://app.mailerlite.com/subscribers/groups/${m.mailerlite_group_id}`} target="_blank" rel="noreferrer">Open<ExternalLink className="size-3" /></a></>}</div>
            </div>;
          })}
        </div>
      </Panel>
    </CommandShell>
  );
}
