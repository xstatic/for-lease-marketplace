import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getManagementAdminAccount } from "@/lib/management.functions";
import { clearSessionCookie, signOutLocal, signOutNetwork } from "@/lib/account.functions";
import { Button } from "@/components/ui/button";
import { CommandShell } from "@/components/admin/CommandShell";
import { resolveScope } from "@/lib/dashboard-rules";

export const Route = createFileRoute("/admin/account")({
  validateSearch: (s: Record<string, unknown>): { market?: string } =>
    typeof s["market"] === "string" && s["market"] ? { market: s["market"] } : {},
  loader: async () => {
    const account = await getManagementAdminAccount();
    if (!account) throw redirect({ to: "/", replace: true });
    return account;
  },
  head: () => ({
    meta: [
      { title: "My Account | For Lease Manager" },
      { name: "description", content: "Master Admin account and domain session settings." },
      { property: "og:title", content: "My Account | For Lease Manager" },
      { property: "og:description", content: "Master Admin account and domain session settings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminAccountPage,
});

function AdminAccountPage() {
  const initial = Route.useLoaderData();
  const account = initial;
  const [busy, setBusy] = useState(false);
  const localSignOut = useServerFn(signOutLocal);
  const networkSignOut = useServerFn(signOutNetwork);
  const clearCookie = useServerFn(clearSessionCookie);
  const navigate = useNavigate();
  const { market } = Route.useSearch();
  const scope = resolveScope(market, account.markets.map((m) => ({ ...m, id: m.slug, hostname: "", status: "" })));

  const signOut = async (network: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      if (network) await networkSignOut(); else await localSignOut();
      await supabase.auth.signOut({ scope: "local" });
      await clearCookie();
      await navigate({ to: "/", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Sign-out could not be completed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <CommandShell title="My Account" markets={account.markets} scope={scope}>
      <div className="max-w-2xl space-y-6">
        <header>
          <p className=" text-sm text-muted-foreground">Signed in as {account.email}. This is an independent session on {account.hostname}.</p>
        </header>
        <section className="rounded-lg border border-border bg-card p-5">
          <h2 className="font-semibold">Domain sessions</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Valid sessions remain active across restarts and expire after 30 days without an authenticated visit. Network sign-out immediately revokes every domain session and protected data access.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button type="button" variant="outline" disabled={busy} onClick={() => void signOut(false)}>Sign out on this domain</Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={() => void signOut(true)}>Sign out network-wide</Button>
          </div>
        </section>
      </div>
    </CommandShell>
  );
}
