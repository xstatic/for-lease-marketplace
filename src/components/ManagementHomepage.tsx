import { useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { signInManagement, type ManagementHomepageData } from "@/lib/management.functions";
import { requestPasswordReset } from "@/lib/account.functions";
import { MarketLogo } from "./MarketLogo";
import { Button } from "./ui/button";

const input = "mt-2 h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-hidden focus:ring-2 focus:ring-ring";

export function ManagementHomepage({ data }: { data: ManagementHomepageData }) {
  const [mode, setMode] = useState<"signin" | "reset">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const signIn = useServerFn(signInManagement);
  const reset = useServerFn(requestPasswordReset);
  const navigate = useNavigate();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      if (mode === "reset") {
        const result = await reset({ data: { email } });
        toast.success(result.message);
        setMode("signin");
        return;
      }
      const result = await signIn({ data: { email, password } });
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      // Persistent session: kept across browser restarts, expires after 30 days without activity.
      await supabase.auth.setSession({
        access_token: result.session.accessToken,
        refresh_token: result.session.refreshToken,
      });
      await navigate({ to: "/admin/account", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Request could not be completed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="theme-command min-h-screen bg-background px-5 py-10 font-sans text-foreground sm:py-14">
      <div className="mx-auto max-w-6xl">
        <header className="text-center">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">For Lease Manager</h1>
        </header>

        <section aria-labelledby="admin-login" className="mx-auto mt-8 max-w-md rounded-2xl border border-border bg-card p-6 shadow-property sm:p-8">
          <h2 id="admin-login" className="text-lg font-semibold">{mode === "signin" ? "Sign In" : "Reset password"}</h2>
          <form className="mt-6 grid gap-4" onSubmit={submit}>
            <label className="text-sm font-medium">Email
              <input className={input} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </label>
            {mode === "signin" && (
              <label className="text-sm font-medium">Password
                <input className={input} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required />
              </label>
            )}
            <Button type="submit" size="lg" disabled={busy}>
              {busy ? "Please wait…" : mode === "signin" ? "Sign In" : "Send reset email"}
            </Button>
          </form>
          <button type="button" className="mt-4 block w-full text-center text-sm font-medium text-primary hover:underline"
            onClick={() => setMode(mode === "signin" ? "reset" : "signin")}>
            {mode === "signin" ? "Forgot password?" : "Back to Sign In"}
          </button>
        </section>

        <section aria-labelledby="market-directory" className="mt-14 text-center">
          <div className="mb-5">
            <h2 id="market-directory" className="text-xl font-semibold">Regional marketplaces</h2>
            <p className="mt-1 text-sm text-muted-foreground">Live marketplaces and markets coming soon.</p>
          </div>
          <div className="flex flex-wrap justify-center gap-5">
            {data.directory.map((market) => {
              const live = market.status === "live";
              const content = <>
                <div className={`flex justify-center ${live ? "text-foreground" : "text-muted-foreground grayscale"}`}>
                  <MarketLogo compact domainLabel={new URL(`https://${market.hostname}`).hostname.replace(/^www\./, "")} shortName={market.name.replace(/ For Lease$/, "")} />
                </div>
                <p className="mt-5 text-sm font-medium">{market.hostname}</p>
                {market.coverage.length > 0 && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{market.coverage.join(" · ")}</p>}
                <div className="mt-5 flex items-center justify-center gap-2 border-t border-border pt-4 text-xs font-semibold">
                  <span className={live ? "text-primary" : ""}>{live ? "Live marketplace" : "New Market Coming Soon!"}</span>
                  {live && <ArrowUpRight className="size-4 text-primary" aria-hidden />}
                </div>
              </>;
              const classes = `block w-full rounded-2xl border p-6 text-center sm:w-[calc(50%-0.625rem)] lg:w-[calc(33.333%-0.834rem)] ${live ? "border-border bg-card shadow-property transition-transform hover:-translate-y-0.5 hover:border-primary focus:outline-hidden focus:ring-2 focus:ring-ring" : "border-border bg-muted text-muted-foreground"}`;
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
