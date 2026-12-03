import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { hostnameFromUrl, resolveMarketByHostname, type ResolvedMarket } from "./market.server";

export type MarketProbe = {
  hostname: string;
  market: ResolvedMarket | null;
  requestId: string;
  renderedAt: string;
};

export const getMarketProbe = createServerFn({ method: "GET" }).handler(
  async (): Promise<MarketProbe> => {
    const hostname = hostnameFromUrl(getRequest().url);
    const market = await resolveMarketByHostname(hostname);
    return {
      hostname,
      market,
      requestId: crypto.randomUUID(),
      renderedAt: new Date().toISOString(),
    };
  },
);
