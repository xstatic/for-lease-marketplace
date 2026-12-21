import { createServerFn } from "@tanstack/react-start";
import { accountPreferencesInput, parseSubscriptionInput, safeSubscription } from "./subscription-input";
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
  .inputValidator((d) => parseSubscriptionInput(accountPreferencesInput, d))
  .handler(async ({ context, data }) => {
    const { saveAccountPreferences } = await import("./subscription.server");
    return safeSubscription("Account email preferences", () => saveAccountPreferences(context.userId, data.marketIds, data.statewide));
  });
