import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { LayoutDashboard, Menu, ShieldCheck, X } from "lucide-react";
import { NAV_ITEMS, ALL_MARKETS } from "@/lib/dashboard-rules";

const ICONS = { "/admin": LayoutDashboard, "/admin/account": ShieldCheck } as const;

type Props = {
  title: string;
  markets: { slug: string; name: string }[];
  scope: string;
  children: ReactNode;
};

export function CommandShell({ title, markets, scope, children }: Props) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const market = scope === ALL_MARKETS ? undefined : scope;
  const nav = (
    <nav aria-label="Command Center" className="grid gap-1">
      {NAV_ITEMS.map((item) => {
        const Icon = ICONS[item.to];
        return (
          <Link key={item.to} to={item.to} search={market ? { market } : {}} onClick={() => setOpen(false)}
            activeOptions={{ exact: true, includeSearch: false }}
            className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
            activeProps={{ className: "bg-accent text-accent-foreground" }}>
            <Icon className="size-4 shrink-0" aria-hidden />{item.label}
          </Link>
        );
      })}
    </nav>
  );
  return (
    <div className="theme-command min-h-screen bg-background font-sans text-foreground lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="hidden border-r border-border bg-card px-4 py-6 lg:block">
        <p className="px-3 text-sm font-semibold tracking-tight">For Lease <span className="text-primary">Manager</span></p>
        <p className="px-3 text-xs uppercase tracking-widest text-muted-foreground">Command Center</p>
        <div className="mt-8">{nav}</div>
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 bg-background/95 p-5 lg:hidden">
          <button type="button" aria-label="Close menu" className="mb-6 rounded-md p-2 hover:bg-muted" onClick={() => setOpen(false)}><X className="size-5" /></button>
          {nav}
        </div>
      )}
      <div className="min-w-0">
        <header className="flex items-center gap-3 border-b border-border px-5 py-4 sm:px-8">
          <button type="button" aria-label="Open menu" className="rounded-md p-2 hover:bg-muted lg:hidden" onClick={() => setOpen(true)}><Menu className="size-5" /></button>
          <h1 className="min-w-0 flex-1 truncate text-xl font-semibold tracking-tight">{title}</h1>
          <label className="sr-only" htmlFor="market-context">Marketplace</label>
          <select id="market-context" value={scope}
            onChange={(e) => {
              const v = e.target.value;
              void navigate({ to: ".", search: v === ALL_MARKETS ? {} : { market: v }, replace: true });
            }}
            className="h-9 max-w-[12rem] shrink-0 rounded-md border border-input bg-card px-2 text-sm outline-hidden focus:ring-2 focus:ring-ring">
            <option value={ALL_MARKETS}>All Marketplaces</option>
            {markets.map((m) => <option key={m.slug} value={m.slug}>{m.name}</option>)}
          </select>
        </header>
        <main className="px-5 py-6 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
