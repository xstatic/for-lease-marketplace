import { afterEach, describe, expect, it, vi } from "vitest";
import { globalAuthenticationSignOut } from "@/lib/auth-logout.server";

describe("authentication-provider global logout", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("uses the exact validated user JWT and requires the provider's successful 204 response", async () => {
    vi.stubEnv("SUPABASE_URL", "https://backend.example");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "publishable-test-key");
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await globalAuthenticationSignOut("header.payload.signature");

    expect(fetchMock).toHaveBeenCalledWith("https://backend.example/auth/v1/logout?scope=global", {
      method: "POST",
      headers: { apikey: "publishable-test-key", Authorization: "Bearer header.payload.signature" },
    });
  });

  it.each([400, 401, 403, 500])("rejects HTTP %i instead of treating it as revoked", async (status) => {
    vi.stubEnv("SUPABASE_URL", "https://backend.example");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "publishable-test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status })));
    const consoleMock = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(globalAuthenticationSignOut("header.payload.signature")).rejects.toThrow(
      "Authentication provider could not complete network-wide sign-out",
    );
    consoleMock.mockRestore();
  });

  it("refuses a malformed token before contacting the provider", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(globalAuthenticationSignOut("")).rejects.toThrow("valid authenticated session");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
