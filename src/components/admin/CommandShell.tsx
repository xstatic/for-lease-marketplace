import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Globe2, LayoutDashboard, Mail, Menu, PanelLeftClose, PanelLeftOpen, Settings2, X } from "lucide-react";
import { NAV_ITEMS, ALL_MARKETS } from "@/lib/dashboard-rules";
import { CommandAccountMenu } from "./CommandAccountMenu";

const ICONS = { "/admin": LayoutDashboard, "/admin/markets": Globe2, "/admin/network": Settings2, "/admin/email": Mail } as const;

type Props = {
  title: string;
  markets: { slug: string; name: string }[];
  scope: string;
  /** Overrides the default (stay on this page with ?market=). */
  onScopeChange?: (scope: string) => void;
  children: ReactNode;
};

export function CommandShell({ title, markets, scope, onScopeChange, children }: Props) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const navigate = useNavigate();
  const market = scope === ALL_MARKETS ? undefined : scope;
  const renderNav = (compact: boolean) => (
    <nav aria-label="Command Center" className="grid gap-1">
      {NAV_ITEMS.map((item) => {
        const Icon = ICONS[item.to];
        return (
          <Link key={item.to} to={item.to} search={market ? { market } : {}} onClick={() => setOpen(false)}
            activeOptions={{ exact: item.to !== "/admin/markets", includeSearch: false }}
            className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground ${compact ? "justify-center px-2" : ""}`}
            activeProps={{ className: "bg-accent text-accent-foreground" }}>
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className={compact ? "sr-only" : ""}>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
  return (
    <div className={`theme-command min-h-screen bg-background font-sans text-foreground lg:grid ${collapsed ? "lg:grid-cols-[4.5rem_minmax(0,1fr)]" : "lg:grid-cols-[15rem_minmax(0,1fr)]"}`}>
      <aside className="hidden border-r border-border bg-card px-4 py-6 lg:block">
        <div className={`flex items-center ${collapsed ? "justify-center" : "justify-between gap-2"}`}>
          <div className={collapsed ? "sr-only" : "min-w-0"}>
            <p className="px-3 text-sm font-semibold tracking-tight">For Lease <span className="text-primary">Manager</span></p>
            <p className="px-3 text-xs uppercase tracking-widest text-muted-foreground">Command Center</p>
          </div>
          <button type="button" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={`shrink-0 rounded-md p-2 text-muted-foreground ${collapsed ? "" : "mr-3"} hover:bg-muted hover:text-foreground`}
            onClick={() => setCollapsed((value) => !value)}>
            {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
          </button>
        </div>
        <div className="mt-8">{renderNav(collapsed)}</div>
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 bg-background/95 p-5 lg:hidden">
          <button type="button" aria-label="Close menu" className="mb-6 rounded-md p-2 hover:bg-muted" onClick={() => setOpen(false)}><X className="size-5" /></button>
          {renderNav(false)}
        </div>
      )}
      <div className="min-w-0">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-5 py-4 sm:flex sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" aria-label="Open menu" className="shrink-0 rounded-md p-2 hover:bg-muted lg:hidden" onClick={() => setOpen(true)}><Menu className="size-5" /></button>
            <h1 className="min-w-0 flex-1 truncate text-xl font-semibold tracking-tight">{title}</h1>
          </div>
          <label className="sr-only" htmlFor="market-context">Marketplace</label>
          <select id="market-context" value={scope}
            onChange={(e) => {
              const v = e.target.value;
              if (onScopeChange) { onScopeChange(v); return; }
              void navigate({ to: ".", search: v === ALL_MARKETS ? {} : { market: v }, replace: true });
            }}
            className="col-span-2 h-9 w-full rounded-md border border-input bg-card px-2 text-sm outline-hidden focus:ring-2 focus:ring-ring sm:col-auto sm:ml-auto sm:w-auto sm:max-w-[12rem] sm:shrink-0">
            <option value={ALL_MARKETS}>All Marketplaces</option>
            {markets.map((m) => <option key={m.slug} value={m.slug}>{m.name}</option>)}
          </select>
          <CommandAccountMenu />
        </header>
        <main className="px-5 py-6 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
