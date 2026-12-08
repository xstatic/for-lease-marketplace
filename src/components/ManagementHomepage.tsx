import { useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUpRight, LockKeyhole } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { signInManagement, type ManagementHomepageData } from "@/lib/management.functions";
import { usePasskeySignIn } from "@/hooks/use-passkey-sign-in";
import { MarketLogo } from "./MarketLogo";
import { Button } from "./ui/button";

const input = "mt-2 h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring";

export function ManagementHomepage({ data }: { data: ManagementHomepageData }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const signIn = useServerFn(signInManagement);
  const passkeySignIn = usePasskeySignIn();
  const navigate = useNavigate();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const mfa = await passkeySignIn(email);
      const result = await signIn({ data: { email, password, ...mfa } });
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      await supabase.auth.setSession({
        access_token: result.session.accessToken,
        refresh_token: result.session.refreshToken,
      });
      await navigate({ to: "/admin/account", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Sign-in could not be completed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-secondary px-5 py-10 font-sans text-foreground sm:py-14">
      <div className="mx-auto max-w-6xl">
        <header className="text-center">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">For Lease Manager</h1>
          <p className="mt-3 text-sm text-muted-foreground">Network administration for authorized Master Admins.</p>
        </header>

        <section aria-labelledby="admin-login" className="mx-auto mt-8 max-w-md rounded-lg border border-border bg-card p-6 shadow-property sm:p-8">
          <div className="flex items-center gap-3">
            <LockKeyhole className="size-5 text-primary" aria-hidden />
            <h2 id="admin-login" className="text-lg font-semibold">Master Admin sign in</h2>
          </div>
          <form className="mt-6 grid gap-4" onSubmit={submit}>
            <label className="text-sm font-medium">Email
              <input className={input} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </label>
            <label className="text-sm font-medium">Password
              <input className={input} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required />
            </label>
            <Button type="submit" size="lg" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
          </form>
          <p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground">Public registration is not available on this management domain.</p>
        </section>

        <section aria-labelledby="market-directory" className="mt-14">
          <div className="mb-5">
            <h2 id="market-directory" className="text-xl font-semibold">Regional marketplaces</h2>
            <p className="mt-1 text-sm text-muted-foreground">Live marketplaces and markets coming soon.</p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.directory.map((market) => {
              const live = market.status === "live";
              const content = <>
                <div className={live ? "text-foreground" : "text-muted-foreground grayscale"}>
                  <MarketLogo compact domainLabel={new URL(`https://${market.hostname}`).hostname.replace(/^www\./, "")} shortName={market.name.replace(/ For Lease$/, "")} />
                </div>
                <p className="mt-5 text-sm font-medium">{market.hostname}</p>
                {market.coverage.length > 0 && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{market.coverage.join(" · ")}</p>}
                <div className="mt-5 flex items-center justify-between border-t border-border pt-4 text-xs font-semibold">
                  <span>{live ? "Live marketplace" : "New Market Coming Soon!"}</span>
                  {live && <ArrowUpRight className="size-4 text-primary" aria-hidden />}
                </div>
              </>;
              const classes = `block rounded-lg border border-border p-6 ${live ? "bg-card shadow-property transition-transform hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-ring" : "bg-muted text-muted-foreground"}`;
              return live
                ? <a key={market.id} href={`https://${market.hostname}/`} className={classes} aria-label={`Visit ${market.name}`}>{content}</a>
                : <div key={market.id} className={classes} aria-label={`${market.name}: New Market Coming Soon!`}>{content}</div>;
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
