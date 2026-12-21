import { Palmtree } from "lucide-react";
import type { CSSProperties } from "react";
import type { getComingSoonPage, getFlifHomepage } from "@/lib/public-gate3cd.functions";
import hero from "@/assets/home/hero.jpg.asset.json";
import { MarketplaceDirectory } from "./MarketplaceDirectory";
import { ComingSoonSubscription, FlifSubscription } from "./SubscriptionForms";
import { MarketLogo } from "./MarketLogo";

type ComingSoonData = NonNullable<Awaited<ReturnType<typeof getComingSoonPage>>>;
type FlifData = NonNullable<Awaited<ReturnType<typeof getFlifHomepage>>>;

export function CorporateAttribution({ dark = false }: { dark?: boolean }) {
  return <p className={`text-xs ${dark ? "text-muted-foreground" : "text-muted-foreground"}`}>Owned and operated by X-Static Media Group.</p>;
}

export function NetworkAttribution() {
  return <p className="mt-1 text-xs text-muted-foreground">Part of the <a href="https://forleaseinflorida.com" className="underline">For Lease In Florida</a> rental network.</p>;
}

export function ComingSoonPage({ data }: { data: ComingSoonData }) {
  return (
    <main className="min-h-screen bg-background font-sans text-foreground" style={{ "--primary": data.brandColor } as CSSProperties}>
      <section className="relative isolate flex min-h-screen items-center overflow-hidden">
        <img src={data.imageUrl || hero.url} alt="Florida coastline" className="absolute inset-0 -z-20 h-full w-full object-cover" />
        <div className="hero-shade absolute inset-0 -z-10" />
        <div className="mx-auto w-full max-w-7xl px-5 py-12 lg:px-8">
          <div className="max-w-2xl rounded-2xl border border-border bg-background/95 p-6 shadow-search sm:p-10">
            <MarketLogo domainLabel={data.marketName} shortName={data.geographicName} />
            <p className="mt-8 text-xs font-bold uppercase tracking-[0.2em] text-primary">Coming Soon</p>
            <h1 className="mt-3 font-display text-4xl font-bold leading-tight text-marine sm:text-5xl">{data.headline}</h1>
            <p className="mt-5 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">{data.description}</p>
            {data.coverage.length > 0 && <p className="mt-4 text-xs leading-relaxed text-muted-foreground"><strong className="text-foreground">Geographic coverage:</strong> {data.coverage.join(" · ")}</p>}
            <ComingSoonSubscription configured={data.subscriptionConfigured} />
            <div className="mt-8 border-t border-border pt-5"><CorporateAttribution /><NetworkAttribution /></div>
          </div>
        </div>
      </section>
    </main>
  );
}

export function FlifHomepage({ data }: { data: FlifData }) {
  return (
    <main className="min-h-screen bg-background px-5 py-10 font-sans text-foreground sm:py-14">
      <div className="mx-auto max-w-6xl">
        <header className="text-center">
          <Palmtree className="mx-auto size-12 text-primary" strokeWidth={1.5} />
          <h1 className="mt-4 font-display text-4xl font-bold tracking-tight text-marine sm:text-5xl">{data.name}</h1>
          <p className="mt-2 text-sm font-semibold uppercase tracking-[0.18em] text-muted-foreground">{data.descriptor}</p>
          <p className="mt-2 text-sm font-medium">{data.hostname}</p>
          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-muted-foreground">Discover independent local rental marketplaces across Florida, with residential and commercial leasing opportunities in each community.</p>
        </header>
        <section aria-labelledby="flif-directory" className="mt-12 text-center">
          <h2 id="flif-directory" className="font-display text-2xl font-bold">Florida rental marketplaces</h2>
          <p className="mt-2 text-sm text-muted-foreground">Open marketplaces appear first. Upcoming marketplaces are shown for preview only.</p>
          <div className="mt-6"><MarketplaceDirectory markets={data.directory} /></div>
        </section>
        <section aria-labelledby="flif-subscriptions" className="mt-14 rounded-2xl border border-border bg-secondary p-6 text-center shadow-property sm:p-8">
          <h2 id="flif-subscriptions" className="font-display text-2xl font-bold">Choose your Florida rental updates</h2>
          <p className="mt-2 text-sm text-muted-foreground">Select any regional marketplaces, statewide updates, or both.</p>
          <FlifSubscription markets={data.directory} statewideConfigured={data.statewideConfigured} />
        </section>
        <footer className="mt-12 border-t border-border pt-6 text-center"><CorporateAttribution /></footer>
      </div>
    </main>
  );
}
