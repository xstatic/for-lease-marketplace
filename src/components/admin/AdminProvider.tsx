import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { getRegionalAdminContext, setViewMode } from "@/lib/admin-listings.functions";
import { notify } from "@/lib/notify";
import { AdminToolbar } from "./AdminToolbar";
import { ListingEditorModal } from "./ListingEditorModal";
import { Button } from "../ui/button";

export const ADMIN_CONTEXT_KEY = ["regional-admin-context"] as const;

type AdminState = { isAdminMode: boolean; openEditor: (slug: string) => void };
const AdminContext = createContext<AdminState>({ isAdminMode: false, openEditor: () => undefined });

/** Contextual admin controls render only when this is true (verified Master Admin, not viewing as visitor). */
export const useAdmin = () => useContext(AdminContext);

export function AdminProvider({ children }: { children: ReactNode }) {
  const load = useServerFn(getRegionalAdminContext);
  const changeMode = useServerFn(setViewMode);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ADMIN_CONTEXT_KEY, queryFn: () => load(), staleTime: 60_000, retry: false });
  const [editing, setEditing] = useState<string | null>(null);
  const admin = data?.isMasterAdmin ? data : null;
  const isAdminMode = admin?.mode === "admin";

  const switchMode = useCallback(async (mode: "admin" | "visitor") => {
    try {
      await changeMode({ data: { mode } });
      await queryClient.invalidateQueries({ queryKey: ADMIN_CONTEXT_KEY });
      await router.invalidate();
    } catch {
      notify.error("The view could not be changed. Please sign in again.");
    }
  }, [changeMode, queryClient, router]);

  const value = useMemo<AdminState>(() => ({ isAdminMode, openEditor: (slug) => setEditing(slug) }), [isAdminMode]);

  return (
    <AdminContext.Provider value={value}>
      {admin && isAdminMode && <AdminToolbar context={admin} onViewAsVisitor={() => void switchMode("visitor")} onEdit={setEditing} />}
      {children}
      {admin && !isAdminMode && (
        <div className="theme-command fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full border border-border bg-background px-4 py-2 text-xs text-foreground shadow-property">
          <span className="font-semibold">Viewing as Visitor</span>
          <Button size="sm" className="h-7 rounded-full" onClick={() => void switchMode("admin")}>Return to Admin</Button>
        </div>
      )}
      {admin && isAdminMode && editing && <ListingEditorModal slug={editing} onClose={() => setEditing(null)} />}
    </AdminContext.Provider>
  );
}
