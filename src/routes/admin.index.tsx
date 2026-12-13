import type { ReactNode } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";
import { getDashboard } from "@/lib/management.functions";
import { CommandShell } from "@/components/admin/CommandShell";
import { marketStatusLabel } from "@/lib/market-manager-rules";

const LABEL: Record<string, string> = {
  active: "Active", pending: "Pending", leased: "Leased", expired: "Expired", draft: "Draft", archived: "Archived",
  residential: "Residential", commercial: "Commercial", renter: "Renters", landlord: "Landlords", brokerage: "Brokerages",
  live: "Live", prelaunch: "Prelaunch", network_sign_out: "Network-wide sign-out",
};
const label = (k: string) => LABEL[k] ?? k.replace(/_/g, " ");

export const Route = createFileRoute("/admin/")({
  validateSearch: (s: Record<string, unknown>): { market?: string } =>
    typeof s["market"] === "string" && s["market"] ? { market: s["market"] } : {},
  loaderDeps: ({ search }) => ({ market: search.market }),
  loader: async ({ deps }) => {
    const data = await getDashboard({ data: deps.market ? { market: deps.market } : {} });
    if (!data) throw redirect({ to: "/", replace: true });
    return data;
  },
  head: () => ({
    meta: [
      { title: "Command Center | For Lease Manager" },
      { name: "description", content: "Master Admin overview of marketplace status, inventory, members and security activity." },
      { property: "og:title", content: "Command Center | For Lease Manager" },
      { property: "og:description", content: "Master Admin overview of the marketplace network." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Dashboard,
  errorComponent: ({ error }) => <p className="p-8">Error: {error instanceof Error ? error.message : "unknown"}</p>,
  notFoundComponent: () => <p className="p-8">Not found.</p>,
});

function Breakdown({ counts }: { counts: Record<string, number> }) {
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return <p className="text-sm text-muted-foreground">None yet.</p>;
  return (
    <dl className="grid gap-1.5 text-sm">
      {entries.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3"><dt className="text-muted-foreground">{label(k)}</dt><dd className="font-medium tabular-nums">{v}</dd></div>
      ))}
    </dl>
  );
}

function Card({ title, value, children }: { title: string; value?: number; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-property">
      <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{title}</h2>
      {value !== undefined && <p className="mt-2 text-4xl font-semibold tabular-nums text-primary">{value}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Dashboard() {
  const d = Route.useLoaderData();
  const s = d.summary;
  const scopeName = d.scope === "all" ? "All Marketplaces" : (d.allMarkets.find((m) => m.slug === d.scope)?.name ?? "");
  return (
    <CommandShell title="Dashboard" markets={d.allMarkets} scope={d.scope}>
      <p className="mb-6 text-sm text-muted-foreground">Showing {scopeName}</p>
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        <Card title="Marketplace health" value={s.markets.length}>
          <ul className="grid gap-2 text-sm">
            {s.markets.map((m) => (
              <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <a href={`https://${m.hostname}/`} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-1 hover:text-primary">
                  <span className="truncate">{m.name}</span><ExternalLink className="size-3 shrink-0" aria-hidden />
                </a>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${m.status === "live" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{marketStatusLabel(m.status)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Listing inventory" value={s.inventory.total}>
          <Breakdown counts={s.inventory.byStatus} />
          <div className="my-3 border-t border-border" />
          <Breakdown counts={{ ...s.inventory.byCategory, Unclaimed: s.inventory.unclaimed, "Test inventory": s.inventory.testInventory }} />
        </Card>
        <Card title="Members & inquiries" value={s.members.total}>
          <Breakdown counts={s.members.byType} />
          <div className="my-3 border-t border-border" />
          <Breakdown counts={{ "Inquiries (all time)": s.inquiries.total, "Inquiries (30 days)": s.inquiries.last30Days }} />
        </Card>
        <Card title="Recent security activity">
          {d.events.length ? (
            <ul className="grid gap-2 text-sm">
              {d.events.map((e) => (
                <li key={e.id} className="flex justify-between gap-3"><span>{label(e.type)}</span>
                  <time className="shrink-0 text-muted-foreground" dateTime={e.at}>{new Date(e.at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}</time></li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">No security events recorded.</p>}
          <p className="mt-3 text-xs text-muted-foreground">Network-wide</p>
        </Card>
      </div>
    </CommandShell>
  );
}
