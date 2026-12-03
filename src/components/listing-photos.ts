import condo from "@/assets/home/condo.jpg.asset.json";
import townhome from "@/assets/home/townhome.jpg.asset.json";
import office from "@/assets/home/office.jpg.asset.json";
import flex from "@/assets/home/flex.jpg.asset.json";
import retail from "@/assets/home/retail.jpg.asset.json";
import river from "@/assets/home/riverfront.jpg.asset.json";
import hero from "@/assets/home/hero.jpg.asset.json";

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

/** Five-photo gallery: the type photo first, then the remaining illustrative images. */
export function galleryPhotos(propertyType: string | null): string[] {
  const first = listingPhoto(propertyType);
  const rest = [condo.url, townhome.url, river.url, hero.url, office.url, retail.url, flex.url].filter((u) => u !== first);
  return [first, ...rest.slice(0, 4)];
}
