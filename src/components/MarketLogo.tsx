import { Palmtree } from "lucide-react";
export function MarketLogo({ domainLabel, shortName }: { domainLabel: string; shortName: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2 text-foreground">
      <Palmtree className="size-7 shrink-0 text-primary sm:size-9" strokeWidth={1.7} />
      <span className="min-w-0">
        <span className="block font-display text-base font-bold leading-none sm:text-2xl">
          {domainLabel}
        </span>
        <span className="mt-1 block text-[7px] font-semibold uppercase sm:text-[9px]">
          {shortName} Rental Marketplace
        </span>
      </span>
    </span>
  );
}
