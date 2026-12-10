import { deleteCookie, setCookie } from "@tanstack/react-start/server";
import { SESSION_COOKIE, SESSION_COOKIE_MAX_AGE } from "./session-rules";
import { REFRESH_COOKIE } from "./session-recovery-rules";

const opts = { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: SESSION_COOKIE_MAX_AGE } as const;

/** Host-only HttpOnly pair: access token for verification, refresh token for silent recovery. */
export function storeSessionCookies(accessToken: string, refreshToken: string): void {
  setCookie(SESSION_COOKIE, accessToken, opts);
  setCookie(REFRESH_COOKIE, refreshToken, opts);
}

export function clearSessionCookies(): void {
  deleteCookie(SESSION_COOKIE, { path: "/" });
  deleteCookie(REFRESH_COOKIE, { path: "/" });
}
