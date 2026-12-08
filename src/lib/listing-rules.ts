import { displayRate, homepageEligible, type HomepageArrangement } from "./homepage-rules";

/** Pure listing rules shared by server functions, pages and tests (Phase 2 Gate 3). */
export type ListingArrangement = HomepageArrangement & {
  security_deposit?: number | null;
  min_term_months?: number | null;
  max_term_months?: number | null;
  available_from?: string | null;
};

export type ListingCardData = {
  id: string;
  slug: string;
  title: string;
  street_address: string;
  unit: string | null;
  city: string;
  state: string;
  postal_code: string;
  category: "residential" | "commercial";
  property_type: string | null;
  status: string;
  node_type: string;
  is_claimed: boolean;
  is_featured: boolean;
  is_test_inventory: boolean;
  bedrooms: number | null;
  bathrooms: number | null;
  square_feet: number | null;
  created_at: string;
  lat: number | null;
  lng: number | null;
  listing_arrangements: ListingArrangement[];
  photos?: ListingPhoto[];
};

export type ListingPhoto = { url: string; caption: string | null };

/** Saved items use public detail visibility, not active-search eligibility. */
export function savedListingEligible(row: { status: string; published_at: string | null }): boolean {
  return detailPubliclyVisible(row);
}

export function listingUnavailable(row: { status: string }): boolean {
  return row.status !== "active";
}

/** Reject unsupported URLs and keep only media associated with this listing and market. */
export function associatedPhotos(media: { listing_id: string; market_id: string; storage_path: string; caption: string | null; is_cover: boolean; sort_order: number }[], listingId: string, marketId: string): ListingPhoto[] {
  const seen = new Set<string>();
  return media.filter((p) => p.listing_id === listingId && p.market_id === marketId)
    .sort((a, b) => Number(b.is_cover) - Number(a.is_cover) || a.sort_order - b.sort_order)
    .flatMap((p) => {
      let url: URL;
      try { url = new URL(p.storage_path); } catch { return []; }
      if (url.protocol !== "https:" || url.username || url.password || seen.has(url.href)) return [];
      seen.add(url.href);
      return [{ url: url.href, caption: p.caption }];
    });
}

/** Decode a PostGIS point returned as hex (E)WKB. Returns null for anything else. */
export function parsePoint(hex: unknown): { lat: number; lng: number } | null {
  if (typeof hex !== "string" || !/^[0-9a-fA-F]+$/.test(hex) || hex.length < 42) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  const view = new DataView(bytes.buffer);
  const le = bytes[0] === 1;
  const type = view.getUint32(1, le);
  if ((type & 0xff) !== 1) return null; // Point only
  let offset = 5;
  if (type & 0x20000000) offset += 4; // SRID present
  if (bytes.length < offset + 16) return null;
  const lng = view.getFloat64(offset, le);
  const lat = view.getFloat64(offset + 8, le);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

/** Search results: only active standalone listings and rentable spaces (never complexes/buildings). */
export const searchEligible = homepageEligible;

/**
 * Public detail page visibility. Active, leased and expired stay public; pending only when the
 * listing was previously published. Draft, inactive and archived are never public.
 */
export function detailPubliclyVisible(row: { status: string; published_at: string | null }): boolean {
  if (row.status === "active" || row.status === "leased" || row.status === "expired") return true;
  if (row.status === "pending") return row.published_at !== null;
  return false;
}

/** Inquiries are offered only on available listings that have an owner to receive them. */
export function inquiryAllowed(row: { status: string; is_claimed: boolean }): boolean {
  return row.status === "active" && row.is_claimed;
}

export const SORTS = ["newest", "price_asc", "price_desc", "psf_asc", "psf_desc"] as const;
export type SortKey = (typeof SORTS)[number];
export const PAGE_SIZE = 10;

export type SearchFilters = {
  category?: string | undefined;
  maxPrice?: number | undefined;
  beds?: number | undefined;
  baths?: number | undefined;
  type?: string | undefined;
  minSqft?: number | undefined;
  rate?: string | undefined;
  sort?: string | undefined;
  page?: number | undefined;
};

const active = (l: ListingCardData) => l.listing_arrangements.filter((a) => a.is_active);

/** Lowest monthly total rent across a listing's arrangements, or null. */
export function monthlyTotal(l: ListingCardData): number | null {
  const v = active(l)
    .filter((a) => a.price_basis === "total" && a.billing_period === "month")
    .map((a) => a.price_amount);
  return v.length ? Math.min(...v) : null;
}

/** Lowest $/SF rate normalised to an annual rate so monthly and annual quotes compare fairly. */
export function annualRatePerSqFt(l: ListingCardData): number | null {
  const v = active(l)
    .filter((a) => a.price_basis === "per_sq_ft" && (a.billing_period === "year" || a.billing_period === "month"))
    .map((a) => (a.billing_period === "month" ? a.price_amount * 12 : a.price_amount));
  return v.length ? Math.min(...v) : null;
}

function compareNullable(a: number | null, b: number | null, dir: 1 | -1): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1; // missing values always last
  if (b === null) return -1;
  return (a - b) * dir;
}

/** Filters and sorts searchable listings. $/SF sorting applies only to Commercial searches. */
export function applySearch(rows: ListingCardData[], f: SearchFilters): ListingCardData[] {
  const category = f.category === "commercial" || f.category === "residential" ? f.category : null;
  const out = rows.filter(searchEligible).filter((l) => {
    if (active(l).length === 0) return false;
    if (category && l.category !== category) return false;
    if (l.category === "residential") {
      if (f.beds && (l.bedrooms ?? 0) < f.beds) return false;
      if (f.baths && (l.bathrooms ?? 0) < f.baths) return false;
      if (f.maxPrice) {
        const p = monthlyTotal(l);
        if (p === null || p > f.maxPrice) return false;
      }
    } else if (category === "commercial") {
      if (f.type && l.property_type !== f.type) return false;
      if (f.minSqft && (l.square_feet ?? 0) < f.minSqft) return false;
      if (f.rate && !active(l).some((a) => a.price_basis === "per_sq_ft" && a.billing_period === f.rate)) return false;
    }
    return true;
  });
  let sort = (SORTS as readonly string[]).includes(f.sort ?? "") ? (f.sort as SortKey) : "newest";
  if ((sort === "psf_asc" || sort === "psf_desc") && category !== "commercial") sort = "newest";
  return out.sort((a, b) => {
    if (sort === "price_asc" || sort === "price_desc") {
      const key = (l: ListingCardData) => monthlyTotal(l) ?? annualRatePerSqFt(l);
      return compareNullable(key(a), key(b), sort === "price_asc" ? 1 : -1);
    }
    if (sort === "psf_asc" || sort === "psf_desc")
      return compareNullable(annualRatePerSqFt(a), annualRatePerSqFt(b), sort === "psf_asc" ? 1 : -1);
    return Number(b.is_featured) - Number(a.is_featured) || b.created_at.localeCompare(a.created_at);
  });
}

export function paginate<T>(rows: T[], page: number | undefined) {
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(Math.max(1, Math.floor(page ?? 1)), pages);
  return { rows: rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE), page: current, pages, total: rows.length };
}

/** Short label for map price pills, e.g. "$2,950" or "$18.00/SF". */
export function pillLabel(l: ListingCardData, period: "year" | "month" = "year"): string {
  const a = active(l)[0];
  if (!a) return "View";
  if (a.price_basis === "per_sq_ft") {
    const rate = displayRate(a, period);
    const suffix = rate.period === "year" ? "YR" : rate.period === "month" ? "MO" : rate.period.toUpperCase();
    return `$${rate.amount.toFixed(2)}/SF/${suffix}`;
  }
  return `$${Math.round(a.price_amount).toLocaleString("en-US")}`;
}

/** Market branding derived from the markets row, e.g. "Daytona Beach For Lease". */
export function marketBranding(displayName: string) {
  const shortName = displayName.replace(/\s+For Lease$/i, "").trim();
  return { shortName, domainLabel: `${displayName.replace(/\s+/g, "")}.com` };
}

export type MarketChrome = {
  slug: string;
  displayName: string;
  shortName: string;
  domainLabel: string;
  hostname: string;
  directory: { name: string; hostname: string }[];
};
