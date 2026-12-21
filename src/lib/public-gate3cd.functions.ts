import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { comingSoonSubscriptionInput, flifSubscriptionInput, parseSubscriptionInput, safeSubscription } from "./subscription-input";

export const getComingSoonPage = createServerFn({ method: "GET" }).handler(async () => {
  const { comingSoonPage } = await import("./public-gate3cd.server");
  return comingSoonPage(getRequest());
});

export const getFlifHomepage = createServerFn({ method: "GET" }).handler(async () => {
  const { flifHomepage } = await import("./public-gate3cd.server");
  return flifHomepage(getRequest());
});

export const subscribeComingSoon = createServerFn({ method: "POST" })
  .inputValidator((d) => parseSubscriptionInput(comingSoonSubscriptionInput, d))
  .handler(async ({ data }) => {
    const { comingSoonSubscription } = await import("./subscription.server");
    const url = getRequest().url;
    return safeSubscription("Coming Soon subscription", () => comingSoonSubscription(url, data.email));
  });

export const subscribeFlif = createServerFn({ method: "POST" })
  .inputValidator((d) => parseSubscriptionInput(flifSubscriptionInput, d))
  .handler(async ({ data }) => {
    const { flifSubscription } = await import("./subscription.server");
    const url = getRequest().url;
    return safeSubscription("FLIF subscription", () => flifSubscription(url, data.email, data.marketIds, data.statewide));
  });
