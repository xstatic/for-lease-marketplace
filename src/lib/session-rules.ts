export const SESSION_COOKIE = "fl_at";
export const SESSION_INACTIVITY_DAYS = 30;
export const SESSION_INACTIVITY_MS = SESSION_INACTIVITY_DAYS * 24 * 60 * 60 * 1000;
export const SESSION_COOKIE_MAX_AGE = SESSION_INACTIVITY_DAYS * 24 * 60 * 60;

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

export function sessionIsActive(
  session: { lastActiveAt: string; revokedAt: string | null },
  now = Date.now(),
): boolean {
  const lastActive = Date.parse(session.lastActiveAt);
  return session.revokedAt === null && Number.isFinite(lastActive) && now - lastActive < SESSION_INACTIVITY_MS;
}

export function managementDirectoryOrder(
  a: { status: string; name: string },
  b: { status: string; name: string },
): number {
  const rank = (status: string) => (status === "live" ? 0 : 1);
  return rank(a.status) - rank(b.status) || a.name.localeCompare(b.name);
}
