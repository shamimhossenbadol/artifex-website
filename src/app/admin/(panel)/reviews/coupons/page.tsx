import { ArrowLeft, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { AdminPanel } from "@/components/admin/AdminPageHeader";
import { CouponsSwitch, RevealCouponButton } from "@/components/admin/reviews/CouponControls";
import { SoftGetForm, SoftNav } from "@/components/admin/SoftNav";
import { Stars } from "@/components/reviews/Stars";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { COUPON_TIERS, INVITE_DAYS } from "@/lib/review-coupons";
import { formatReviewDate } from "@/lib/reviews";
import { requireAdmin } from "@/server/services/auth.service";
import { getCouponsPage, type CouponVM } from "@/server/services/review-coupon.service";

export const metadata: Metadata = { title: "Review coupons" };

const querySchema = z.object({
  code: z.preprocess(
    (v) => (Array.isArray(v) ? v[0] : v),
    z
      .string()
      .trim()
      .max(40)
      .optional()
      .transform((v) => (v ? v : undefined))
      .catch(undefined),
  ),
});

function CouponStatus({ coupon }: { coupon: CouponVM }) {
  return coupon.revealedAt ? (
    <span className="bg-sand text-ink-soft inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium">
      Used {formatReviewDate(coupon.revealedAt)} · {coupon.percent}% off
    </span>
  ) : (
    <span className="bg-success/10 text-success inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium">
      <span aria-hidden className="bg-success size-1.5 rounded-full" />
      Not used · discount hidden
    </span>
  );
}

function CouponCardAdmin({ coupon }: { coupon: CouponVM }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="text-ink font-mono text-2xl font-semibold tracking-[0.08em]">{coupon.code}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <CouponStatus coupon={coupon} />
        </div>
        <p className="text-small text-muted mt-2">
          Earned {formatReviewDate(coupon.createdAt)} · link from {coupon.salesman}
          {coupon.review && (
            <>
              {" · "}
              <Link
                href={`/admin/reviews/${coupon.review.id}`}
                className="text-walnut hover:underline"
              >
                review by {coupon.review.name}
              </Link>
            </>
          )}
        </p>
      </div>
      {coupon.revealedAt ? (
        <p className="text-h2 text-ink shrink-0 font-semibold tabular-nums">
          {coupon.percent}% <span className="text-muted text-base font-normal">off</span>
        </p>
      ) : (
        <RevealCouponButton code={coupon.code} />
      )}
    </div>
  );
}

/**
 * Review coupons (ADR-125): the on/off switch, a code lookup with the one-time Reveal, and the
 * latest coupons. A coupon's discount is never shown before it's revealed, and revealing uses it.
 */
export default async function CouponsAdminPage({
  searchParams,
}: PageProps<"/admin/reviews/coupons">) {
  await requireAdmin();
  const { code } = querySchema.parse(await searchParams);
  const page = await getCouponsPage(code);
  const odds = COUPON_TIERS.map((t, i) => {
    const share = t.upTo - (COUPON_TIERS[i - 1]?.upTo ?? 0);
    return `${share}% of customers get ${t.min}–${t.max}%`;
  }).join(", ");

  return (
    <SoftNav>
      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 lg:mb-6">
        <Link
          href="/admin/reviews"
          className="border-line bg-surface text-ink-soft hover:border-ink hover:text-ink focus-visible:focus-ring inline-flex size-10 items-center justify-center rounded-full border transition-colors duration-200"
        >
          <ArrowLeft aria-hidden strokeWidth={1.5} className="size-4" />
          <span className="sr-only">Back to reviews</span>
        </Link>
        <h1 className="text-h3 text-ink font-semibold tracking-tight">Review coupons</h1>
        <p className="text-small text-muted">
          {page.counts.total} earned · {page.counts.revealed} used
        </p>
        <div className="ml-auto">
          <CouponsSwitch enabled={page.enabled} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <AdminPanel
          title="Check a coupon"
          hint="Type the code the customer shows you, then reveal the discount at the counter."
        >
          <SoftGetForm action="/admin/reviews/coupons" className="flex gap-2" role="search">
            <label htmlFor="coupon-code" className="sr-only">
              Coupon code
            </label>
            <Input
              id="coupon-code"
              name="code"
              defaultValue={code ?? ""}
              placeholder="AFX-7KQ2-M9TP"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={40}
              className="font-mono uppercase"
            />
            <Button type="submit" className="shrink-0">
              <Search aria-hidden strokeWidth={1.75} className="size-4" />
              Find
            </Button>
          </SoftGetForm>

          {page.found !== undefined && (
            <div className="border-line mt-5 border-t pt-5" role="status">
              {page.found === "invalid" ? (
                <p className="text-danger text-sm">
                  That isn&apos;t a coupon code. Codes look like AFX-7KQ2-M9TP.
                </p>
              ) : page.found === null ? (
                <p className="text-danger text-sm">No coupon with that code.</p>
              ) : (
                <CouponCardAdmin coupon={page.found} />
              )}
            </div>
          )}
        </AdminPanel>

        <AdminPanel title="How it works">
          <ul className="text-small text-ink-soft flex list-disc flex-col gap-2 pl-5">
            <li>
              After a sale, the salesman taps the gift button in the showroom app and the customer
              scans the QR. Each QR works for one review, for {INVITE_DAYS} days.
            </li>
            <li>
              The review waits in Pending like any other. The customer gets a code at once (while
              coupons are on).
            </li>
            <li>The discount is drawn at random: {odds}.</li>
            <li>
              It stays hidden until you reveal it here. Revealing uses the coupon: it can&apos;t be
              revealed or used again.
            </li>
            <li>The public review page (/review) never gives coupons.</li>
          </ul>
          {!page.enabled && (
            <p className="bg-gold/15 text-gold-dark mt-4 rounded-md px-3 py-2 text-sm">
              Coupons are off: invited reviews are still collected, without a coupon. Coupons
              already given can still be revealed.
            </p>
          )}
        </AdminPanel>
      </div>

      <AdminPanel title="Latest coupons" className="mt-4">
        {page.recent.length === 0 ? (
          <p className="text-muted">No coupons yet.</p>
        ) : (
          <ul className="divide-line -my-3 divide-y">
            {page.recent.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-3">
                <a
                  href={`/admin/reviews/coupons?code=${encodeURIComponent(c.code)}`}
                  data-soft
                  className="text-ink font-mono font-semibold tracking-[0.06em] hover:underline"
                >
                  {c.code}
                </a>
                <CouponStatus coupon={c} />
                <span className="text-small text-muted sm:ml-auto">
                  {formatReviewDate(c.createdAt)} · {c.salesman}
                </span>
                {c.review && <Stars rating={c.review.rating} tone="gold" className="gap-0.5" />}
              </li>
            ))}
          </ul>
        )}
      </AdminPanel>
    </SoftNav>
  );
}
