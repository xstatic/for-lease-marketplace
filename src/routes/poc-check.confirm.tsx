import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { confirmLink } from "@/lib/account.functions";

export const Route = createFileRoute("/poc-check/confirm")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>) => ({ a: typeof s["a"] === "string" ? s["a"] : "" }),
  head: () => ({ meta: [{ title: "Marketplace POC Link Confirmation" }, { name: "description", content: "Regional email-link confirmation diagnostics." }, { property: "og:title", content: "Marketplace POC Link Confirmation" }, { property: "og:description", content: "Regional email-link confirmation diagnostics." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Confirm,
});

function Confirm() {
  const { a } = Route.useSearch();
  const confirm = useServerFn(confirmLink);
  const [msg, setMsg] = useState(""), [needsPassword, setNeedsPassword] = useState(false), [pw, setPw] = useState("");

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    try {
      const r = await confirm({ data: { actionId: a, newPassword: needsPassword ? pw : undefined } });
      if ("needsPassword" in r && r.needsPassword) { setNeedsPassword(true); setMsg("Choose a new password."); return; }
      if ("session" in r && r.session) {
        await supabase.auth.setSession({ access_token: r.session.accessToken, refresh_token: r.session.refreshToken });
        setMsg("Done. You're signed in on this market."); setNeedsPassword(false); return;
      }
      setMsg(("message" in r && r.message) || "Done.");
    } catch { setMsg("This link isn't valid."); }
  };

  return (
    <main className="min-h-screen bg-background px-6 py-10 text-foreground">
      <div className="mx-auto max-w-md space-y-4">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Phase 0 POC · confirm link</p>
        {msg && <p role="status" data-poc="message" className="text-sm">{msg}</p>}
        {needsPassword ? (
          <form className="grid gap-3" onSubmit={submit}>
            <label className="grid gap-1 text-sm">New password<input className="rounded border border-border px-3 py-2" type="password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} required /></label>
            <button className="rounded bg-primary px-4 py-2 text-primary-foreground" type="submit">Save password</button>
          </form>
        ) : !msg && (
          <button className="rounded bg-primary px-4 py-2 text-primary-foreground" onClick={() => void submit()}>Confirm</button>
        )}
        <a className="text-sm underline" href="/poc-check/account">Go to account test page</a>
      </div>
    </main>
  );
}
