import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, UserRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getManagementAdminAccount } from "@/lib/management.functions";
import { clearSessionCookie, signOutLocal, signOutNetwork } from "@/lib/account.functions";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export function CommandAccountMenu() {
  const loadAccount = useServerFn(getManagementAdminAccount);
  const { data: account } = useQuery({ queryKey: ["command-account"], queryFn: () => loadAccount(), staleTime: 60_000 });
  const [busy, setBusy] = useState(false);
  const localSignOut = useServerFn(signOutLocal), networkSignOut = useServerFn(signOutNetwork), clearCookie = useServerFn(clearSessionCookie);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const signOut = async (network: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      if (network) await networkSignOut(); else await localSignOut();
      await supabase.auth.signOut({ scope: "local" });
      await clearCookie(); queryClient.clear();
      await navigate({ to: "/", replace: true });
    } catch { toast.error("Sign-out could not be completed"); }
    finally { setBusy(false); }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="Master Admin account menu" className="flex h-9 shrink-0 items-center gap-1 rounded-md px-1.5 hover:bg-muted">
        <Avatar className="size-7"><AvatarFallback><UserRound className="size-4" /></AvatarFallback></Avatar>
        <ChevronDown className="size-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="theme-command w-64">
        <DropdownMenuLabel className="grid gap-1"><span>Master Admin</span><span className="break-all text-xs font-normal text-muted-foreground">{account?.email ?? "Loading account…"}</span></DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild><Link to="/admin" search={{}}>Dashboard</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link to="/admin/account" search={{}}>My Account</Link></DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={busy} onSelect={() => void signOut(false)}>Sign Out</DropdownMenuItem>
        <DropdownMenuItem disabled={busy} onSelect={() => void signOut(true)} className="text-destructive">Sign Out Network-Wide</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
