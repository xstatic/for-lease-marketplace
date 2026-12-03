import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  accountStatus, consumeAction, requestJoin, requestRecovery, requestSignup, sessionIdOf, signInOnMarket,
} from "./account.server";

const creds = z.object({ email: z.string().trim().email().max(254), password: z.string().min(8).max(128) });

export const signIn = createServerFn({ method: "POST" })
  .inputValidator((d) => creds.parse(d))
  .handler(({ data }) => signInOnMarket(getRequest().url, data.email, data.password));

export const signUp = createServerFn({ method: "POST" })
  .inputValidator((d) => creds.parse(d))
  .handler(({ data }) => requestSignup(getRequest().url, data.email, data.password));

export const requestPasswordReset = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ email: z.string().trim().email().max(254) }).parse(d))
  .handler(({ data }) => requestRecovery(getRequest().url, data.email));

export const confirmLink = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ actionId: z.string().uuid(), newPassword: z.string().min(8).max(128).optional() }).parse(d))
  .handler(({ data }) => consumeAction(getRequest().url, data.actionId, data.newPassword));

const bearerSessionId = () => sessionIdOf((getRequest().headers.get("authorization") ?? "").replace("Bearer ", ""));

export const joinMarket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => requestJoin(getRequest().url, context.userId, bearerSessionId()));

export const getAccountStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => accountStatus(getRequest().url, context.userId, bearerSessionId()));
