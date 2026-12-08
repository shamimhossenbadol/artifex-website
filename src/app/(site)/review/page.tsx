import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewForm } from "@/components/reviews/ReviewForm";
import { ReviewIntro } from "@/components/reviews/ReviewIntro";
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
    <div aria-hidden className="border-line overflow-hidden rounded-xl border">
      <Skeleton className="h-40 rounded-none" />
      <div className="p-4 md:p-10">
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-11" />
          <Skeleton className="h-11" />
        </div>
        <Skeleton className="mt-8 h-36" />
      </div>
    </div>
  );
}

export default function ReviewPage({ searchParams }: PageProps<"/review">) {
  return (
    <Container className="pt-8 pb-12 md:py-20">
      <div className="mx-auto max-w-2xl">
        <ReviewIntro />
        <Suspense fallback={<FormSkeleton />}>
          <Form searchParams={searchParams} />
        </Suspense>
      </div>
    </Container>
  );
}
