import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireDomainSession, requireMasterAdmin } from "./domain-session.server";

const email = z.string().trim().email().max(254);
const jsonResponse = z.record(z.string(), z.unknown());

export const beginPasskeySignIn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ email }).parse(d))
  .handler(async ({ data }) => {
    const { beginAuthentication } = await import("./passkey.server");
    return beginAuthentication(getRequest().url, data.email);
  });

export const completePasskeySignIn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ challengeId: z.string().uuid(), response: jsonResponse }).parse(d))
  .handler(async ({ data }) => {
    const { finishAuthentication } = await import("./passkey.server");
    return finishAuthentication(getRequest().url, data.challengeId, data.response as never);
  });

const securityInput = z.object({
  action: z.enum(["passkey_enroll", "passkey_remove"]),
  resourceId: z.string().uuid().optional(),
});

export const requestPasskeySecurityCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireDomainSession, requireMasterAdmin])
  .inputValidator((d) => securityInput.parse(d))
  .handler(async ({ context, data }) => {
    const { requestSecurityCode } = await import("./passkey.server");
    return requestSecurityCode(context.domainSession, data.action, data.resourceId);
  });

export const verifyPasskeySecurityCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireDomainSession, requireMasterAdmin])
  .inputValidator((d) => z.object({ challengeId: z.string().uuid(), code: z.string().regex(/^\d{6}$/) }).parse(d))
  .handler(async ({ context, data }) => {
    const { verifySecurityCode } = await import("./passkey.server");
    return verifySecurityCode(context.domainSession, data.challengeId, data.code);
  });

export const beginPasskeyEnrollment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireDomainSession, requireMasterAdmin])
  .inputValidator((d) => z.object({ grantId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { beginRegistration } = await import("./passkey.server");
    return beginRegistration(context.domainSession, data.grantId);
  });

export const completePasskeyEnrollment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireDomainSession, requireMasterAdmin])
  .inputValidator((d) => z.object({ challengeId: z.string().uuid(), deviceName: z.string().trim().min(1).max(60), response: jsonResponse }).parse(d))
  .handler(async ({ context, data }) => {
    const { finishRegistration } = await import("./passkey.server");
    return finishRegistration(context.domainSession, getRequest().url, data.challengeId, data.deviceName, data.response as never);
  });

export const removeAdminPasskey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireDomainSession, requireMasterAdmin])
  .inputValidator((d) => z.object({ grantId: z.string().uuid(), passkeyId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { removePasskey } = await import("./passkey.server");
    return removePasskey(context.domainSession, data.grantId, data.passkeyId);
  });
