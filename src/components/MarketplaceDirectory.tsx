import { ArrowUpRight } from "lucide-react";
import type { ManagementDirectoryItem } from "@/lib/management.server";
import { MarketLogo } from "./MarketLogo";

export function MarketplaceDirectory({ markets }: { markets: ManagementDirectoryItem[] }) {
  return (
    <div className="flex flex-wrap justify-center gap-5">
      {markets.map((market) => {
        const live = market.status === "live";
        const content = <>
          <div className={live ? "text-foreground" : "text-muted-foreground grayscale"}>
            <MarketLogo domainLabel={market.name} shortName={market.name.replace(/ For Lease$/, "")} compact />
          </div>
          <p className="mt-5 text-sm font-medium">{market.hostname}</p>
          {market.coverage.length > 0 && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{market.coverage.join(" · ")}</p>}
          <div className="mt-5 flex items-center justify-center gap-2 border-t border-border pt-4 text-xs font-semibold">
            <span className="text-primary">{live ? "Live marketplace" : "NEW MARKET COMING SOON!"}</span>
            {live && <ArrowUpRight className="size-4 text-primary" aria-hidden />}
          </div>
        </>;
        const classes = `block w-full rounded-2xl border p-6 text-center sm:w-[calc(50%-0.625rem)] lg:w-[calc(33.333%-0.834rem)] ${live ? "border-border bg-card shadow-property transition-transform hover:-translate-y-0.5 hover:border-primary focus:outline-hidden focus:ring-2 focus:ring-ring" : "border-border bg-muted text-muted-foreground"}`;
        return live
          ? <a key={market.id} href={`https://${market.hostname}/`} className={classes} aria-label={`Visit ${market.name}`}>{content}</a>
          : <div key={market.id} className={classes} aria-label={`${market.name}: NEW MARKET COMING SOON!`}>{content}</div>;
      })}
    </div>
  );
}
