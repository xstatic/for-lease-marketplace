import { beforeEach, describe, expect, it, vi } from "vitest";

const generateLink = vi.fn();
const syncSubscription = vi.fn();
const from = vi.fn((table: string) => {
  if (table === "email_actions") return { insert: () => ({ select: () => ({ single: async () => ({ data: { id: "00000000-0000-0000-0000-000000000001" }, error: null }) }) }) };
  return { select: () => ({ eq: () => ({ single: async () => ({ data: {
    mailerlite_group_id: "regional-group", email_from_name: "Daytona Beach For Lease", email_from_address: "no-reply@daytonabeachforlease.com",
    display_name: "Daytona Beach For Lease", brand_color: "#123456",
  }, error: null }) }) }) };
});

vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { auth: { admin: { generateLink } }, from } }));
vi.mock("@/lib/market.server", () => ({
  hostnameFromUrl: () => "daytonabeachforlease.com",
  resolveMarketByHostname: async () => ({ id: "market-id", slug: "dab", displayName: "Daytona Beach For Lease", brandColor: "#123456", kind: "regional", status: "prelaunch", seoTitle: null, seoDescription: null }),
}));
vi.mock("@/lib/network-settings.server", () => ({ networkSettings: async () => ({ statewide_mailerlite_group_id: "statewide-group" }) }));
vi.mock("@/lib/subscription.server", () => ({ recordAndSyncSubscription: syncSubscription }));

beforeEach(() => {
  vi.clearAllMocks();
  process.env["SUPABASE_URL"] = "https://example.invalid";
  process.env["SUPABASE_PUBLISHABLE_KEY"] = "test-key";
  process.env["LOVABLE_API_KEY"] = "test-key";
  process.env["RESEND_API_KEY"] = "test-key";
  generateLink.mockResolvedValue({ data: { properties: { hashed_token: "hash" }, user: { id: "user-id" } }, error: null });
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
});

describe("registration and marketing independence", () => {
  it("account registration still succeeds when MailerLite synchronization fails", async () => {
    syncSubscription.mockRejectedValue(new Error("controlled provider failure"));
    const { requestSignup } = await import("@/lib/account.server");
    const result = await requestSignup("https://daytonabeachforlease.com/account", "person@example.com", "password123", { accountType: "renter", isLicensedAgent: false }, { regional: true, statewide: true });
    expect(result.ok).toBe(true);
    expect(syncSubscription).toHaveBeenCalledOnce();
  });

  it("unchecked marketing consent never calls the shared subscription integration", async () => {
    const { requestSignup } = await import("@/lib/account.server");
    const result = await requestSignup("https://daytonabeachforlease.com/account", "person@example.com", "password123", { accountType: "renter", isLicensedAgent: false });
    expect(result.ok).toBe(true);
    expect(syncSubscription).not.toHaveBeenCalled();
  });
});
