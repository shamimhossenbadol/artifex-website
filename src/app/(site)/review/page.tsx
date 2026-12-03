import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewForm } from "@/components/reviews/ReviewForm";
import { Container } from "@/components/ui/Container";
import { Skeleton } from "@/components/ui/Skeleton";
import { reviewListQuerySchema } from "@/lib/reviews";
import { getReviewFormProducts } from "@/server/services/review.service";

// The collect page (ADR-104): shared as a link after delivery, so it stays out of search results.
export const metadata: Metadata = {
  title: "Write a review",
  description: "Tell us how you're enjoying your Artifex furniture.",
  robots: { index: false, follow: true },
  alternates: { canonical: "/review" },
};

async function Form({ searchParams }: Pick<PageProps<"/review">, "searchParams">) {
  const { product } = reviewListQuerySchema.parse(await searchParams);
  const groups = await getReviewFormProducts();
  // ?product=<slug> preselects the piece (links from product pages and WhatsApp follow-ups).
  const slugMatch = product
    ? groups.flatMap((g) => g.products).find((p) => p.slug === product)
    : undefined;
  return (
    <ReviewForm
      products={groups.map((g) => ({
        category: g.category,
        products: g.products.map(({ id, title }) => ({ id, title })),
      }))}
      defaultProductId={slugMatch?.id ?? null}
    />
  );
}

function FormSkeleton() {
  return (
    <div aria-hidden className="md:border-line md:rounded-md md:border md:p-10">
      <Skeleton className="h-6 w-64" />
      <Skeleton className="mt-5 h-12 w-72" />
      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
      </div>
      <Skeleton className="mt-8 h-36" />
    </div>
  );
}

export default function ReviewPage({ searchParams }: PageProps<"/review">) {
  return (
    <Container className="pt-6 pb-10 md:py-20">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6 text-center md:mb-12">
          <p className="text-eyebrow text-walnut">Your review</p>
          <h1 className="text-h1 mt-3">Loved your new piece?</h1>
          <p className="text-body md:text-body-lg text-ink-soft mx-auto mt-3 max-w-xl md:mt-4">
            A few words from you help other families in Dhaka choose with confidence. It takes less
            than a minute.
          </p>
        </header>
        <Suspense fallback={<FormSkeleton />}>
          <Form searchParams={searchParams} />
        </Suspense>
      </div>
    </Container>
  );
}
