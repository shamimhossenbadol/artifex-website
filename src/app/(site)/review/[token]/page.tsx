import { Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { CouponTicket } from "@/components/reviews/CouponCard";
import { ReviewForm } from "@/components/reviews/ReviewForm";
import { ReviewIntro } from "@/components/reviews/ReviewIntro";
import { Container } from "@/components/ui/Container";
import { Skeleton } from "@/components/ui/Skeleton";
import { INVITE_DAYS } from "@/lib/review-coupons";
import { getInviteView } from "@/server/services/review-coupon.service";
import { getReviewFormProducts } from "@/server/services/review.service";

// The one-time review page (ADR-125, ADR-126): opened from the QR a salesman shows a buyer. The
// link is private, so it's never indexed and never sends itself to other sites as a referrer.
export const metadata: Metadata = {
  title: "Write a review",
  description: "Tell us how you're enjoying your Artifex furniture.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Props = PageProps<"/review/[token]">;

/** A short centred card for links that can't take a review. */
function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-line bg-surface mx-auto flex max-w-md flex-col items-center rounded-xl border px-6 py-12 text-center">
      <span className="bg-sand text-walnut inline-flex size-12 items-center justify-center rounded-full">
        <Clock aria-hidden strokeWidth={1.5} className="size-5" />
      </span>
      <h1 className="text-h2 mt-5 text-balance">{title}</h1>
      <p className="text-body text-ink-soft mt-3 text-pretty">{children}</p>
      <Link
        href="/products"
        className="bg-ink text-bg hover:bg-ink-soft tracking-button focus-visible:focus-ring mt-8 inline-flex h-12 w-full items-center justify-center rounded-md px-6 text-sm font-medium transition-colors sm:w-auto"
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
      // A used link shows its coupon again, centred, until it's revealed.
      <div className="mx-auto flex min-h-[60dvh] w-full max-w-sm items-center">
        <CouponTicket code={view.code} className="border-line border" />
      </div>
    ) : (
      <Message title="We've got your review">
        This link has already been used. Thank you for sharing your experience with us.
      </Message>
    );
  }

  const groups = await getReviewFormProducts();
  return (
    <>
      <ReviewIntro reward={view.couponsEnabled} />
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
    <div aria-hidden className="flex flex-col items-center">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="mt-4 h-10 w-full max-w-72" />
      <Skeleton className="mt-4 h-12 w-full max-w-md" />
      <Skeleton className="mt-6 h-20 w-full max-w-xl rounded-xl" />
      <Skeleton className="mt-6 h-96 w-full rounded-xl" />
    </div>
  );
}

export default function InviteReviewPage({ params }: Props) {
  return (
    <Container className="pt-8 pb-12 md:py-20">
      <div className="mx-auto max-w-2xl">
        <Suspense fallback={<InviteSkeleton />}>
          <InviteContent params={params} />
        </Suspense>
      </div>
    </Container>
  );
}
