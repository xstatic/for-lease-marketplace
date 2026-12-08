import { toast } from "sonner";

/** Platform-wide toast notifications. Every toast auto-dismisses after 5 seconds and has no close button. */
export const TOAST_DURATION_MS = 5000;

type Options = { description?: string; id?: string };

export const notify = {
  success: (message: string, opts?: Options) => toast.success(message, { duration: TOAST_DURATION_MS, ...opts }),
  error: (message: string, opts?: Options) => toast.error(message, { duration: TOAST_DURATION_MS, ...opts }),
  warning: (message: string, opts?: Options) => toast.warning(message, { duration: TOAST_DURATION_MS, ...opts }),
  info: (message: string, opts?: Options) => toast.info(message, { duration: TOAST_DURATION_MS, ...opts }),
};
