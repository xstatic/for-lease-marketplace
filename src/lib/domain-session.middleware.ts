import { createMiddleware } from "@tanstack/react-start";

/** Client-safe middleware wrappers; server-only session code is loaded inside the stripped server callbacks. */
export const requireMasterAdmin = createMiddleware({ type: "function" }).server(async ({ next, context }) => {
  const { userId } = context as unknown as { userId?: string };
  const { isMasterAdmin } = await import("./domain-session.server");
  if (!userId || !(await isMasterAdmin(userId))) throw new Error("Forbidden");
  return next();
});

/** Add after requireSupabaseAuth on private server functions. */
export const requireDomainSession = createMiddleware({ type: "function" }).server(async ({ next, context }) => {
  const { getRequest } = await import("@tanstack/react-start/server");
  const request = getRequest();
  const { userId } = context as unknown as { userId?: string };
  if (!userId) throw new Error("Unauthorized: authenticated user context is required");
  const token = (request.headers.get("authorization") ?? "").replace("Bearer ", "");
  const { requireActiveDomainSession, sessionIdFromAccessToken } = await import("./domain-session.server");
  const session = await requireActiveDomainSession(request, userId, sessionIdFromAccessToken(token));
  return next({ context: { domainSession: session } });
});
