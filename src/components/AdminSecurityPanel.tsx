import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { KeyRound, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  beginPasskeyEnrollment, completePasskeyEnrollment, removeAdminPasskey,
  requestPasskeySecurityCode, verifyPasskeySecurityCode,
} from "@/lib/passkey.functions";
import { Button } from "./ui/button";

type Passkey = { id: string; device_name: string; created_at: string; last_used_at: string | null };
type Pending = { action: "passkey_enroll" | "passkey_remove"; passkeyId?: string; challengeId: string };

export function AdminSecurityPanel({ hostname, passkeys, onChanged }: { hostname: string; passkeys: Passkey[]; onChanged: () => Promise<void> }) {
  const requestCode = useServerFn(requestPasskeySecurityCode);
  const verifyCode = useServerFn(verifyPasskeySecurityCode);
  const beginEnrollment = useServerFn(beginPasskeyEnrollment);
  const completeEnrollment = useServerFn(completePasskeyEnrollment);
  const removePasskey = useServerFn(removeAdminPasskey);
  const [pending, setPending] = useState<Pending | null>(null);
  const [code, setCode] = useState("");
  const [deviceName, setDeviceName] = useState("This device");
  const [busy, setBusy] = useState(false);

  const request = async (action: Pending["action"], passkeyId?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await requestCode({ data: { action, ...(passkeyId ? { resourceId: passkeyId } : {}) } });
      setPending({ action, ...(passkeyId ? { passkeyId } : {}), challengeId: result.challengeId });
      setCode("");
      toast.success(result.message);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Security verification could not be started");
    } finally {
      setBusy(false);
    }
  };

  const verifyAndRun = async (event: FormEvent) => {
    event.preventDefault();
    if (!pending || busy) return;
    setBusy(true);
    try {
      const { grantId } = await verifyCode({ data: { challengeId: pending.challengeId, code } });
      if (pending.action === "passkey_remove" && pending.passkeyId) {
        const result = await removePasskey({ data: { grantId, passkeyId: pending.passkeyId } });
        if (result.notificationSent) toast.success("Passkey removed.");
        else toast.warning("Passkey removed, but its security notification email could not be sent.");
      } else {
        const started = await beginEnrollment({ data: { grantId } });
        const { startRegistration } = await import("@simplewebauthn/browser");
        const response = await startRegistration({ optionsJSON: JSON.parse(started.options) });
        const result = await completeEnrollment({ data: { challengeId: started.challengeId, deviceName, response } });
        if (result.notificationSent) toast.success("Passkey added. It will be required the next time you sign in on this domain.");
        else toast.warning("Passkey added, but its security notification email could not be sent.");
      }
      setPending(null);
      await onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The security operation could not be completed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-lg border border-border bg-card p-5" aria-labelledby="passkey-heading">
      <div className="flex items-start gap-3">
        <KeyRound className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div>
          <h2 id="passkey-heading" className="font-semibold">Passkey sign-in</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Optional Touch ID or device passkey protection for {hostname}. Once added, a passkey is required on new sign-ins to this domain.</p>
        </div>
      </div>
      <div className="mt-5 space-y-3">
        {passkeys.length === 0 ? <p className="text-sm text-muted-foreground">No passkey is registered on this domain.</p> : passkeys.map((passkey) => (
          <div key={passkey.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3">
            <div>
              <p className="text-sm font-medium">{passkey.device_name}</p>
              <p className="mt-1 text-xs text-muted-foreground">Added {new Date(passkey.created_at).toLocaleDateString("en-US")}</p>
            </div>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void request("passkey_remove", passkey.id)}><Trash2 /> Remove</Button>
          </div>
        ))}
      </div>
      {pending ? (
        <form className="mt-5 grid gap-3 border-t border-border pt-5" onSubmit={verifyAndRun}>
          <h3 className="font-medium">Additional security required</h3>
          <p className="text-sm text-muted-foreground">Enter the six-digit code sent to your verified account email. It expires in five minutes.</p>
          {pending.action === "passkey_enroll" && <label className="text-sm font-medium">Passkey name
            <input className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" value={deviceName} onChange={(e) => setDeviceName(e.target.value)} maxLength={60} required />
          </label>}
          <label className="text-sm font-medium">Six-digit code
            <input className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 tracking-widest" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} required />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>{busy ? "Verifying…" : pending.action === "passkey_enroll" ? "Verify and add passkey" : "Verify and remove passkey"}</Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setPending(null)}>Cancel</Button>
          </div>
        </form>
      ) : <Button className="mt-5" type="button" variant="outline" disabled={busy} onClick={() => void request("passkey_enroll")}>Add a passkey</Button>}
    </section>
  );
}
