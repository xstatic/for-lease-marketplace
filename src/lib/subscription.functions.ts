import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireDomainSession } from "./domain-session.middleware";

export const getAccountEmailPreferences = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireDomainSession])
  .handler(async ({ context }) => {
    const { accountPreferences } = await import("./subscription.server");
    return accountPreferences(context.userId);
  });

export const saveAccountEmailPreferences = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireDomainSession])
  .inputValidator((d) => z.object({ marketIds: z.array(z.string().uuid()).max(100), statewide: z.boolean() }).parse(d))
  .handler(async ({ context, data }) => {
    const { saveAccountPreferences } = await import("./subscription.server");
    return saveAccountPreferences(context.userId, data.marketIds, data.statewide);
  });
