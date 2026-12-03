import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminForm } from "@/components/admin/AdminForm";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { ReviewFields } from "@/components/admin/reviews/ReviewFields";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { reviewIdSchema } from "@/lib/reviews";
import { toDhakaDateInput } from "@/lib/validation/home";
import { updateReviewAction } from "@/server/actions/review.actions";
import { requireAdmin } from "@/server/services/auth.service";
import {
  getAdminReviewProducts,
  getReviewForEdit,
  reviewDateInput,
} from "@/server/services/review-admin.service";

export const metadata: Metadata = { title: "Edit review" };

export default async function EditReviewPage({ params }: PageProps<"/admin/reviews/[id]">) {
  await requireAdmin();
  const id = reviewIdSchema.safeParse((await params).id);
  const [review, products] = await Promise.all([
    id.success ? getReviewForEdit(id.data) : null,
    getAdminReviewProducts(),
  ]);
  if (!review) notFound();

  return (
    <>
      <Breadcrumbs items={[{ label: "Reviews", href: "/admin/reviews" }, { label: review.name }]} />
      <AdminPageHeader
        title="Edit review"
        description={
          review.source === "admin"
            ? "Added by admin."
            : "Sent from the website. Fix typos if you like, but keep the customer's words."
        }
      />
      <div className="max-w-3xl">
        <AdminForm action={updateReviewAction} submitLabel="Save review" guardUnsaved>
          <ReviewFields
            review={review}
            products={products}
            date={reviewDateInput(review.createdAt)}
            today={toDhakaDateInput(new Date())}
          />
        </AdminForm>
      </div>
    </>
  );
}
