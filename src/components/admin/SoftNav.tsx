"use client";
// In-place admin navigation (ADR-109). Filter forms and chart bars used to be plain GET forms and
// links, so every change reloaded the whole page. Inside <SoftNav> they become client navigations
// in a transition: the page stays on screen (dimmed while the new data loads), the scroll position
// is kept, and only what changed is swapped in. Without JavaScript they still work as plain forms
// and links.
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useTransition,
  type ComponentProps,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

type Navigate = (href: string) => void;
const SoftNavContext = createContext<{ navigate: Navigate; pending: boolean } | null>(null);

/** navigate(href) without a full reload (outside <SoftNav>: a client navigation, not dimmed). */
export function useSoftNavigate(): Navigate {
  const ctx = useContext(SoftNavContext);
  const router = useRouter();
  return ctx?.navigate ?? ((href: string) => router.push(href, { scroll: false }));
}

/**
 * Wraps a page area. Links marked `data-soft` (including SVG links) inside it navigate in place.
 */
export function SoftNav({ children, className }: { children: ReactNode; className?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const navigate = useCallback<Navigate>(
    (href) => startTransition(() => router.push(href, { scroll: false })),
    [router],
  );

  function onClick(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest("a[data-soft]");
    const href = link?.getAttribute("href");
    if (!href || !href.startsWith("/")) return;
    event.preventDefault();
    navigate(href);
  }

  return (
    <SoftNavContext value={{ navigate, pending }}>
      {/* Clicks bubble up from the real links inside, which stay keyboard-focusable. */}
      <div
        onClick={onClick}
        aria-busy={pending || undefined}
        className={cn(
          "transition-opacity duration-200",
          pending && "pointer-events-none opacity-60",
          className,
        )}
      >
        {children}
      </div>
    </SoftNavContext>
  );
}

/** The query string a GET form would send, without empty fields. */
export function formQuery(form: HTMLFormElement, clean?: (p: URLSearchParams) => void): string {
  const params = new URLSearchParams();
  for (const [key, value] of new FormData(form)) {
    if (typeof value === "string" && value !== "") params.append(key, value);
  }
  clean?.(params);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

/**
 * A GET form that navigates in place. With `autoSubmit`, picking from a dropdown, ticking a box or
 * choosing a date applies at once (ADR-093, ADR-109).
 */
export function SoftGetForm({
  action,
  autoSubmit = false,
  clean,
  onChange,
  ...props
}: Omit<ComponentProps<"form">, "action" | "method"> & {
  action: string;
  autoSubmit?: boolean;
  /** Tidies the query before navigating (e.g. drops fields the current choice ignores). */
  clean?: (params: URLSearchParams) => void;
}) {
  const navigate = useSoftNavigate();
  return (
    <form
      {...props}
      method="get"
      action={action}
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        navigate(`${action}${formQuery(event.currentTarget, clean)}`);
      }}
      onChange={(event) => {
        onChange?.(event);
        if (!autoSubmit || event.defaultPrevented) return;
        const t = event.target;
        if (
          t instanceof HTMLSelectElement ||
          (t instanceof HTMLInputElement &&
            (t.type === "checkbox" || (t.type === "date" && t.value !== "" && t.validity.valid)))
        ) {
          event.currentTarget.requestSubmit();
        }
      }}
    />
  );
}
