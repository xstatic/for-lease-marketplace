import { useState, type FormEvent } from "react";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CommandShell } from "@/components/admin/CommandShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createMarketplace, getMarketManager } from "@/lib/market-manager.functions";
import { marketStatusLabel } from "@/lib/market-manager-rules";
import { resolveScope } from "@/lib/dashboard-rules";

export const Route = createFileRoute("/admin/markets/")({
  validateSearch: (s: Record<string, unknown>): { market?: string } =>
    typeof s["market"] === "string" && s["market"] ? { market: s["market"] } : {},
  loader: async () => {
    const data = await getMarketManager();
    if (!data) throw redirect({ to: "/", replace: true });
    return data;
  },
  head: () => ({
    meta: [
      { title: "Market Manager | For Lease Manager" },
      { name: "description", content: "Manage regional marketplaces." },
      { property: "og:title", content: "Market Manager | For Lease Manager" },
      { property: "og:description", content: "Manage regional marketplaces." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: MarketManagerPage,
  errorComponent: ({ error }) => <p className="p-8">Error: {error instanceof Error ? error.message : "unknown"}</p>,
  notFoundComponent: () => <p className="p-8">Not found.</p>,
});

function MarketManagerPage() {
  const { markets } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const create = useServerFn(createMarketplace);
  const [domain, setDomain] = useState("");
  const [busy, setBusy] = useState(false);
  const dash = markets.map((m) => ({ id: m.slug, slug: m.slug, name: m.name, hostname: m.domain ?? "", status: m.status }));
  const scope = resolveScope(search.market, dash);
  const rows = scope === "all" ? markets : markets.filter((m) => m.slug === scope);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const r = await create({ data: { domain } });
      if ("error" in r) { toast.error(r.error); return; }
      if (r.provisioned) toast.success("Marketplace created · domain Provisioned");
      else toast.warning("Marketplace created · domain Unprovisioned. Connect DNS, then use Recheck Domain.");
      await navigate({ to: "/admin/markets/$slug", params: { slug: r.slug }, search: {} });
    } catch { toast.error("Marketplace could not be created"); } finally { setBusy(false); }
  };

  return (
    <CommandShell title="Market Manager" markets={markets.map((m) => ({ slug: m.slug, name: m.name }))} scope={scope}>
      <section className="rounded-xl border border-border bg-card p-5 shadow-property">
        <h2 className="text-sm font-semibold">Add New Marketplace</h2>
        <form onSubmit={submit} className="mt-3 grid gap-3 sm:flex sm:items-end">
          <label className="grid min-w-0 flex-1 gap-1.5 text-sm">Domain
            <Input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="orlandoforlease.com" required maxLength={253} />
          </label>
          <Button type="submit" disabled={busy}>{busy ? "Adding…" : "Add Marketplace"}</Button>
        </form>
        <p className="mt-2 text-xs text-muted-foreground">Starts as Being Provisioned. DNS, hosting and email sending for the domain are set up outside this app.</p>
      </section>
      <div className="mt-6 overflow-x-auto rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow><TableHead>Marketplace</TableHead><TableHead>Domain</TableHead><TableHead>Status</TableHead><TableHead>Primary Location</TableHead><TableHead className="text-right">Locations</TableHead><TableHead /></TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((m) => (
              <TableRow key={m.slug}>
                <TableCell className="font-medium">{m.name}</TableCell>
                <TableCell className="text-muted-foreground">{m.domain ?? "—"}</TableCell>
                <TableCell><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${m.status === "live" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{marketStatusLabel(m.status)}</span></TableCell>
                <TableCell className="text-muted-foreground">{m.primaryLocation ?? "Not set"}</TableCell>
                <TableCell className="text-right tabular-nums">{m.communities + m.neighborhoods}</TableCell>
                <TableCell className="text-right"><Link to="/admin/markets/$slug" params={{ slug: m.slug }} search={{}} className="text-sm font-medium text-primary hover:underline">Configure</Link></TableCell>
              </TableRow>
            ))}
            {!rows.length && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">No marketplaces yet.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
    </CommandShell>
  );
}
