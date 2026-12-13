import { z } from "zod";

/** Pure serving and account rules shared by middleware, server code and tests. */
export type MarketStatus = "draft" | "prelaunch" | "live" | "suspended" | "archived";
export type DomainRole = "primary" | "redirect" | "reserved";

export type ServingDecision =
  | { kind: "serve" }
  | { kind: "redirect" }
  | { kind: "not_found" }
  | { kind: "not_available" }
  | { kind: "suspended" }
  | { kind: "needs_tester" };

/** Paths reachable by anyone on a Prelaunch market so testers can sign in. */
export function isOpenDuringPrelaunch(pathname: string): boolean {
  if (pathname === "/") return true; // shared Coming Soon page; testers are identified again by the homepage loader
  if (pathname === "/account" || pathname.startsWith("/account/")) return true;
  if (pathname === "/auth/confirm" || pathname === "/robots.txt") return true;
  if (pathname.startsWith("/_serverFn/") || pathname.startsWith("/assets/")) return true;
  // Dev-server module requests (preview only).
  if (pathname.startsWith("/@") || pathname.startsWith("/src/") || pathname.startsWith("/node_modules/")) return true;
  return false;
}

/**
 * What to do with a request. `isTester` is only consulted for Prelaunch, and only
 * after the caller has verified a session bound to this market with a tester role.
 */
export function decideServing(input: {
  role: DomainRole | null;
  status: MarketStatus | null;
  pathname: string;
  isTester: boolean;
}): ServingDecision {
  const { role, status, pathname, isTester } = input;
  if (role === null || status === null) return { kind: "not_found" };
  if (role === "reserved") return { kind: "not_found" };
  if (status === "archived") return { kind: "not_found" };
  if (role === "redirect") return { kind: "redirect" };
  if (status === "draft") {
    if (pathname === "/" || pathname === "/robots.txt" || pathname.startsWith("/_serverFn/") || pathname.startsWith("/assets/") || pathname.startsWith("/@") || pathname.startsWith("/src/") || pathname.startsWith("/node_modules/")) return { kind: "serve" };
    return { kind: "not_found" };
  }
  if (status === "suspended") return { kind: "suspended" };
  if (status === "prelaunch") {
    if (isOpenDuringPrelaunch(pathname) || isTester) return { kind: "serve" };
    return { kind: "not_available" };
  }
  return { kind: "serve" };
}

/** The management host exposes only its login, security page and infrastructure assets. */
export function isManagementPathAllowed(pathname: string): boolean {
  if (["/", "/admin", "/admin/account", "/admin/markets", "/admin/network", "/admin/email", "/auth/confirm", "/robots.txt", "/sitemap.xml", "/api/public/mailerlite-webhook"].includes(pathname)) return true;
  if (/^\/admin\/markets\/[a-z0-9-]{1,80}$/.test(pathname)) return true;
  return pathname.startsWith("/_serverFn/") || pathname.startsWith("/assets/") ||
    pathname.startsWith("/@") || pathname.startsWith("/src/") || pathname.startsWith("/node_modules/");
}

/** Prelaunch needs a tester decision; other statuses never do (saves a lookup). */
export const needsTesterCheck = (status: MarketStatus | null, pathname: string) =>
  status === "prelaunch" && !isOpenDuringPrelaunch(pathname);

/** "Daytona Beach For Lease <no-reply@daytonabeachforlease.com>" */
export function formatSender(name: string | null, address: string | null): string {
  if (!name?.trim() || !address?.trim()) throw new Error("Market sender name and address are both required");
  return `${name.trim()} <${address.trim()}>`;
}

/** Self-selectable account types (PRD). Master Admin is a protected role, never selectable. */
export const ACCOUNT_TYPES = ["renter", "landlord", "brokerage"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];
export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  renter: "Renter",
  landlord: "Landlord",
  brokerage: "Brokerage / Property Management Company",
};

export const accountChoiceSchema = z
  .object({ accountType: z.enum(ACCOUNT_TYPES), isLicensedAgent: z.boolean().default(false) })
  .refine((v) => !v.isLicensedAgent || v.accountType === "landlord", {
    message: "The licensed broker/agent designation applies to Landlord accounts only",
  });
