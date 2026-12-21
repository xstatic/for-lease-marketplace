import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  accountPreferencesInput, consumerErrorMessage, flifSubscriptionInput, marketIdSchema, parseSubscriptionInput, safeSubscription,
  SUBSCRIPTION_INPUT_MESSAGE, SUBSCRIPTION_UNAVAILABLE_MESSAGE,
} from "@/lib/subscription-input";
import { maintenanceAccordionOrder, maintenanceActionLabel, maintenanceToast, NETWORK_SCOPE_LABEL } from "@/lib/maintenance-admin-rules";
import { subscriptionMessage } from "@/lib/gate3cd-rules";

const DAYTONA = "00000000-0000-0000-0000-0000000000d1";
const MIAMI = "00000000-0000-0000-0000-0000000000a1";
const BREVARD = "fb5e2eff-4401-42c8-8a50-92307670bada";
const NONEXISTENT = "12345678-1234-1234-1234-123456789abc";

const marketRows = [
  { id: DAYTONA, mailerlite_group_id: "group-daytona", status: "prelaunch" },
  { id: MIAMI, mailerlite_group_id: "group-miami", status: "prelaunch" },
  { id: BREVARD, mailerlite_group_id: "group-brevard", status: "draft" },
];
const marketsQuery = vi.fn((ids: string[]) => ({ data: marketRows.filter((m) => ids.includes(m.id)), error: null }));
const writes = vi.fn();
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: (table: string) => {
  if (table === "markets") return { select: () => ({ in: (_c: string, ids: string[]) => ({ eq: async () => marketsQuery(ids) }) }) };
  writes(table);
  throw new Error(`unexpected write to ${table}`);
} } }));
vi.mock("@/lib/market.server", () => ({ hostnameFromUrl: () => "forleaseinflorida.com" }));
vi.mock("@/lib/directory.server", () => ({ lookupDirectoryHost: async () => ({ role: "primary", redirectToHost: null }) }));
vi.mock("@/lib/network-settings.server", () => ({ networkSettings: async () => ({ statewide_mailerlite_group_id: "group-statewide" }) }));
vi.mock("@/lib/mailerlite.server", () => ({ listMailerLiteGroups: vi.fn(), removeMailerLiteGroup: vi.fn(), upsertMailerLiteSubscriber: vi.fn() }));

beforeEach(() => { vi.clearAllMocks(); });

describe("marketplace ID validation", () => {
  it.each([DAYTONA, MIAMI, BREVARD])("accepts the existing marketplace ID %s", (id) => {
    expect(marketIdSchema.safeParse(id).success).toBe(true);
  });
  it("accepts the seeded IDs in both subscription entry points", () => {
    expect(accountPreferencesInput.parse({ marketIds: [DAYTONA, MIAMI, BREVARD], statewide: true }).marketIds).toHaveLength(3);
    expect(flifSubscriptionInput.parse({ email: " person@example.com ", marketIds: [DAYTONA, MIAMI], statewide: true }).email).toBe("person@example.com");
  });
  it.each(["", "not-a-uuid", "00000000-0000-0000-0000-0000000000d", "00000000-0000-0000-0000-0000000000d1 ", "00000000000000000000000000000000d1", "0000000g-0000-0000-0000-0000000000d1", "' or 1=1 --"])("rejects malformed ID %j", (id) => {
    expect(marketIdSchema.safeParse(id).success).toBe(false);
  });
  it("keeps the existing input limits", () => {
    expect(flifSubscriptionInput.safeParse({ email: "a@example.com", marketIds: Array(101).fill(DAYTONA), statewide: false }).success).toBe(false);
    expect(accountPreferencesInput.safeParse({ marketIds: Array(101).fill(DAYTONA), statewide: false }).success).toBe(false);
    expect(flifSubscriptionInput.safeParse({ email: "not-an-email", marketIds: [], statewide: true }).success).toBe(false);
  });
});

describe("safe consumer subscription errors", () => {
  it("replaces raw validation details with readable text and logs them internally", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    let thrown: unknown;
    try { parseSubscriptionInput(accountPreferencesInput, { marketIds: ["bad"], statewide: true }); } catch (e) { thrown = e; }
    expect((thrown as Error).message).toBe(SUBSCRIPTION_INPUT_MESSAGE);
    expect((thrown as Error).message).not.toMatch(/uuid|invalid_format|marketIds|\[|\{/i);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
  it("never returns server exceptions or provider errors to consumers", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const failed = await safeSubscription("test", async () => { throw new Error('duplicate key value violates unique constraint "x"'); });
    expect(failed).toEqual({ ok: false, status: "unconfirmed", message: SUBSCRIPTION_UNAVAILABLE_MESSAGE });
    const synced = await safeSubscription("test", async () => ({ ok: false, status: "unconfirmed", message: "Readable", syncError: 'MailerLite 422: {"errors":{}}' }));
    expect(synced).toEqual({ ok: false, status: "unconfirmed", message: "Readable" });
    expect(log).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });
  it("forms show only fixed readable messages", () => {
    expect(consumerErrorMessage(new Error('[{"code":"invalid_format","format":"uuid","path":["marketIds",0]}]'))).toBe(SUBSCRIPTION_UNAVAILABLE_MESSAGE);
    expect(consumerErrorMessage(new Error(SUBSCRIPTION_INPUT_MESSAGE))).toBe(SUBSCRIPTION_INPUT_MESSAGE);
    expect(consumerErrorMessage("x")).toBe(SUBSCRIPTION_UNAVAILABLE_MESSAGE);
  });
  it("does not name the email provider in consumer status copy", () => {
    expect(subscriptionMessage("unconfirmed")).not.toMatch(/mailerlite/i);
    expect(subscriptionMessage("active")).not.toMatch(/mailerlite/i);
  });
});

describe("FLIF subscription marketplace eligibility", () => {
  it("rejects a well-formed but nonexistent marketplace ID before any consent is written", async () => {
    const { flifSubscription } = await import("@/lib/subscription.server");
    const result = await flifSubscription("https://forleaseinflorida.com/", "person@example.com", [DAYTONA, NONEXISTENT], true);
    expect(result).toEqual({ ok: false, status: "unconfirmed", message: "A selected marketplace subscription is not available." });
    expect(marketsQuery).toHaveBeenCalledWith([DAYTONA, NONEXISTENT]);
    expect(writes).not.toHaveBeenCalled();
  });
  it("resolves the real seeded IDs to their own marketplace groups", async () => {
    const { flifSubscription } = await import("@/lib/subscription.server");
    // The stub rejects every table but markets, so reaching the consent write proves validation and eligibility passed.
    await expect(flifSubscription("https://forleaseinflorida.com/", "person@example.com", [DAYTONA, MIAMI, BREVARD], false)).rejects.toThrow("unexpected write to marketing_subscribers");
    expect(marketsQuery).toHaveBeenCalledWith([DAYTONA, MIAMI, BREVARD]);
  });
});

describe("maintenance controls", () => {
  it("uses context-appropriate action labels", () => {
    expect(maintenanceActionLabel(false, true)).toBe("Activate Maintenance");
    expect(maintenanceActionLabel(true, false)).toBe("Deactivate Maintenance");
    expect(maintenanceActionLabel(true, true)).toBe("Update Maintenance Details");
    expect(maintenanceActionLabel(false, false)).toBe("Save Maintenance Details");
  });
  it("uses scope-specific success notifications", () => {
    expect(maintenanceToast(NETWORK_SCOPE_LABEL, false, true)).toBe("Network-wide maintenance activated.");
    expect(maintenanceToast(NETWORK_SCOPE_LABEL, true, false)).toBe("Network-wide maintenance deactivated.");
    expect(maintenanceToast("Daytona Beach", false, true)).toBe("Daytona Beach maintenance activated.");
    expect(maintenanceToast("Daytona Beach", true, false)).toBe("Daytona Beach maintenance deactivated.");
  });
  it("orders marketplaces alphabetically", () => {
    expect(maintenanceAccordionOrder([{ name: "Miami Beach" }, { name: "Brevard" }, { name: "Daytona Beach" }]).map((m) => m.name)).toEqual(["Brevard", "Daytona Beach", "Miami Beach"]);
  });
});

describe("public maintenance template", () => {
  it("uses marketplace branding, the network attribution and no emoji", async () => {
    const { maintenanceHtml } = await import("@/lib/maintenance.server");
    const html = maintenanceHtml({ name: "Daytona Beach For Lease", descriptor: "Daytona Beach Rental Marketplace", brandColor: "#087568", message: null, estimatedRestore: null });
    expect(html).not.toContain("🌴");
    expect(html).toContain("<svg");
    expect(html).toContain("Daytona Beach Rental Marketplace");
    expect(html).toContain('Part of the <a href="https://forleaseinflorida.com">For Lease In Florida</a> rental network.');
    expect(html).toContain("Owned and operated by X-Static Media Group.");
    expect(html).toContain("Please check back later.");
  });
  it("drops the redundant check-back wording when a custom message is supplied and keeps the estimate", async () => {
    const { maintenanceHtml } = await import("@/lib/maintenance.server");
    const html = maintenanceHtml({ name: "Miami Beach For Lease", brandColor: "#087568", message: "Upgrading <search>.", estimatedRestore: "2027-01-05T15:00:00.000Z" });
    expect(html).toContain("Upgrading &lt;search&gt;.");
    expect(html).not.toContain("Please check back later");
    expect(html).toContain("Estimated restoration:");
  });
});
