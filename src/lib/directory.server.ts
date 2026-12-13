import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { DomainRole } from "./market-rules";

export type DirectoryHost = { hostname: string; role: DomainRole; redirectToHost: string | null };

/** FLIF is intentionally a directory host, not a marketplace or a special market kind. */
export async function lookupDirectoryHost(hostname: string): Promise<DirectoryHost | null> {
  const { data, error } = await supabaseAdmin.from("directory_hosts").select("hostname, role, redirect_to_host").eq("hostname", hostname).maybeSingle();
  if (error) throw new Error("Directory hostname lookup failed");
  return data ? { hostname: data.hostname, role: data.role, redirectToHost: data.redirect_to_host } : null;
}
