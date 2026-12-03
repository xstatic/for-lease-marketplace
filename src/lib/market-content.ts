/**
 * Editorial neighborhood names per market slug for the homepage discovery section.
 * Images are illustrative placeholders reused from the approved homepage assets.
 */
export const NEIGHBORHOODS: Record<string, string[]> = {
  dab: ["Oceanfront", "Mainland", "Riverfront", "Historic Beach Street"],
  mia: ["South Beach", "Mid-Beach", "North Beach", "Lincoln Road"],
};

/** Commercial property types offered in search controls (until the Field & Filter Manager). */
export const COMMERCIAL_TYPES: { value: string; label: string }[] = [
  { value: "office", label: "Office" },
  { value: "retail", label: "Retail" },
  { value: "mixed_use", label: "Mixed-use" },
  { value: "flex_warehouse", label: "Flex / Warehouse" },
];
