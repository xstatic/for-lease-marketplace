import { MAILERLITE_EVENTS } from "./gate3cd-rules";

const API = "https://connect.mailerlite.com/api";

export type MailerLiteGroup = {
  id: string;
  name: string;
  active_count: number;
  unconfirmed_count?: number;
  unsubscribed_count?: number;
};

export type MailerLiteSubscriber = {
  id: string;
  email: string;
  status: "active" | "unconfirmed" | "unsubscribed" | "bounced" | "junk";
};

type Webhook = { id: string; name: string; url: string; secret: string | undefined; enabled: boolean; events: string[] };

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const key = process.env["MAILERLITE_API_KEY"];
  if (!key) throw new Error("MailerLite API credentials are not configured");
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  });
  if (!response.ok) {
    const detail = await response.text();
    console.error(`MailerLite request failed [${response.status}]`, detail.slice(0, 500));
    throw new Error(response.status === 401 || response.status === 403 ? "MailerLite rejected the configured API credential" : `MailerLite request failed (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return await response.json() as T;
}

export async function listMailerLiteGroups(): Promise<MailerLiteGroup[]> {
  const result = await request<{ data: MailerLiteGroup[] }>("/groups?limit=1000&sort=name");
  return result.data;
}

/** Native account double opt-in is deliberately not overridden with status or double_optin. */
export async function upsertMailerLiteSubscriber(email: string, groupIds: string[]): Promise<MailerLiteSubscriber> {
  const result = await request<{ data: MailerLiteSubscriber }>("/subscribers", {
    method: "POST",
    body: JSON.stringify({ email, groups: groupIds }),
  });
  return result.data;
}

export type MailerLiteSubscriberState = {
  id: string;
  email: string;
  status: MailerLiteSubscriber["status"];
  groupIds: string[];
  updatedAt: string | null;
  confirmedAt: string | null;
  unsubscribedAt: string | null;
};

/** MailerLite reports UTC as "YYYY-MM-DD HH:MM:SS" with no zone. */
export function mailerLiteTime(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(value)) return null;
  const iso = /[zZ]|[+-]\d{2}:?\d{2}$/.test(value) ? value.replace(" ", "T") : `${value.replace(" ", "T")}Z`;
  const time = Date.parse(iso);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

/** The subscriber's authoritative current state, or null when MailerLite no longer has the subscriber. */
export async function getMailerLiteSubscriber(idOrEmail: string): Promise<MailerLiteSubscriberState | null> {
  const key = process.env["MAILERLITE_API_KEY"];
  if (!key) throw new Error("MailerLite API credentials are not configured");
  const response = await fetch(`${API}/subscribers/${encodeURIComponent(idOrEmail)}`, {
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json" }, signal: AbortSignal.timeout(20_000),
  });
  if (response.status === 404) { await response.body?.cancel(); return null; }
  if (!response.ok) {
    console.error(`MailerLite subscriber read failed [${response.status}]`, (await response.text()).slice(0, 300));
    throw new Error(`MailerLite request failed (${response.status})`);
  }
  const { data } = await response.json() as { data: Record<string, unknown> };
  const groups = Array.isArray(data["groups"]) ? data["groups"] as Array<{ id?: unknown }> : [];
  return {
    id: String(data["id"]), email: String(data["email"]), status: data["status"] as MailerLiteSubscriber["status"],
    groupIds: groups.flatMap((g) => typeof g.id === "string" || typeof g.id === "number" ? [String(g.id)] : []),
    updatedAt: mailerLiteTime(data["updated_at"]),
    confirmedAt: mailerLiteTime(data["opted_in_at"]) ?? mailerLiteTime(data["subscribed_at"]),
    unsubscribedAt: mailerLiteTime(data["unsubscribed_at"]),
  };
}

export async function removeMailerLiteGroup(subscriberId: string, groupId: string): Promise<void> {
  await request<void>(`/subscribers/${encodeURIComponent(subscriberId)}/groups/${encodeURIComponent(groupId)}`, { method: "DELETE" });
}

export async function mailerLiteGroupSubscribers(groupId: string): Promise<MailerLiteSubscriber[]> {
  const rows: MailerLiteSubscriber[] = [];
  for (let page = 1; page <= 1000; page++) {
    const result = await request<{ data: MailerLiteSubscriber[]; meta?: { last_page?: number } }>(`/groups/${encodeURIComponent(groupId)}/subscribers?limit=100&page=${page}`);
    rows.push(...result.data);
    if (result.data.length < 100 || (result.meta?.last_page !== undefined && page >= result.meta.last_page)) break;
  }
  return rows;
}

export async function registerMailerLiteWebhook(url: string): Promise<Webhook> {
  const existing = await request<{ data: Webhook[] }>("/webhooks");
  const match = existing.data.find((w) => w.url === url);
  if (match) {
    const updated = await request<{ data: Webhook }>(`/webhooks/${encodeURIComponent(match.id)}`, {
      method: "PUT",
      body: JSON.stringify({ name: "For Lease Marketplace subscriptions", url, events: MAILERLITE_EVENTS, enabled: true, batchable: true }),
    });
    return { ...match, ...updated.data, secret: updated.data.secret ?? match.secret };
  }
  const created = await request<{ data: Webhook }>("/webhooks", {
    method: "POST",
    body: JSON.stringify({ name: "For Lease Marketplace subscriptions", url, events: MAILERLITE_EVENTS, enabled: true, batchable: true }),
  });
  return created.data;
}
