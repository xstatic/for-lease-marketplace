import { BedDouble, Bath, Square, MapPin, Building2, Heart, Pencil } from "lucide-react";
import { useAdmin } from "./admin/AdminProvider";
import { Link } from "@tanstack/react-router";
import { listingUnavailable, type ListingCardData } from "@/lib/listing-rules";
import { formatArrangement } from "@/lib/homepage-rules";
import { useFavorites } from "@/hooks/use-saved-listings";
import { listingPhoto } from "./listing-photos";
import { Button } from "./ui/button";
import { useRateDisplay } from "@/hooks/use-rate-display";
export function PropertyCard({
  listing,
  highlighted = false,
  onHover,
}: {
  listing: ListingCardData;
  highlighted?: boolean;
  onHover?: (id: string | null) => void;
}) {
  const a = listing.listing_arrangements;
  const { isFavorite, toggle } = useFavorites();
  const saved = isFavorite(listing.slug);
  const { period } = useRateDisplay();
  const { isAdminMode, openEditor } = useAdmin();
  const photo = listing.photos?.[0]?.url ?? listingPhoto(listing.property_type);
  return (
    <article
      onMouseEnter={() => onHover?.(listing.id)}
      onMouseLeave={() => onHover?.(null)}
      className={`relative overflow-hidden rounded-md border bg-card shadow-property transition-shadow ${highlighted ? "border-primary ring-2 ring-primary/40" : "border-border"}`}
    >
      <div className="relative aspect-[1.85] overflow-hidden">
        <img
          src={photo}
          alt={`Illustrative fictional ${listing.property_type?.replaceAll("_", " ") ?? "property"}`}
          loading="lazy"
          className="h-full w-full object-cover"
        />
        <span
          className={`absolute left-3 top-3 rounded px-2 py-1 text-[10px] font-bold uppercase ${listing.category === "commercial" ? "bg-marine text-primary-foreground" : "bg-primary text-primary-foreground"}`}
        >
          {listing.category}
        </span>
        <Button
          type="button"
          size="icon"
          variant="secondary"
          aria-pressed={saved}
          aria-label={saved ? `Remove ${listing.title} from saved` : `Save ${listing.title}`}
          onClick={() => toggle(listing.slug)}
          className="absolute right-3 top-3 z-10 size-8 rounded-full bg-background/90"
        >
          <Heart className={saved ? "fill-primary text-primary" : ""} />
        </Button>
        {isAdminMode && (
          <Button type="button" size="sm" onClick={() => openEditor(listing.slug)} className="absolute bottom-3 right-3 z-10 h-7" aria-label={`Edit ${listing.title}`}>
            <Pencil /> Edit
          </Button>
        )}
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
              {formatArrangement(term, listing.category === "commercial" ? period : undefined)}
              <span className="ml-2 text-[10px] font-normal capitalize">
                {term.arrangement_type.replaceAll("_", " ")}
              </span>
            </p>
          ))}
        </div>
        {listingUnavailable(listing) && <p className="mt-2 text-xs font-bold text-muted-foreground" role="status">Unavailable · <span className="capitalize">{listing.status}</span></p>}
        <h3 className="mt-2 text-sm font-semibold">
          <Link
            to="/l/$slug"
            params={{ slug: listing.slug }}
            className="after:absolute after:inset-0 hover:text-primary"
          >
            {listing.title}
          </Link>
        </h3>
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
          <div className="relative z-10 mt-3 flex items-center justify-between border-t border-border pt-2">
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
