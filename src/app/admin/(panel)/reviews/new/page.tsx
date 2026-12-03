import type { Metadata } from "next";
import { AdminForm } from "@/components/admin/AdminForm";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { ReviewFields } from "@/components/admin/reviews/ReviewFields";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { toDhakaDateInput } from "@/lib/validation/home";
import { createReviewAction } from "@/server/actions/review.actions";
import { requireAdmin } from "@/server/services/auth.service";
import { getAdminReviewProducts } from "@/server/services/review-admin.service";

export const metadata: Metadata = { title: "Add review" };

export default async function NewReviewPage() {
  await requireAdmin();
  const products = await getAdminReviewProducts();
  const today = toDhakaDateInput(new Date());
  return (
    <>
      <Breadcrumbs
        items={[{ label: "Reviews", href: "/admin/reviews" }, { label: "Add review" }]}
      />
      <AdminPageHeader
        title="Add review"
        description="For reviews customers gave in person, by phone or on WhatsApp."
      />
      <div className="max-w-3xl">
        <AdminForm
          action={createReviewAction}
          submitLabel="Add review"
          redirectTo="/admin/reviews/{id}"
          guardUnsaved
        >
          <ReviewFields review={null} products={products} date={today} today={today} />
        </AdminForm>
      </div>
    </>
  );
}
