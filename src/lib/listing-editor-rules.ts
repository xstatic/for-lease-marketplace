import { z } from "zod";
import { detailPubliclyVisible } from "./listing-rules";

/**
 * Pure rules for the Gate 2 Master Admin listing editor, shared by the browser form,
 * the server function and tests. Field groups are data (EDITOR_SECTIONS) so the future
 * Field & Filter Manager can supply definitions without changing the editor shell.
 */

export const LISTING_STATUSES = ["draft", "active", "pending", "leased", "expired", "inactive", "archived"] as const;
export const BILLING_PERIODS = ["night", "week", "month", "year"] as const;
export const PRICE_BASES = ["total", "per_sq_ft"] as const;

export type ViewerMode = "admin" | "visitor";
export const VIEW_MODE_COOKIE = "fl_view";

/** Admin mode only for a verified Master Admin who has not chosen View as Visitor. */
export function viewerMode(input: { isMasterAdmin: boolean; visitorCookie: string | null }): ViewerMode {
  return input.isMasterAdmin && input.visitorCookie !== "visitor" ? "admin" : "visitor";
}

/** Detail pages: admins see every lifecycle state; visitors (and View as Visitor) get anonymous rules. */
export function detailVisibleFor(row: { status: string; published_at: string | null }, mode: ViewerMode): boolean {
  return mode === "admin" || detailPubliclyVisible(row);
}

const money = z.number().nonnegative().max(1_000_000_000);
const optNum = (max: number) => z.number().nonnegative().max(max).nullable();

export const arrangementSchema = z.object({
  arrangement_type: z.string().trim().min(1).max(60),
  price_amount: money,
  price_basis: z.enum(PRICE_BASES),
  billing_period: z.enum(BILLING_PERIODS),
  lease_structure: z.string().trim().max(60).nullable(),
  security_deposit: money.nullable(),
  min_term_months: z.number().int().min(0).max(600).nullable(),
  max_term_months: z.number().int().min(0).max(600).nullable(),
  available_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  is_active: z.boolean(),
  /** Opaque per-arrangement terms preserved for the future Field Manager. */
  terms: z.record(z.string(), z.unknown()),
}).strict().refine((a) => a.min_term_months === null || a.max_term_months === null || a.min_term_months <= a.max_term_months, {
  message: "Minimum term cannot exceed maximum term",
});

export const mediaSchema = z.object({
  storage_path: z.string().url().max(2000).refine((u) => u.startsWith("https://"), "Photos must use https addresses"),
  caption: z.string().trim().max(200).nullable(),
  is_cover: z.boolean(),
}).strict();

/** Editable listing fields only. Structural fields (market, slug, owner, parent, type) are rejected by .strict(). */
export const listingFieldsSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().max(10_000).nullable(),
  category: z.enum(["residential", "commercial"]),
  is_mixed_use: z.boolean(),
  property_type: z.string().trim().max(60).nullable(),
  status: z.enum(LISTING_STATUSES),
  street_address: z.string().trim().min(1).max(200),
  unit: z.string().trim().max(40).nullable(),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().length(2).transform((s) => s.toUpperCase()),
  postal_code: z.string().trim().regex(/^\d{5}(-\d{4})?$/, "ZIP code must be 5 digits"),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  bedrooms: optNum(100),
  bathrooms: optNum(100),
  square_feet: z.number().int().nonnegative().max(100_000_000).nullable(),
  is_featured: z.boolean(),
  expires_at: z.string().datetime({ offset: true }).nullable(),
  /** Known attribute keys only; unknown stored keys are kept by the database merge. */
  attributes: z.object({ amenities: z.array(z.string().trim().min(1).max(80)).max(100) }).strict(),
}).strict();

export const saveListingSchema = z.object({
  listingId: z.string().uuid(),
  expectedUpdatedAt: z.string().min(1).max(64),
  listing: listingFieldsSchema,
  arrangements: z.array(arrangementSchema).max(20),
  media: z.array(mediaSchema).max(60),
}).strict().superRefine((v, ctx) => {
  if (v.listing.is_mixed_use && v.listing.category !== "commercial")
    ctx.addIssue({ code: "custom", path: ["listing", "is_mixed_use"], message: "Mixed-use applies to Commercial listings only" });
  v.arrangements.forEach((a, i) => {
    if (a.price_basis === "per_sq_ft" && v.listing.category !== "commercial")
      ctx.addIssue({ code: "custom", path: ["arrangements", i, "price_basis"], message: "Per-square-foot pricing is for Commercial listings only" });
  });
  if (v.media.filter((m) => m.is_cover).length > 1)
    ctx.addIssue({ code: "custom", path: ["media"], message: "Only one photo can be the cover" });
});
export type SaveListingInput = z.input<typeof saveListingSchema>;

/** Database error codes from admin_save_listing / listing triggers → admin-facing message. */
export function editorErrorMessage(code: string | undefined, message = ""): string {
  if (code === "40001") return "This listing was changed elsewhere after you opened it. Reload and try again.";
  if (code === "42501") return "Only a Master Admin signed in on this site can edit listings.";
  if (code === "P0002") return "This listing is not part of this marketplace.";
  if (code === "23514" && message.includes("boundary")) return "That location is outside this marketplace's area.";
  if (code === "23514" && message.includes("per-square-foot")) return "Per-square-foot pricing is for Commercial listings only.";
  if (code === "23514" && message.includes("hierarchy")) return "That change breaks the building and space structure.";
  if (code === "23514") return "That change breaks a listing rule and was not saved.";
  if (code === "22P02" || code === "22007" || code === "22008") return "One of the values is not in a valid format.";
  return "The listing could not be saved. Nothing was changed.";
}

export type EditorFieldKind = "text" | "textarea" | "number" | "select" | "checkbox" | "datetime";
export type EditorField = {
  key: keyof z.input<typeof listingFieldsSchema>;
  label: string;
  kind: EditorFieldKind;
  options?: readonly string[];
  /** Shown only for these categories; omitted = every category. */
  categories?: readonly ("residential" | "commercial")[];
};
export type EditorSection = { id: string; title: string; fields: EditorField[] };

export const EDITOR_SECTIONS: EditorSection[] = [
  { id: "basics", title: "Property Basics", fields: [
    { key: "title", label: "Listing title", kind: "text" },
    { key: "category", label: "Category", kind: "select", options: ["residential", "commercial"] },
    { key: "is_mixed_use", label: "Mixed-use", kind: "checkbox", categories: ["commercial"] },
    { key: "property_type", label: "Property type", kind: "text" },
    { key: "description", label: "Description", kind: "textarea" },
  ] },
  { id: "address", title: "Address & Location", fields: [
    { key: "street_address", label: "Street address", kind: "text" },
    { key: "unit", label: "Unit", kind: "text" },
    { key: "city", label: "City", kind: "text" },
    { key: "state", label: "State", kind: "text" },
    { key: "postal_code", label: "ZIP code", kind: "text" },
    { key: "lat", label: "Latitude", kind: "number" },
    { key: "lng", label: "Longitude", kind: "number" },
  ] },
  { id: "space", title: "Space & Physical Specs", fields: [
    { key: "bedrooms", label: "Bedrooms", kind: "number", categories: ["residential"] },
    { key: "bathrooms", label: "Bathrooms", kind: "number", categories: ["residential"] },
    { key: "square_feet", label: "Square feet", kind: "number" },
  ] },
  { id: "status", title: "Listing Status & Availability", fields: [
    { key: "status", label: "Status", kind: "select", options: LISTING_STATUSES },
    { key: "is_featured", label: "Featured", kind: "checkbox" },
    { key: "expires_at", label: "Expires", kind: "datetime" },
  ] },
];

const OPTION_LABELS: Record<string, string> = {
  residential: "Residential", commercial: "Commercial",
  draft: "Draft", active: "Active", pending: "Pending", leased: "Leased", expired: "Expired", inactive: "Inactive", archived: "Archived",
  night: "Per night", week: "Per week", month: "Per month", year: "Per year",
  total: "Total", per_sq_ft: "Per sq ft",
  annual: "Annual lease", seasonal: "Seasonal rental", short_term: "Short-term rental", corporate: "Corporate housing", commercial_lease: "Commercial lease", lease: "Lease",
};

/** Existing arrangement types offered in the editor; stored values outside this list are kept as-is. */
export const ARRANGEMENT_TYPES = ["annual", "seasonal", "short_term", "corporate", "commercial_lease"] as const;

/** Human-readable label for a stored option value (falls back to a title-cased value). */
export function optionLabel(value: string): string {
  return OPTION_LABELS[value] ?? value.split("_").filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

export function fieldVisible(field: EditorField, category: "residential" | "commercial"): boolean {
  return !field.categories || field.categories.includes(category);
}
