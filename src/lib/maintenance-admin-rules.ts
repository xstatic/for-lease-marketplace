/** Pure rules for the FLM maintenance controls. */
export const NETWORK_SCOPE_LABEL = "Network-wide";

export function maintenanceActionLabel(wasEnabled: boolean, enabled: boolean): string {
  if (enabled && !wasEnabled) return "Activate Maintenance";
  if (!enabled && wasEnabled) return "Deactivate Maintenance";
  return enabled ? "Update Maintenance Details" : "Save Maintenance Details";
}

export function maintenanceToast(scopeLabel: string, wasEnabled: boolean, enabled: boolean): string {
  if (enabled && !wasEnabled) return `${scopeLabel} maintenance activated.`;
  if (!enabled && wasEnabled) return `${scopeLabel} maintenance deactivated.`;
  return `${scopeLabel} maintenance details saved.`;
}

export function maintenanceAccordionOrder<T extends { name: string }>(markets: T[]): T[] {
  return [...markets].sort((a, b) => a.name.localeCompare(b.name));
}
