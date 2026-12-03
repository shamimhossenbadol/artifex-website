import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import {
  MAX_FEATURED_REVIEWS,
  RATING_LABELS,
  REVIEW_MESSAGE_MAX,
  REVIEW_NAME_MAX,
} from "@/lib/reviews";
import type { AdminReviewRow } from "@/server/services/review-admin.service";
import { AdminField, FormSection } from "../AdminForm";

type ProductGroup = { category: string; products: { id: number; title: string }[] };

/** Review fields (ADR-104), shared by the add and edit pages. */
export function ReviewFields({
  review,
  products,
  date,
  today,
}: {
  review: AdminReviewRow | null;
  products: ProductGroup[];
  /** The review's Dhaka day ("YYYY-MM-DD"), or today for a new one. */
  date: string;
  today: string;
}) {
  return (
    <>
      {review && <input type="hidden" name="id" value={review.id} />}

      <FormSection title="Review">
        <AdminField name="name" label="Customer name">
          <Input
            name="name"
            defaultValue={review?.name ?? ""}
            required
            maxLength={REVIEW_NAME_MAX}
          />
        </AdminField>
        <AdminField name="productId" label="Product" hint="Optional. Leave as a general review.">
          <Select name="productId" defaultValue={review?.productId ?? ""}>
            <option value="">General review</option>
            {products.map((group) => (
              <optgroup key={group.category} label={group.category}>
                {group.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </AdminField>
        <AdminField name="rating" label="Rating">
          <Select name="rating" defaultValue={String(review?.rating ?? 5)}>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {"★".repeat(n)} {n}: {RATING_LABELS[n - 1]}
              </option>
            ))}
          </Select>
        </AdminField>
        <AdminField name="message" label="Message">
          <Textarea
            name="message"
            rows={6}
            defaultValue={review?.message ?? ""}
            required
            maxLength={REVIEW_MESSAGE_MAX}
          />
        </AdminField>
        <AdminField name="reviewDate" label="Date shown" hint="Blank means today.">
          <Input name="reviewDate" type="date" defaultValue={date} max={today} />
        </AdminField>
      </FormSection>

      <FormSection title="Visibility">
        <AdminField name="status" label="Status">
          <Select name="status" defaultValue={review?.status ?? "APPROVED"}>
            <option value="APPROVED">Approved: shown on the website</option>
            <option value="PENDING">Pending: waiting for a decision</option>
            <option value="REJECTED">Rejected: hidden</option>
          </Select>
        </AdminField>
        <label className="text-small flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            name="isFeatured"
            defaultChecked={review?.isFeatured ?? false}
            className="accent-ink size-4"
          />
          Feature on the homepage (up to {MAX_FEATURED_REVIEWS}; approved reviews only)
        </label>
      </FormSection>
    </>
  );
}
