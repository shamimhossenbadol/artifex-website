// The admin Coupons page (ADR-125, redesigned in ADR-126): header with the on/off switch, three
// counters, a soft sand "Check a coupon" card whose result is a ticket with the one-time Reveal, and
// the latest coupons. Mobile first: everything stacks at 360 px, nothing scrolls sideways.
import { ArrowLeft, CircleCheck, Gift, Search, Ticket, TicketCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Stars } from "@/components/reviews/Stars";
import { formatReviewDate } from "@/lib/reviews";
import { cn } from "@/lib/utils";
import type { CouponsPage, CouponVM } from "@/server/services/review-coupon.service";
import { SoftGetForm, SoftNav } from "../SoftNav";
import { CouponsSwitch, RevealCouponButton } from "./CouponControls";

function StatusPill({ coupon, className }: { coupon: CouponVM; className?: string }) {
  return coupon.revealedAt ? (
    <span
      className={cn(
        "bg-sand text-ink-soft inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        className,
      )}
    >
      <CircleCheck aria-hidden strokeWidth={2} className="size-3.5" />
      Used · {coupon.percent}%
    </span>
  ) : (
    <span
      className={cn(
        "bg-success/10 text-success inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        className,
      )}
    >
      <span aria-hidden className="bg-success size-1.5 rounded-full" />
      Ready to use
    </span>
  );
}

function Stat({ label, value, icon }: { label: string; value: number; icon: ReactNode }) {
  return (
    <div className="admin-card flex flex-col gap-2 p-3.5 sm:p-5">
      <span className="text-muted flex items-center gap-1.5 text-xs font-medium sm:text-sm">
        {icon}
        {label}
      </span>
      <span className="text-ink text-2xl leading-none font-semibold tracking-tight tabular-nums sm:text-3xl">
        {value}
      </span>
    </div>
  );
}

/** The searched coupon as a ticket: code and status on top, a perforation, then the action. */
function ResultTicket({ coupon }: { coupon: CouponVM }) {
  return (
    <div className="bg-surface text-ink border-line shadow-card relative overflow-hidden rounded-xl border">
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-muted text-xs font-medium tracking-[0.14em] uppercase">Coupon</p>
          <StatusPill coupon={coupon} />
        </div>
        <p className="mt-2 font-mono text-[1.6rem] leading-tight font-semibold tracking-[0.06em] break-all sm:text-3xl">
          {coupon.code}
        </p>
        <p className="text-small text-muted mt-2">
          Earned {formatReviewDate(coupon.createdAt)} · {coupon.salesman}
          {coupon.review && (
            <>
              {" · "}
              <Link
                href={`/admin/reviews/${coupon.review.id}`}
                className="text-walnut font-medium hover:underline"
              >
                {coupon.review.name}&apos;s review
              </Link>
            </>
          )}
        </p>
      </div>

      {/* Perforation with notches cut into both sides. */}
      <div aria-hidden className="relative h-0">
        <span className="bg-sand border-line absolute -top-3 -left-3 size-6 rounded-full border" />
        <span className="bg-sand border-line absolute -top-3 -right-3 size-6 rounded-full border" />
        <span className="border-line absolute inset-x-5 top-0 border-t-2 border-dashed" />
      </div>

      <div className="p-5 sm:p-6">
        {coupon.revealedAt ? (
          <div className="flex items-end justify-between gap-4">
            <p className="text-small text-muted">
              Revealed {formatReviewDate(coupon.revealedAt)}. This coupon can&apos;t be used again.
            </p>
            <p className="text-ink shrink-0 text-5xl leading-none font-semibold tracking-tight tabular-nums">
              {coupon.percent}
              <span className="text-gold-dark text-2xl">%</span>
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-small text-muted">
              The discount is hidden. Reveal it while the customer is buying: it shows once.
            </p>
            <RevealCouponButton code={coupon.code} />
          </div>
        )}
      </div>
    </div>
  );
}

export function CouponsView({ page, code }: { page: CouponsPage; code: string | undefined }) {
  const waiting = page.counts.total - page.counts.revealed;
  return (
    <SoftNav className="mx-auto flex max-w-5xl flex-col gap-4 sm:gap-5">
      <header className="flex items-center gap-3">
        <Link
          href="/admin/reviews"
          className="border-line bg-surface text-ink-soft hover:border-ink hover:text-ink focus-visible:focus-ring inline-flex size-10 shrink-0 items-center justify-center rounded-full border transition-colors duration-200"
        >
          <ArrowLeft aria-hidden strokeWidth={1.5} className="size-4" />
          <span className="sr-only">Back to reviews</span>
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-h3 text-ink leading-tight font-semibold tracking-tight">Coupons</h1>
          <p className="text-small text-muted truncate">Rewards for verified reviews</p>
        </div>
        <CouponsSwitch enabled={page.enabled} />
      </header>

      {!page.enabled && (
        <p className="bg-gold/15 text-gold-dark rounded-xl px-4 py-3 text-sm">
          Coupons are off. Reviews from salesmen&apos;s links are still collected, without a coupon.
          Coupons already given can still be revealed.
        </p>
      )}

      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <Stat
          label="Earned"
          value={page.counts.total}
          icon={<Gift aria-hidden strokeWidth={1.75} className="text-gold-dark size-4" />}
        />
        <Stat
          label="Ready"
          value={waiting}
          icon={<Ticket aria-hidden strokeWidth={1.75} className="text-success size-4" />}
        />
        <Stat
          label="Used"
          value={page.counts.revealed}
          icon={<TicketCheck aria-hidden strokeWidth={1.75} className="text-muted size-4" />}
        />
      </div>

      <section
        aria-labelledby="check-title"
        className="bg-sand border-gold/25 relative overflow-hidden rounded-[0.875rem] border p-5 sm:p-8"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-20 size-72 rounded-full bg-white/70 blur-3xl"
        />
        <div className="relative">
          <p className="text-gold-dark text-xs font-medium tracking-[0.16em] uppercase">
            At the counter
          </p>
          <h2 id="check-title" className="text-ink mt-2 font-serif text-2xl sm:text-3xl">
            Check a coupon
          </h2>
          <p className="text-ink-soft mt-1 text-sm">Type the code the customer shows you.</p>

          <SoftGetForm
            action="/admin/reviews/coupons"
            role="search"
            className="mt-5 flex flex-col gap-2.5 sm:flex-row"
          >
            <label htmlFor="coupon-code" className="sr-only">
              Coupon code
            </label>
            <input
              id="coupon-code"
              name="code"
              defaultValue={code ?? ""}
              placeholder="AFX-7KQ2-M9TP"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={40}
              className="text-ink placeholder:text-muted/70 border-line focus:border-walnut focus:outline-walnut h-13 w-full min-w-0 rounded-xl border bg-white px-4 font-mono text-lg tracking-[0.08em] uppercase focus:outline-2 focus:outline-offset-2"
            />
            <button
              type="submit"
              className="bg-walnut hover:bg-walnut-dark focus-visible:focus-ring inline-flex h-13 shrink-0 items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold text-white transition-colors"
            >
              <Search aria-hidden strokeWidth={2} className="size-4" />
              Find coupon
            </button>
          </SoftGetForm>

          {page.found !== undefined && (
            <div className="mt-5" role="status">
              {page.found === "invalid" || page.found === null ? (
                <p className="bg-danger/10 text-danger rounded-xl px-4 py-3 text-sm">
                  {page.found === null
                    ? "No coupon with that code. Check it with the customer."
                    : "That isn't a coupon code. Codes look like AFX-7KQ2-M9TP."}
                </p>
              ) : (
                <ResultTicket coupon={page.found} />
              )}
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="latest-title" className="admin-card overflow-hidden">
        <h2
          id="latest-title"
          className="border-line text-ink border-b px-5 py-4 text-[15px] font-semibold tracking-tight sm:px-6"
        >
          Latest coupons
        </h2>
        {page.recent.length === 0 ? (
          <p className="text-muted px-5 py-8 text-center text-sm sm:px-6">
            No coupons yet. They appear here when a customer reviews from a salesman&apos;s QR.
          </p>
        ) : (
          <ul className="divide-line divide-y">
            {page.recent.map((c) => (
              <li key={c.id}>
                <a
                  href={`/admin/reviews/coupons?code=${encodeURIComponent(c.code)}`}
                  data-soft
                  className="hover:bg-bg focus-visible:focus-ring grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-5 py-3.5 transition-colors sm:grid-cols-[minmax(0,14rem)_auto_1fr_auto] sm:px-6"
                >
                  <span className="text-ink truncate font-mono text-[15px] font-semibold tracking-[0.05em]">
                    {c.code}
                  </span>
                  <StatusPill coupon={c} className="justify-self-end sm:justify-self-start" />
                  <span className="text-small text-muted truncate sm:text-right">
                    {formatReviewDate(c.createdAt)} · {c.salesman}
                  </span>
                  <span className="justify-self-end">
                    {c.review ? (
                      <Stars rating={c.review.rating} tone="gold" size="size-3.5" />
                    ) : (
                      <span className="text-muted text-xs">Review deleted</span>
                    )}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </SoftNav>
  );
}
