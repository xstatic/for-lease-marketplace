import { Toaster as Sonner } from "sonner";
import { useIsMobile } from "@/hooks/use-mobile";
import { TOAST_DURATION_MS } from "@/lib/notify";

type ToasterProps = React.ComponentProps<typeof Sonner>;

/** Mounted once in __root.tsx: bottom-right on desktop, bottom-center on mobile, 5s auto-dismiss, no close button. */
const Toaster = ({ ...props }: ToasterProps) => {
  const isMobile = useIsMobile();
  return (
    <Sonner
      className="toaster group"
      position={isMobile ? "bottom-center" : "bottom-right"}
      duration={TOAST_DURATION_MS}
      closeButton={false}
      richColors
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg",
          description: "group-[.toast]:text-muted-foreground",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
