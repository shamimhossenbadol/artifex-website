import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CouponCard } from "@/components/reviews/CouponCard";
import { ReviewForm } from "@/components/reviews/ReviewForm";
import { Container } from "@/components/ui/Container";
import { Skeleton } from "@/components/ui/Skeleton";
import { COUPON_MAX_PERCENT, INVITE_DAYS } from "@/lib/review-coupons";
import { getInviteView } from "@/server/services/review-coupon.service";
import { getReviewFormProducts } from "@/server/services/review.service";

// The one-time review page (ADR-125): opened from the QR a salesman shows a buyer. The link is
// private, so it's never indexed and never sends itself to other sites as a referrer.
export const metadata: Metadata = {
  title: "Write a review",
  description: "Tell us how you're enjoying your Artifex furniture.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Props = PageProps<"/review/[token]">;

function Header({ coupon }: { coupon: boolean }) {
  return (
    <header className="mb-6 text-center md:mb-12">
      <p className="text-eyebrow text-walnut">Thank you for choosing Artifex</p>
      <h1 className="text-h1 mt-3">Loved your new piece?</h1>
      <p className="text-body md:text-body-lg text-ink-soft mx-auto mt-3 max-w-xl md:mt-4">
        {coupon
          ? `Share a few words and get a coupon for up to ${COUPON_MAX_PERCENT}% off your next purchase.`
          : "A few words from you help other families in Dhaka choose with confidence. It takes less than a minute."}
      </p>
    </header>
  );
}

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-line bg-surface mx-auto flex max-w-xl flex-col items-center rounded-md border px-6 py-14 text-center md:px-12">
      <h1 className="text-h2">{title}</h1>
      <p className="text-body text-ink-soft mt-3">{children}</p>
      <Link
        href="/products"
        className="bg-ink text-bg hover:bg-ink-soft tracking-button focus-visible:focus-ring mt-8 inline-flex h-11 items-center rounded-md px-6 text-sm font-medium transition-colors"
      >
        Browse furniture
      </Link>
    </div>
  );
}

async function InviteContent({ params }: Pick<Props, "params">) {
  const { token } = await params;
  const view = await getInviteView(token);

  if (view.state === "invalid") {
    return (
      <Message title="This link has expired">
        Review links work once and for {INVITE_DAYS} days. Ask our team for a new one, or{" "}
        <Link href="/review" className="text-walnut underline underline-offset-4">
          write a review here
        </Link>
        .
      </Message>
    );
  }
  if (view.state === "done") {
    return view.code ? (
      <div className="mx-auto max-w-2xl">
        <CouponCard code={view.code} again />
      </div>
    ) : (
      <Message title="Thanks, we've got your review">
        This link has already been used. Thank you for sharing your experience with us.
      </Message>
    );
  }

  const groups = await getReviewFormProducts();
  return (
    <>
      <Header coupon={view.couponsEnabled} />
      <ReviewForm
        products={groups.map((g) => ({
          category: g.category,
          products: g.products.map(({ id, title }) => ({ id, title })),
        }))}
        defaultProductId={null}
        invite={token}
      />
    </>
  );
}

function InviteSkeleton() {
  return (
    <div aria-hidden>
      <Skeleton className="mx-auto h-6 w-64" />
      <Skeleton className="mx-auto mt-5 h-12 w-72" />
      <Skeleton className="mt-10 h-40" />
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
      </div>
      <Skeleton className="mt-8 h-36" />
    </div>
  );
}

export default function InviteReviewPage({ params }: Props) {
  return (
    <Container className="pt-6 pb-10 md:py-20">
      <div className="mx-auto max-w-3xl">
        <Suspense fallback={<InviteSkeleton />}>
          <InviteContent params={params} />
        </Suspense>
      </div>
    </Container>
  );
}
