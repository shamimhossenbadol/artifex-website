"use client";
// The coupon a one-time review link earned (ADR-125, ADR-126), drawn as a ticket: a dark stub
// with the offer, a perforation, then the code with Copy and how to use it. The discount itself
// stays hidden: our team reveals it once, at the next purchase. `CouponDialog` shows the ticket
// centred over the page right after the review is sent; a used link shows it in the page.
import { Check, Copy, Gift, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { COUPON_MAX_PERCENT } from "@/lib/review-coupons";
import { cn } from "@/lib/utils";

/** Short enough for one line each on a 320 px phone. */
const STEPS = [
  "Screenshot or copy this code.",
  "Show it on your next purchase.",
  "We reveal your discount once.",
];

export function CouponTicket({
  code,
  title = "Your coupon",
  action,
  className,
}: {
  code: string;
  title?: string;
  /** A control for the stub's top-right corner (the dialog's close button). */
  action?: ReactNode;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // No clipboard (old browser or no permission): the code is on screen to write down.
    }
  };

  return (
    <div className={cn("bg-surface w-full overflow-hidden rounded-2xl", className)}>
      {/* Stub */}
      <div className="bg-espresso relative overflow-hidden px-6 pt-7 pb-6 text-center text-white">
        <div
          aria-hidden
          className="bg-gold/20 pointer-events-none absolute -top-20 left-1/2 size-56 -translate-x-1/2 rounded-full blur-3xl"
        />
        {action && <div className="absolute top-3 right-3">{action}</div>}
        <div className="relative flex flex-col items-center">
          <span className="border-gold/40 bg-gold/15 text-gold inline-flex size-12 items-center justify-center rounded-full border">
            <Gift aria-hidden strokeWidth={1.5} className="size-5" />
          </span>
          <p className="text-gold mt-4 text-[11px] font-medium tracking-[0.2em] uppercase">
            A thank-you from Artifex
          </p>
          <h2 className="mt-1.5 font-serif text-[1.75rem] leading-tight font-medium text-white">
            {title}
          </h2>
          <p className="text-espresso-muted mt-1 text-sm">
            Up to <span className="text-gold font-semibold">{COUPON_MAX_PERCENT}% off</span> your
            next purchase
          </p>
        </div>
      </div>

      {/* Perforation */}
      <div aria-hidden className="border-line mx-5 mt-4 border-t-2 border-dashed" />

      <div className="px-5 pt-4 pb-6 sm:px-6">
        <p className="text-muted text-center text-[11px] font-medium tracking-[0.2em] uppercase">
          Your code
        </p>
        <p
          aria-label={`Coupon code ${code.split("").join(" ")}`}
          className="border-gold/60 bg-bg text-ink mt-2 rounded-xl border border-dashed px-3 py-3.5 text-center font-mono text-[1.375rem] font-semibold tracking-[0.08em] select-all min-[380px]:text-2xl"
        >
          {code}
        </p>
        <button
          type="button"
          onClick={copy}
          className={cn(
            "focus-visible:focus-ring mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold transition-[background-color,transform] duration-200 active:scale-[0.98]",
            copied ? "bg-success text-white" : "bg-espresso text-gold",
          )}
        >
          {copied ? (
            <Check aria-hidden strokeWidth={2.25} className="size-4" />
          ) : (
            <Copy aria-hidden strokeWidth={2} className="size-4" />
          )}
          {copied ? "Copied" : "Copy code"}
        </button>
        <p role="status" className="sr-only">
          {copied ? "Coupon code copied." : ""}
        </p>

        <ol className="mx-auto mt-5 flex w-fit flex-col gap-2 text-left">
          {STEPS.map((step, i) => (
            <li
              key={step}
              className="text-ink-soft flex items-center gap-2.5 text-[13px] leading-5 whitespace-nowrap"
            >
              <span
                aria-hidden
                className="bg-sand text-walnut inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
              >
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** The ticket centred over the page, opened as soon as it mounts. */
export function CouponDialog({ code, onClose }: { code: string; onClose?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label="Your coupon"
      onClose={onClose}
      onClick={(e) => {
        // A tap on the dimmed area outside the ticket closes it.
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className="backdrop:bg-espresso/75 animate-rise m-auto max-h-[calc(100dvh-2rem)] w-[min(24rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain bg-transparent p-0"
    >
      <CouponTicket
        code={code}
        title="Here's your coupon"
        action={
          <button
            type="button"
            onClick={() => ref.current?.close()}
            className="focus-visible:focus-ring inline-flex size-9 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <X aria-hidden strokeWidth={1.75} className="size-4" />
            <span className="sr-only">Close</span>
          </button>
        }
      />
    </dialog>
  );
}
