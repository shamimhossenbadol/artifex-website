import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Page title + optional primary action (07 §2 top bar). Compact (ADR-093): one line, no rule
 * above it; the optional description is a single small line (used on edit pages only).
 */
export function AdminPageHeader({
  title,
  description,
  action,
  srOnly = false,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  /** Keep the h1 for assistive tech but don't show it (the dashboard, ADR-093). */
  srOnly?: boolean;
}) {
  if (srOnly) return <h1 className="sr-only">{title}</h1>;
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 lg:mb-6">
      <div className="min-w-0">
        <h1 className="text-h3 text-ink font-semibold tracking-tight">{title}</h1>
        {description && <p className="text-small text-muted mt-0.5">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/**
 * White panel used for admin sections: a title (and optional one-line hint) above a hairline,
 * then the content (ADR-093).
 */
export function AdminPanel({
  title,
  hint,
  action,
  className,
  children,
}: {
  title?: string;
  hint?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("admin-card p-5 sm:p-6", className)}>
      {title && (
        <div className="border-line mb-5 flex flex-wrap items-start justify-between gap-3 border-b pb-4">
          <div className="min-w-0 flex-1 basis-56">
            <h2 className="text-ink text-[15px] font-semibold tracking-tight">{title}</h2>
            {hint && <p className="text-small text-muted mt-0.5">{hint}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
