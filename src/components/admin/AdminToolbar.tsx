import { Link, useLocation, useNavigate, useParams } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Eye, LayoutGrid, Pencil, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { clearSessionCookie, signOutLocal, signOutNetwork } from "@/lib/account.functions";
import { notify } from "@/lib/notify";
import { adminNavHref } from "@/lib/session-recovery-rules";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "../ui/dropdown-menu";

export type ToolbarContext = {
  email: string;
  currentHost: string;
  marketName: string;
  markets: { name: string; hostname: string; status: string; badge: "switch" | "sign_in" }[];
  managementHost: string | null;
  clientId: string | null;
};

/** WordPress-inspired slim bar for verified Master Admins on regional sites. */
export function AdminToolbar({ context, onViewAsVisitor, onEdit }: {
  context: ToolbarContext; onViewAsVisitor: () => void; onEdit: (slug: string) => void;
}) {
  const { pathname } = useLocation();
  const params = useParams({ strict: false });
  const slug = pathname.startsWith("/l/") ? params["slug"] : undefined;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const localSignOut = useServerFn(signOutLocal), networkSignOut = useServerFn(signOutNetwork), clearCookie = useServerFn(clearSessionCookie);

  const signOut = async (network: boolean) => {
    try {
      if (network) await networkSignOut(); else await localSignOut();
      await supabase.auth.signOut({ scope: "local" });
      await clearCookie();
      queryClient.clear();
      notify.success(network ? "Signed out on every site." : "Signed out on this site.");
      await navigate({ to: "/account" });
    } catch {
      notify.error("Sign-out could not be completed. Please try again.");
    }
  };

  const item = "inline-flex h-full items-center gap-1.5 px-2 text-xs font-medium hover:bg-muted sm:px-3 focus-visible:outline-2 focus-visible:outline-ring";
  return (
    <div role="toolbar" aria-label="Master Admin toolbar" className="theme-command sticky top-0 z-40 flex h-10 max-w-full overflow-x-clip items-stretch border-b border-border bg-background text-foreground">
      {context.managementHost && (
        <a href={`https://${context.managementHost}/`} className={`${item} font-bold text-primary`} title="ForLeaseManager">FLM</a>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger className={`${item} min-w-0 shrink`}>
          <LayoutGrid className="hidden size-3.5 shrink-0 sm:block" />
          <span className="min-w-0 max-w-24 truncate sm:max-w-48">{context.marketName}</span>
          <ChevronDown className="size-3 shrink-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="theme-command w-max min-w-64 max-w-[calc(100vw-1rem)]">
          <DropdownMenuLabel>Switch marketplace</DropdownMenuLabel>
          {context.markets.map((m) => {
            const current = m.hostname === context.currentHost;
            return (
              <DropdownMenuItem key={m.hostname} asChild>
                {/* The destination opens, silently recovers its own session, or shows its own sign-in. */}
                <a href={current ? "/" : adminNavHref(m.hostname, context.clientId)} aria-current={current ? "page" : undefined} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 whitespace-nowrap">
                    <span className="inline-flex w-16 shrink-0 justify-center">
                      {current ? (
                        <Check className="size-3.5" aria-label="Current marketplace" />
                      ) : m.badge === "switch" ? (
                        <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white">SWITCH</span>
                      ) : (
                        <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white">SIGN IN</span>
                      )}
                    </span>
                    {m.name}
                  </span>
                  {m.status !== "live" && <span className="text-[10px] uppercase text-muted-foreground">{m.status}</span>}
                </a>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      {slug && (
        <button type="button" className={`${item} shrink-0 whitespace-nowrap`} onClick={() => onEdit(slug)}>
          <Pencil className="size-3.5" /> Edit Listing
        </button>
      )}
      <button type="button" className={`${item} shrink-0`} onClick={onViewAsVisitor} aria-label="View as Visitor">
        <Eye className="size-3.5" /> <span className="hidden sm:inline">View as Visitor</span>
      </button>
      <div className="ml-auto flex shrink-0">
        <DropdownMenu>
          <DropdownMenuTrigger className={item} aria-label="Admin account menu">
            <UserRound className="size-3.5" />
            <span className="hidden max-w-64 truncate md:inline">{context.email}</span>
            <ChevronDown className="size-3" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="theme-command w-max min-w-56 max-w-[calc(100vw-1rem)]">
            <DropdownMenuLabel className="break-all">{context.email}</DropdownMenuLabel>
            <DropdownMenuItem asChild><Link to="/account">Account</Link></DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void signOut(false)}>Sign out of this site</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void signOut(true)} className="text-destructive">Sign out network-wide</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
