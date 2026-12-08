import { useServerFn } from "@tanstack/react-start";
import { beginPasskeySignIn, completePasskeySignIn } from "@/lib/passkey.functions";

/** Browser ceremony runs only after user activation; no browser APIs are touched during SSR. */
export function usePasskeySignIn() {
  const begin = useServerFn(beginPasskeySignIn);
  const complete = useServerFn(completePasskeySignIn);
  return async (email: string): Promise<{ mfaGrantId?: string }> => {
    const started = await begin({ data: { email } });
    if (!started.mfaRequired) return {};
    const { startAuthentication } = await import("@simplewebauthn/browser");
    const response = await startAuthentication({ optionsJSON: JSON.parse(started.options) });
    return complete({ data: { challengeId: started.challengeId, response } });
  };
}
