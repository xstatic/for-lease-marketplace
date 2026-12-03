export type HomepageArrangement = {
  arrangement_type: string;
  price_amount: number;
  price_basis: string;
  billing_period: string;
  lease_structure: string | null;
  is_active: boolean;
};
export function formatArrangement(a: HomepageArrangement): string {
  const price = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: a.price_basis === "per_sq_ft" ? 2 : 0,
  }).format(a.price_amount);
  const period =
    ({ month: "mo", year: "yr", week: "wk", day: "day" } as Record<string, string>)[
      a.billing_period
    ] ?? a.billing_period;
  return `${price}${a.price_basis === "per_sq_ft" ? " / SF" : ""} / ${period}${a.lease_structure ? ` (${a.lease_structure})` : ""}`;
}
export function homepageEligible(row: { status: string; node_type: string }): boolean {
  return row.status === "active" && (row.node_type === "standalone" || row.node_type === "space");
}
export function directoryEligible(row: { status: string; role: string }): boolean {
  return row.status === "live" && row.role === "primary";
}
