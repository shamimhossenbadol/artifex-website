// The heading of the review pages (ADR-104, ADR-126): gold stars, eyebrow, serif title and a
// short line; on a salesman's one-time link (ADR-125) a dark reward strip under it says what the
// review earns.
import { Gift, Star } from "lucide-react";
import { COUPON_MAX_PERCENT } from "@/lib/review-coupons";

export function ReviewIntro({ reward = false }: { reward?: boolean }) {
  return (
    <header className="mb-6 flex flex-col items-center text-center md:mb-10">
      <div aria-hidden className="text-gold flex gap-1">
        {[0, 1, 2, 3, 4].map((i) => (
          <Star key={i} strokeWidth={0} className="size-4 fill-current" />
        ))}
      </div>
      <p className="text-eyebrow text-walnut mt-3">
        {reward ? "Thank you for choosing Artifex" : "Your review"}
      </p>
      <h1 className="text-h1 mt-2 text-balance">Loved your new piece?</h1>
      <p className="text-body md:text-body-lg text-ink-soft mt-3 max-w-xl text-pretty">
        A few words from you help other families in Dhaka choose with confidence. It takes less than
        a minute.
      </p>

      {reward && (
        <div className="bg-espresso relative mt-6 flex w-full max-w-xl items-center gap-4 overflow-hidden rounded-xl p-4 text-left text-white sm:p-5">
          <div
            aria-hidden
            className="bg-gold/20 pointer-events-none absolute -top-16 -right-10 size-44 rounded-full blur-3xl"
          />
          <span className="border-gold/40 bg-gold/15 text-gold relative inline-flex size-11 shrink-0 items-center justify-center rounded-full border">
            <Gift aria-hidden strokeWidth={1.5} className="size-5" />
          </span>
          <div className="relative min-w-0 flex-1">
            <p className="text-gold text-[11px] font-medium tracking-[0.18em] uppercase">
              Your thank-you gift
            </p>
            <p className="mt-0.5 text-sm leading-snug text-white/90">
              Send your review to unlock a coupon for your next purchase.
            </p>
          </div>
          <p className="relative shrink-0 text-right">
            <span className="text-espresso-muted block text-[10px] tracking-[0.14em] uppercase">
              Up to
            </span>
            <span className="text-gold font-serif text-3xl leading-none font-semibold">
              {COUPON_MAX_PERCENT}%
            </span>
          </p>
        </div>
      )}
    </header>
  );
}
