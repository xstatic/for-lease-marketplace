import { Link, useLocation, useNavigate, useParams } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Eye, LayoutGrid, Pencil, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { clearSessionCookie, signOutLocal, signOutNetwork } from "@/lib/account.functions";
import { notify } from "@/lib/notify";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "../ui/dropdown-menu";

export type ToolbarContext = {
  email: string;
  currentHost: string;
  marketName: string;
  markets: { name: string; hostname: string; status: string }[];
  managementHost: string | null;
};

/** WordPress-inspired slim bar for verified Master Admins on regional sites. */
export function AdminToolbar({ context, onViewAsVisitor, onEdit }: {
  context: ToolbarContext; onViewAsVisitor: () => void; onEdit: (slug: string) => void;
}) {
  const { pathname } = useLocation();
  const params = useParams({ strict: false });
  const slug = pathname.startsWith("/l/") ? params.slug : undefined;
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

  const item = "inline-flex h-full items-center gap-1.5 px-3 text-xs font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring";
  return (
    <div role="toolbar" aria-label="Master Admin toolbar" className="theme-command sticky top-0 z-40 flex h-10 items-stretch border-b border-border bg-background text-foreground">
      {context.managementHost && (
        <a href={`https://${context.managementHost}/`} className={`${item} font-bold text-primary`} title="ForLeaseManager">FLM</a>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger className={item}>
          <LayoutGrid className="size-3.5" />
          <span className="max-w-40 truncate">{context.marketName}</span>
          <ChevronDown className="size-3" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>Switch marketplace</DropdownMenuLabel>
          {context.markets.map((m) => (
            <DropdownMenuItem key={m.hostname} asChild>
              <a href={`https://${m.hostname}/`} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  {m.hostname === context.currentHost ? <Check className="size-3.5" /> : <span className="size-3.5" />}
                  {m.name}
                </span>
                {m.status !== "live" && <span className="text-[10px] uppercase text-muted-foreground">{m.status}</span>}
              </a>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {slug && (
        <button type="button" className={item} onClick={() => onEdit(slug)}>
          <Pencil className="size-3.5" /> Edit Listing
        </button>
      )}
      {!slug && (pathname === "/" || pathname === "/search") && (
        <span className="hidden items-center px-3 text-xs text-muted-foreground sm:inline-flex">Use Edit on any listing card</span>
      )}
      <button type="button" className={item} onClick={onViewAsVisitor}>
        <Eye className="size-3.5" /> <span className="hidden sm:inline">View as Visitor</span>
      </button>
      <div className="ml-auto flex">
        <DropdownMenu>
          <DropdownMenuTrigger className={item} aria-label="Admin account menu">
            <UserRound className="size-3.5" />
            <span className="hidden max-w-48 truncate md:inline">{context.email}</span>
            <ChevronDown className="size-3" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="truncate">{context.email}</DropdownMenuLabel>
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
