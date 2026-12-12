"use client";
// An on/off switch that saves as soon as it's clicked (review coupons ADR-125, sales bump ADR-137).
// The server action returns a toast message; the page refreshes from the server on failure.
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/utils";
import { useToast } from "./Toaster";

type Props = {
  enabled: boolean;
  /** Short name read before "on"/"off"; hidden on phones when `hideLabelOnPhone`. */
  label: string;
  hideLabelOnPhone?: boolean;
  action: (enabled: boolean) => Promise<ActionResult>;
};

export function InstantSwitch({ enabled, label, hideLabelOnPhone = false, action }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await action(!enabled).catch(() => null);
          if (!result) toast.error("Something went wrong. Please try again.");
          else if (!result.ok) toast.error(result.error);
          else toast.success(result.message ?? "Saved.");
          if (!result?.ok) router.refresh();
        })
      }
      className="focus-visible:focus-ring inline-flex items-center gap-3 rounded-full disabled:opacity-60"
    >
      <span
        aria-hidden
        className={cn(
          "relative inline-flex h-7 w-12 shrink-0 rounded-full transition-colors duration-200",
          enabled ? "bg-success" : "bg-line",
        )}
      >
        <span
          className={cn(
            "bg-surface shadow-card absolute top-1 left-1 size-5 rounded-full transition-transform duration-200",
            enabled && "translate-x-5",
          )}
        />
      </span>
      <span className="text-ink text-sm font-medium">
        <span className={cn(hideLabelOnPhone && "max-sm:sr-only")}>{label} </span>
        {enabled ? "on" : "off"}
      </span>
    </button>
  );
}
