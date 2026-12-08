import { setCookie } from "@tanstack/react-start/server";
import { SESSION_COOKIE, SESSION_COOKIE_MAX_AGE } from "./session-rules";

export function setSessionCookie(token: string): void {
  setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_COOKIE_MAX_AGE,
  });
}
