export type HomepageArrangement = {
  arrangement_type: string;
  price_amount: number;
  price_basis: string;
  billing_period: string;
  lease_structure: string | null;
  is_active: boolean;
};
/** Display-only conversion; the advertised arrangement is never mutated. */
export function displayRate(a: HomepageArrangement, period?: "year" | "month"): { amount: number; period: string } {
  if (a.price_basis !== "per_sq_ft" || !period || (a.billing_period !== "year" && a.billing_period !== "month"))
    return { amount: a.price_amount, period: a.billing_period };
  const amount = a.billing_period === period ? a.price_amount : period === "year" ? a.price_amount * 12 : a.price_amount / 12;
  return { amount, period };
}

export function formatArrangement(a: HomepageArrangement, displayPeriod?: "year" | "month"): string {
  const rate = displayRate(a, displayPeriod);
  const price = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: a.price_basis === "per_sq_ft" ? 2 : 0,
  }).format(rate.amount);
  const period =
    ({ month: "mo", year: "yr", week: "wk", day: "day" } as Record<string, string>)[
      rate.period
    ] ?? rate.period;
  return `${price}${a.price_basis === "per_sq_ft" ? " / SF" : ""} / ${period}${a.lease_structure ? ` (${a.lease_structure})` : ""}`;
}
export function homepageEligible(row: { status: string; node_type: string }): boolean {
  return row.status === "active" && (row.node_type === "standalone" || row.node_type === "space");
}
export function directoryEligible(row: { status: string; role: string }): boolean {
  return row.status === "live" && row.role === "primary";
}
