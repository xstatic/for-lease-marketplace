import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { hostnameFromUrl, lookupHost } from "./market.server";
import { lookupDirectoryHost } from "./directory.server";
import { networkSettings } from "./network-settings.server";
import { managementDirectory } from "./management.server";
import { comingSoonCopy, FLIF_DESCRIPTOR, FLIF_HOST, FLIF_NAME } from "./gate3cd-rules";
import { geographicMarketName } from "./market-names";

export async function comingSoonPage(request: Request) {
  const hostname = hostnameFromUrl(request.url);
  const { role, market } = await lookupHost(hostname);
  if (role !== "primary" || !market || market.kind !== "regional" || !["draft", "prelaunch"].includes(market.status)) return null;
  if (market.status === "prelaunch") {
    const { isVerifiedTester } = await import("./tester-gate.server");
    if (await isVerifiedTester(request, market.id)) return null;
  }
  const [settings, marketResult, locationsResult] = await Promise.all([
    networkSettings(),
    supabaseAdmin.from("markets").select("coming_soon_enabled, mailerlite_group_id").eq("id", market.id).single(),
    supabaseAdmin.from("market_locations").select("name").eq("market_id", market.id).eq("kind", "community").order("name"),
  ]);
  if (marketResult.error || !marketResult.data?.coming_soon_enabled) return null;
  const geographicName = geographicMarketName(market.displayName) || hostname;
  const coverage = (locationsResult.data ?? []).map((l) => l.name);
  const variables = { market: geographicName, coverage: coverage.join(", ") || geographicName };
  return {
    hostname,
    marketName: market.displayName || hostname,
    geographicName,
    brandColor: market.brandColor,
    headline: comingSoonCopy(settings.coming_soon_headline, variables),
    description: comingSoonCopy(settings.coming_soon_description, variables),
    imageUrl: settings.coming_soon_image_url,
    coverage,
    subscriptionConfigured: Boolean(marketResult.data.mailerlite_group_id),
  };
}

export async function flifHomepage(request: Request) {
  const hostname = hostnameFromUrl(request.url);
  const directory = await lookupDirectoryHost(hostname);
  if (!directory || directory.role !== "primary") return null;
  const settings = await networkSettings();
  const markets = await managementDirectory();
  return {
    hostname: FLIF_HOST,
    name: FLIF_NAME,
    descriptor: FLIF_DESCRIPTOR,
    directory: markets,
    statewideConfigured: Boolean(settings.statewide_mailerlite_group_id),
  };
}
