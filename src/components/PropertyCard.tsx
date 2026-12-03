import { BedDouble, Bath, Square, MapPin, Building2 } from "lucide-react";
import type { HomepageData } from "@/lib/homepage.functions";
import { formatArrangement } from "@/lib/homepage-rules";
import condo from "@/assets/home/condo.jpg.asset.json";
import townhome from "@/assets/home/townhome.jpg.asset.json";
import office from "@/assets/home/office.jpg.asset.json";
import flex from "@/assets/home/flex.jpg.asset.json";
import retail from "@/assets/home/retail.jpg.asset.json";
import { Button } from "./ui/button";
export function PropertyCard({ listing }: { listing: HomepageData["listings"][number] }) {
  const a = listing.listing_arrangements;
  const photo =
    listing.property_type === "condo"
      ? condo
      : listing.property_type === "townhome"
        ? townhome
        : listing.property_type === "office"
          ? office
          : listing.property_type === "flex_warehouse"
            ? flex
            : retail;
  return (
    <article className="overflow-hidden rounded-md border border-border bg-card shadow-property">
      <div className="relative aspect-[1.85] overflow-hidden">
        <img
          src={photo.url}
          alt={`Illustrative fictional ${listing.property_type?.replaceAll("_", " ") ?? "property"}`}
          loading="lazy"
          className="h-full w-full object-cover"
        />
        <span
          className={`absolute left-3 top-3 rounded px-2 py-1 text-[10px] font-bold uppercase ${listing.category === "commercial" ? "bg-marine text-primary-foreground" : "bg-primary text-primary-foreground"}`}
        >
          {listing.category}
        </span>
      </div>
      <div className="p-4">
        <div className="space-y-1">
          {a.map((term, i) => (
            <p
              key={`${term.arrangement_type}-${i}`}
              className={
                i === 0
                  ? "text-base font-bold text-foreground"
                  : "text-xs font-semibold text-muted-foreground"
              }
            >
              {formatArrangement(term)}
              <span className="ml-2 text-[10px] font-normal capitalize">
                {term.arrangement_type.replaceAll("_", " ")}
              </span>
            </p>
          ))}
        </div>
        <h3 className="mt-2 text-sm font-semibold">{listing.title}</h3>
        <p className="mt-1 flex items-start gap-1 text-[10px] text-muted-foreground">
          <MapPin className="mt-0.5 size-3 shrink-0" />
          {listing.street_address}
          {listing.unit ? `, ${listing.unit}` : ""}, {listing.city}, {listing.state}{" "}
          {listing.postal_code}
        </p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-medium">
          {listing.category === "residential" ? (
            <>
              <span className="flex items-center gap-1">
                <BedDouble className="size-3.5" />
                {listing.bedrooms} Beds
              </span>
              <span className="flex items-center gap-1">
                <Bath className="size-3.5" />
                {listing.bathrooms} Baths
              </span>
            </>
          ) : (
            <span className="flex items-center gap-1 capitalize">
              <Building2 className="size-3.5" />
              {listing.property_type?.replaceAll("_", " ")}
            </span>
          )}
          <span className="flex items-center gap-1">
            <Square className="size-3.5" />
            {listing.square_feet?.toLocaleString()} Sq Ft
          </span>
        </div>
        {!listing.is_claimed && (
          <div className="mt-3 flex items-center justify-between border-t border-border pt-2">
            <span className="text-[10px] font-semibold text-muted-foreground">
              Unclaimed Inventory
            </span>
            <Button
              variant="link"
              size="sm"
              disabled
              title="Claims will be available in a later development phase"
            >
              Claim This Listing
            </Button>
          </div>
        )}
        {listing.is_test_inventory && (
          <p className="mt-3 text-[10px] text-muted-foreground">
            Fictional test inventory · Illustrative image
          </p>
        )}
      </div>
    </article>
  );
}
