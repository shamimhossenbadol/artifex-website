"use client";
// The coupon a one-time review link earned (ADR-125): the code, a copy button, and how to use it.
// The discount itself stays hidden: our team reveals it once, at the next purchase.
import { Check, Copy, Gift } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { COUPON_MAX_PERCENT } from "@/lib/review-coupons";

export function CouponCard({ code, again = false }: { code: string; again?: boolean }) {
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
    <div className="bg-espresso relative overflow-hidden rounded-md px-6 py-12 text-center text-white md:px-12 md:py-16">
      <div
        aria-hidden
        className="bg-gold/20 pointer-events-none absolute -top-24 -right-16 size-64 rounded-full blur-3xl"
      />
      <div className="relative flex flex-col items-center">
        <span className="border-gold/30 bg-gold/15 text-gold inline-flex size-14 items-center justify-center rounded-full border">
          <Gift aria-hidden strokeWidth={1.5} className="size-6" />
        </span>
        <h2 className="text-h2 mt-5 text-white">
          {again ? "Your coupon" : "Thank you! Here's your coupon"}
        </h2>
        <p className="text-espresso-muted mt-3 max-w-md text-[15px] leading-relaxed">
          Up to {COUPON_MAX_PERCENT}% off your next purchase at Artifex.
        </p>

        <div className="border-gold/40 mt-7 flex w-full max-w-sm items-center gap-2 rounded-md border border-dashed bg-white/5 p-2 pl-4">
          <p
            aria-label={`Coupon code ${code.split("").join(" ")}`}
            className="text-gold flex-1 text-left font-mono text-xl font-semibold tracking-[0.12em] select-all md:text-2xl"
          >
            {code}
          </p>
          <button
            type="button"
            onClick={copy}
            className="bg-gold text-espresso focus-visible:focus-ring inline-flex h-11 shrink-0 items-center gap-2 rounded-md px-4 text-sm font-semibold transition-transform active:scale-95"
          >
            {copied ? (
              <Check aria-hidden strokeWidth={2} className="size-4" />
            ) : (
              <Copy aria-hidden strokeWidth={2} className="size-4" />
            )}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <p role="status" className="sr-only">
          {copied ? "Coupon code copied." : ""}
        </p>

        <ul className="text-espresso-muted mt-7 flex max-w-md flex-col gap-2 text-left text-sm leading-relaxed">
          <li>• Take a screenshot or copy the code to keep it.</li>
          <li>• Show it to our team when you buy next time.</li>
          <li>
            • Your discount is revealed at the counter, and the code works once. Keep it private.
          </li>
        </ul>

        <Link
          href="/products"
          className="tracking-button focus-visible:focus-ring hover:text-espresso mt-8 inline-flex h-11 items-center rounded-md border border-white/30 px-6 text-sm font-medium text-white transition-colors hover:bg-white"
        >
          Browse furniture
        </Link>
      </div>
    </div>
  );
}
