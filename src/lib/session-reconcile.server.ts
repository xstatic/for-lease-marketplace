import { hostnameFromUrl } from "./market.server";
import { decodeJwtClaims, newestPair } from "./session-recovery-rules";
import { liveRecoveryDeps, recoverForRequest, type TokenPair } from "./session-recovery.server";
import { clearSessionCookies, storeSessionCookies } from "./session-cookie.server";
import { readCookie, SESSION_COOKIE, sessionIsActive } from "./session-rules";
import { REFRESH_COOKIE } from "./session-recovery-rules";

export type ReconcileResult =
  | { status: "ok" }
  | { status: "adopt"; accessToken: string; refreshToken: string }
  | { status: "pending" }
  | { status: "none" };

export async function reconcileBrowserSession(request: Request, bearer: string, clientRefresh: string | null): Promise<ReconcileResult> {
  const deps = await liveRecoveryDeps();
  const hostname = hostnameFromUrl(request.url);
  let client: TokenPair | null = null;
  const sid = decodeJwtClaims(bearer)?.sessionId;
  if (bearer && clientRefresh && sid) {
    const userId = await deps.verifyAccessToken(bearer);
    const market = userId ? await deps.marketForHost(hostname) : null;
    const row = userId && market ? await deps.bindingRow(userId, sid) : null;
    if (row && market && row.marketId === market.id && sessionIsActive({ lastActiveAt: row.lastActiveAt, revokedAt: row.revokedAt })) {
      client = { accessToken: bearer, refreshToken: clientRefresh };
    }
  }

  const rec = await recoverForRequest(request); // stores refreshed / cleared cookies itself
  const cookieHeader = request.headers.get("cookie");
  const cookie: TokenPair | null = rec.tokens
    ?? (rec.via === "access"
      ? { accessToken: readCookie(cookieHeader, SESSION_COOKIE) ?? "", refreshToken: readCookie(cookieHeader, REFRESH_COOKIE) ?? "" }
      : null);
  const cookieUsable = cookie && cookie.refreshToken ? cookie : null;

  if (!client && !cookieUsable) {
    if (rec.via === "peer") return { status: "pending" };
    clearSessionCookies();
    return { status: "none" };
  }
  const winner = newestPair(client, cookieUsable);
  if (!winner) return { status: "none" };
  storeSessionCookies(winner.accessToken, winner.refreshToken);
  if (client && winner.accessToken === client.accessToken) return { status: "ok" };
  return { status: "adopt", accessToken: winner.accessToken, refreshToken: winner.refreshToken };
}
