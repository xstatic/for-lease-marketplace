import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";

export const getComingSoonPage = createServerFn({ method: "GET" }).handler(async () => {
  const { comingSoonPage } = await import("./public-gate3cd.server");
  return comingSoonPage(getRequest());
});

export const getFlifHomepage = createServerFn({ method: "GET" }).handler(async () => {
  const { flifHomepage } = await import("./public-gate3cd.server");
  return flifHomepage(getRequest());
});

export const subscribeComingSoon = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ email: z.string().trim().email().max(254) }).parse(d))
  .handler(async ({ data }) => {
    const { comingSoonSubscription } = await import("./subscription.server");
    return comingSoonSubscription(getRequest().url, data.email);
  });

export const subscribeFlif = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    email: z.string().trim().email().max(254),
    marketIds: z.array(z.string().uuid()).max(100),
    statewide: z.boolean(),
  }).parse(d))
  .handler(async ({ data }) => {
    const { flifSubscription } = await import("./subscription.server");
    return flifSubscription(getRequest().url, data.email, data.marketIds, data.statewide);
  });
