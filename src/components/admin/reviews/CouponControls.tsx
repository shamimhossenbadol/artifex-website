"use client";
// Review coupons in the admin (ADR-125): the on/off switch and the one-time Reveal button.
import { Eye } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { cn } from "@/lib/utils";
import {
  revealCouponAction,
  setCouponsEnabledAction,
} from "@/server/actions/review-coupon.actions";
import { ConfirmButton } from "../ConfirmButton";
import { useToast } from "../Toaster";

export function CouponsSwitch({ enabled }: { enabled: boolean }) {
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
          const result = await setCouponsEnabledAction(!enabled).catch(() => null);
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
        <span className="max-sm:sr-only">Coupons </span>
        {enabled ? "on" : "off"}
      </span>
    </button>
  );
}

export function RevealCouponButton({ code }: { code: string }) {
  const toast = useToast();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <ConfirmButton
      title={`Reveal ${code}?`}
      description="Only do this while the customer is buying. The discount shows once and the coupon is used: it can't be revealed or used again."
      confirmLabel="Reveal and use"
      disabled={pending}
      className="h-10 rounded-full px-5"
      onConfirm={() =>
        startTransition(async () => {
          const result = await revealCouponAction(code).catch(() => null);
          if (!result) toast.error("Something went wrong. Please try again.");
          else if (!result.ok) toast.error(result.error);
          else toast.success(result.message ?? "Revealed.");
          if (!result?.ok) router.refresh();
        })
      }
    >
      <Eye aria-hidden strokeWidth={1.75} className="size-4" />
      Reveal discount
    </ConfirmButton>
  );
}
