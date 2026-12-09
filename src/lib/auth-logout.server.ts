/**
 * Revoke every authentication session and refresh token for the validated user JWT.
 * GoTrue returns 204 only after global logout succeeds; other responses are failures.
 */
export async function globalAuthenticationSignOut(accessToken: string): Promise<void> {
  if (accessToken.split(".").length !== 3) {
    throw new Error("Network-wide sign-out requires a valid authenticated session. Please sign in again.");
  }
  const supabaseUrl = process.env["SUPABASE_URL"];
  const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!supabaseUrl || !publishableKey) throw new Error("Authentication sign-out is not configured");

  const response = await fetch(`${supabaseUrl}/auth/v1/logout?scope=global`, {
    method: "POST",
    headers: { apikey: publishableKey, Authorization: `Bearer ${accessToken}` },
  });
  if (response.status !== 204) {
    console.error(`[Auth] Global logout failed with HTTP ${response.status}`);
    throw new Error("Authentication provider could not complete network-wide sign-out. Please retry.");
  }
}
