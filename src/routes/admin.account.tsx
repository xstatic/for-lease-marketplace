import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getManagementAdminAccount } from "@/lib/management.functions";
import { clearSessionCookie, signOutLocal, signOutNetwork } from "@/lib/account.functions";
import { AdminSecurityPanel } from "@/components/AdminSecurityPanel";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/account")({
  loader: async () => {
    const account = await getManagementAdminAccount();
    if (!account) throw redirect({ to: "/", replace: true });
    return account;
  },
  head: () => ({
    meta: [
      { title: "Master Admin Security | For Lease Manager" },
      { name: "description", content: "Master Admin domain session and passkey security settings." },
      { property: "og:title", content: "Master Admin Security | For Lease Manager" },
      { property: "og:description", content: "Master Admin domain session and passkey security settings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminAccountPage,
});

function AdminAccountPage() {
  const initial = Route.useLoaderData();
  const [account, setAccount] = useState(initial);
  const [busy, setBusy] = useState(false);
  const loadAccount = useServerFn(getManagementAdminAccount);
  const localSignOut = useServerFn(signOutLocal);
  const networkSignOut = useServerFn(signOutNetwork);
  const clearCookie = useServerFn(clearSessionCookie);
  const navigate = useNavigate();

  const refresh = async () => {
    const next = await loadAccount();
    if (next) setAccount(next);
  };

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
    <main className="min-h-screen bg-secondary px-5 py-10 font-sans text-foreground">
      <div className="mx-auto max-w-2xl space-y-6">
        <header>
          <p className="text-sm font-medium text-muted-foreground">For Lease Manager</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Master Admin security</h1>
          <p className="mt-3 text-sm text-muted-foreground">Signed in as {account.email}. This is an independent session on {account.hostname}.</p>
        </header>
        <AdminSecurityPanel hostname={account.hostname} passkeys={account.passkeys} onChanged={refresh} />
        <section className="rounded-lg border border-border bg-card p-5">
          <h2 className="font-semibold">Domain sessions</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Valid sessions remain active across restarts and expire after 30 days without an authenticated visit. Network sign-out immediately revokes every domain session and protected data access.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button type="button" variant="outline" disabled={busy} onClick={() => void signOut(false)}>Sign out on this domain</Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={() => void signOut(true)}>Sign out network-wide</Button>
          </div>
        </section>
      </div>
    </main>
  );
}
