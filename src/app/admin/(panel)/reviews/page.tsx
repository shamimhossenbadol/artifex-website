import { ExternalLink, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader, AdminPanel } from "@/components/admin/AdminPageHeader";
import { ReviewRowActions } from "@/components/admin/reviews/ReviewRowActions";
import { SoftNav } from "@/components/admin/SoftNav";
import { Stars } from "@/components/reviews/Stars";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Pagination } from "@/components/ui/Pagination";
import {
  adminReviewQuerySchema,
  formatReviewDate,
  reviewerInitials,
  type ReviewStatus,
} from "@/lib/reviews";
import { cn } from "@/lib/utils";
import { requireAdmin } from "@/server/services/auth.service";
import { listAdminReviews } from "@/server/services/review-admin.service";

export const metadata: Metadata = { title: "Reviews" };

type Tab = "pending" | "approved" | "rejected" | undefined;

const TABS: { key: Tab; label: string; status?: ReviewStatus }[] = [
  { key: "pending", label: "Pending", status: "PENDING" },
  { key: "approved", label: "Approved", status: "APPROVED" },
  { key: "rejected", label: "Rejected", status: "REJECTED" },
  { key: undefined, label: "All" },
];

function listHref(tab: Tab, page = 1): string {
  const params = new URLSearchParams();
  if (tab) params.set("status", tab);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/admin/reviews?${qs}` : "/admin/reviews";
}

const STATUS_LABEL: Record<ReviewStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

/** Status pill colours: a dot and a soft tint. */
const STATUS_TONE: Record<ReviewStatus, string> = {
  PENDING: "bg-gold/15 text-gold-dark [--dot:var(--color-gold)]",
  APPROVED: "bg-success/10 text-success [--dot:var(--color-success)]",
  REJECTED: "bg-danger/10 text-danger [--dot:var(--color-danger)]",
};

/**
 * Review moderation (ADR-104, ADR-109): status tabs, then one card per review, newest first, 20 per
 * page. Tabs and pages load in place (no page reload).
 */
export default async function ReviewsAdminPage({ searchParams }: PageProps<"/admin/reviews">) {
  await requireAdmin();
  const query = adminReviewQuerySchema.parse(await searchParams);
  const tab = TABS.find((t) => t.key === query.status) ?? TABS[3];
  const list = await listAdminReviews(tab?.status, query.page);
  const all = list.counts.PENDING + list.counts.APPROVED + list.counts.REJECTED;
  const tabKey = tab?.key;

  return (
    <>
      <AdminPageHeader
        title="Reviews"
        action={
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/review"
              target="_blank"
              className="text-small text-ink-soft hover:text-ink inline-flex min-h-11 items-center gap-1 underline underline-offset-4"
            >
              Customer review page
              <ExternalLink aria-hidden strokeWidth={1.5} className="size-4" />
            </Link>
            <ButtonLink href="/admin/reviews/new">
              <Plus aria-hidden strokeWidth={1.5} className="size-4" />
              Add review
            </ButtonLink>
          </div>
        }
      />

      <SoftNav>
        <nav aria-label="Review status" className="mb-4 flex flex-wrap gap-2">
          {TABS.map((t) => {
            const count = t.status ? list.counts[t.status] : all;
            const active = t.key === tabKey;
            return (
              <a
                key={t.label}
                href={listHref(t.key)}
                data-soft
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors",
                  active
                    ? "border-ink bg-ink text-bg"
                    : "border-line bg-surface text-ink-soft hover:border-ink hover:text-ink",
                )}
              >
                {t.label}
                <span className="tabular-nums opacity-70">{count}</span>
              </a>
            );
          })}
        </nav>

        {list.rows.length === 0 ? (
          <AdminPanel>
            <p className="text-muted">
              {tabKey === "pending"
                ? "No reviews waiting. You're all caught up."
                : "No reviews here."}
            </p>
          </AdminPanel>
        ) : (
          <ul className="admin-stagger grid gap-4 xl:grid-cols-2">
            {list.rows.map((review) => (
              <li key={review.id} className="admin-card admin-lift flex flex-col p-5 sm:p-6">
                <div className="flex items-start gap-3.5">
                  <span
                    aria-hidden
                    className="bg-walnut text-bg ring-sand ring-offset-surface inline-flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold tracking-wide ring-2 ring-offset-2"
                  >
                    {reviewerInitials(review.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <Link
                        href={`/admin/reviews/${review.id}`}
                        className="text-ink truncate font-semibold tracking-tight hover:underline"
                      >
                        {review.name}
                      </Link>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
                          STATUS_TONE[review.status],
                        )}
                      >
                        <span aria-hidden className="size-1.5 rounded-full bg-(--dot)" />
                        {STATUS_LABEL[review.status]}
                      </span>
                      {review.isFeatured && (
                        <span className="border-gold/60 text-gold-dark rounded-full border px-2.5 py-0.5 text-xs font-medium">
                          Featured
                        </span>
                      )}
                    </div>
                    <p className="text-small text-muted mt-0.5 truncate">
                      {review.product ? review.product.title : "General review"} ·{" "}
                      {formatReviewDate(review.createdAt)} ·{" "}
                      {review.source === "admin" ? "Added by admin" : "From the website"}
                    </p>
                  </div>
                </div>

                <div className="bg-bg mt-4 flex-1 rounded-lg px-4 py-3.5">
                  <Stars rating={review.rating} tone="gold" className="gap-1" />
                  <p className="text-ink mt-2 line-clamp-4 leading-relaxed whitespace-pre-line">
                    {review.message}
                  </p>
                </div>

                <div className="mt-4">
                  <ReviewRowActions
                    id={review.id}
                    name={review.name}
                    status={review.status}
                    isFeatured={review.isFeatured}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pagination
          page={list.page}
          pageCount={list.pageCount}
          hrefFor={(p) => listHref(tabKey, p)}
        />
      </SoftNav>
    </>
  );
}
