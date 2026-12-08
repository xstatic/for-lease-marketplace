/** Approved sensitive operations that require fresh emailed verification (PRD v1.5). */
export const STEP_UP_ACTIONS = ["credential_change", "email_change", "master_admin_role_change", "permanent_deletion"] as const;
export type StepUpAction = (typeof STEP_UP_ACTIONS)[number];
