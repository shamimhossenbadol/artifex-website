"use client";
// Where the promo banners sit on the homepage (ADR-141): a segmented choice that saves on click,
// styled like the settings tab bar (ADR-093). Real radio buttons, so arrow keys work.
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import type { PromoPosition } from "@/lib/validation/home";
import { cn } from "@/lib/utils";
import { setPromoPositionAction } from "@/server/actions/home.actions";
import { useToast } from "../Toaster";

const OPTIONS: { value: PromoPosition; label: string }[] = [
  { value: "after-hero", label: "Under the slider" },
  { value: "after-categories", label: "Under the categories" },
  { value: "bottom", label: "Near the bottom" },
];

export function PromoPositionPicker({ position }: { position: PromoPosition }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(position);

  const choose = (value: PromoPosition) => {
    if (value === shown) return;
    startTransition(async () => {
      setShown(value);
      const result = await setPromoPositionAction(value).catch(() => null);
      if (!result) toast.error("Something went wrong. Please try again.");
      else if (!result.ok) toast.error(result.error);
      else toast.success(result.message ?? "Saved.");
      router.refresh();
    });
  };

  return (
    <fieldset className="flex flex-col gap-2" disabled={pending}>
      <legend className="text-small text-ink-soft mb-2 font-medium">Show the banners</legend>
      <div className="bg-sand flex w-full flex-col gap-1 rounded-lg p-1 sm:w-max sm:flex-row">
        {OPTIONS.map(({ value, label }) => (
          <label
            key={value}
            className={cn(
              "has-[:focus-visible]:focus-ring flex min-h-11 cursor-pointer items-center justify-center rounded-md px-4 text-sm font-medium transition-colors duration-200 ease-out",
              shown === value ? "bg-surface text-ink shadow-card" : "text-ink-soft hover:text-ink",
            )}
          >
            <input
              type="radio"
              name="promoPosition"
              value={value}
              checked={shown === value}
              onChange={() => choose(value)}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
