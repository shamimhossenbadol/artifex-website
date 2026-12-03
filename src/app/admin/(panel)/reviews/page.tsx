import { ExternalLink, Pencil, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader, AdminPanel } from "@/components/admin/AdminPageHeader";
import { ReviewRowActions } from "@/components/admin/reviews/ReviewRowActions";
import { Stars } from "@/components/reviews/Stars";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Pagination } from "@/components/ui/Pagination";
import { adminReviewQuerySchema, formatReviewDate, type ReviewStatus } from "@/lib/reviews";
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

const ICON_LINK =
  "text-ink-soft hover:text-ink hover:bg-sand inline-flex size-11 items-center justify-center rounded-md transition-colors duration-200";

/** Review moderation (ADR-104): a status tab, newest first, 20 per page. */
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

      <nav aria-label="Review status" className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => {
          const count = t.status ? list.counts[t.status] : all;
          const active = t.key === tabKey;
          return (
            <Link
              key={t.label}
              href={listHref(t.key)}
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
            </Link>
          );
        })}
      </nav>

      <AdminPanel className="sm:p-3">
        {list.rows.length === 0 ? (
          <p className="text-muted p-3">
            {tabKey === "pending"
              ? "No reviews waiting. You're all caught up."
              : "No reviews here."}
          </p>
        ) : (
          <ul className="admin-stagger divide-line flex flex-col divide-y">
            {list.rows.map((review) => (
              <li
                key={review.id}
                className="hover:bg-bg flex flex-col gap-3 rounded-lg p-3 transition-colors duration-200 lg:flex-row lg:items-start lg:gap-6"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Stars rating={review.rating} />
                    <Link
                      href={`/admin/reviews/${review.id}`}
                      className="text-ink font-semibold tracking-tight hover:underline"
                    >
                      {review.name}
                    </Link>
                    {tabKey === undefined && (
                      <Badge variant={review.status === "APPROVED" ? "new" : "neutral"}>
                        {STATUS_LABEL[review.status]}
                      </Badge>
                    )}
                    {review.isFeatured && <Badge variant="neutral">Featured</Badge>}
                  </div>
                  <p className="text-ink-soft mt-1.5 line-clamp-3 whitespace-pre-line">
                    {review.message}
                  </p>
                  <p className="text-small text-muted mt-1.5">
                    {review.product ? review.product.title : "General review"} ·{" "}
                    {formatReviewDate(review.createdAt)} ·{" "}
                    {review.source === "admin" ? "Added by admin" : "From the website"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <ReviewRowActions
                    id={review.id}
                    name={review.name}
                    status={review.status}
                    isFeatured={review.isFeatured}
                  />
                  <Link href={`/admin/reviews/${review.id}`} className={ICON_LINK}>
                    <Pencil aria-hidden strokeWidth={1.5} className="size-5" />
                    <span className="sr-only">Edit review by {review.name}</span>
                  </Link>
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
      </AdminPanel>
    </>
  );
}
