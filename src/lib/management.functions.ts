import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";

export const getManagementHomepage = createServerFn({ method: "GET" }).handler(async () => {
  const { managementHomepage } = await import("./management.server");
  return managementHomepage(getRequest());
});

export const signInManagement = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    email: z.string().trim().email().max(254), password: z.string().min(8).max(128),
    mfaGrantId: z.string().uuid().optional(),
  }).parse(d))
  .handler(async ({ data }) => {
    const { signInManagement } = await import("./management.server");
    const result = await signInManagement(getRequest().url, data.email, data.password, data.mfaGrantId);
    if ("session" in result && result.session) {
      const { setSessionCookie } = await import("./session-cookie.server");
      setSessionCookie(result.session.accessToken);
    }
    return result;
  });

export const getManagementAdminAccount = createServerFn({ method: "GET" }).handler(async () => {
  const { managementAdminAccount } = await import("./management.server");
  return managementAdminAccount(getRequest());
});

export type ManagementHomepageData = NonNullable<Awaited<ReturnType<typeof getManagementHomepage>>>;
