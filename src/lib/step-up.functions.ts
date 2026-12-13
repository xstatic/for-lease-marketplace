import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireDomainSession, requireMasterAdmin } from "./domain-session.middleware";
import { STEP_UP_ACTIONS } from "./step-up-rules";

const securityInput = z.object({ action: z.enum(STEP_UP_ACTIONS), resourceId: z.string().uuid().optional() });

export const requestSecurityCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireDomainSession, requireMasterAdmin])
  .inputValidator((d) => securityInput.parse(d))
  .handler(async ({ context, data }) => {
    const { requestSecurityCode: send } = await import("./step-up.server");
    return send(context.domainSession, data.action, data.resourceId);
  });

export const verifySecurityCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireDomainSession, requireMasterAdmin])
  .inputValidator((d) => z.object({ challengeId: z.string().uuid(), code: z.string().regex(/^\d{6}$/) }).parse(d))
  .handler(async ({ context, data }) => {
    const { verifySecurityCode: verify } = await import("./step-up.server");
    return verify(context.domainSession, data.challengeId, data.code);
  });
