// A field with a small leading icon (ADR-149), e.g. the showroom lead forms. Wrap one input and
// give it left padding (pl-10 / pl-11) so the text clears the icon. The icon is decorative (the
// input keeps its own label) and turns walnut while the field has focus.
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function WithIcon({
  icon: Icon,
  className,
  children,
}: {
  icon: LucideIcon;
  /** Classes for the wrapper, e.g. a grid span. */
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("group relative min-w-0", className)}>
      <Icon
        aria-hidden="true"
        strokeWidth={1.75}
        className="text-muted group-focus-within:text-walnut pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 transition-colors duration-150"
      />
      {children}
    </div>
  );
}
