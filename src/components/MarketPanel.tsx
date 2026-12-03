import type { MarketProbe } from "@/lib/market.functions";

export function MarketPanel({ probe, label }: { probe: MarketProbe; label: string }) {
  const { market } = probe;
  return (
    <main className="min-h-screen bg-background px-6 py-12 text-foreground">
      <div className="mx-auto max-w-2xl">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">
          Phase 0 POC · {label} · synthetic test page, not a public site
        </p>
        {market ? (
          <h1
            className="mt-3 text-4xl font-bold"
            style={{ color: market.brandColor }}
            data-testid="market-name"
          >
            {market.displayName}
          </h1>
        ) : (
          <h1 className="mt-3 text-4xl font-bold" data-testid="market-name">
            No market for this address
          </h1>
        )}
        <dl className="mt-8 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 font-mono text-sm">
          <dt className="text-muted-foreground">market</dt>
          <dd data-poc="market">{market?.slug ?? "none"}</dd>
          <dt className="text-muted-foreground">hostname</dt>
          <dd data-poc="hostname" className="break-all">{probe.hostname}</dd>
          <dt className="text-muted-foreground">request</dt>
          <dd data-poc="request-id" className="break-all">{probe.requestId}</dd>
          <dt className="text-muted-foreground">rendered</dt>
          <dd data-poc="rendered-at">{probe.renderedAt}</dd>
        </dl>
      </div>
    </main>
  );
}
