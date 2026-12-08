import condo from "@/assets/home/condo.jpg.asset.json";
import townhome from "@/assets/home/townhome.jpg.asset.json";
import office from "@/assets/home/office.jpg.asset.json";
import flex from "@/assets/home/flex.jpg.asset.json";
import retail from "@/assets/home/retail.jpg.asset.json";

/** Illustrative placeholder photos (no listing media exists yet). */
export function listingPhoto(propertyType: string | null): string {
  switch (propertyType) {
    case "condo":
    case "apartment":
      return condo.url;
    case "townhome":
    case "single_family":
      return townhome.url;
    case "office":
    case "office_park":
      return office.url;
    case "flex_warehouse":
      return flex.url;
    default:
      return retail.url;
  }
}

