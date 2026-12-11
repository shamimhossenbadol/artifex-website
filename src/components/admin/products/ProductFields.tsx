import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { MAX_SALES_COUNT, MAX_SPECS, initialPriceType } from "@/lib/validation/product";
import { youtubeWatchUrl } from "@/lib/youtube";
import type { AdminProductRow, CategoryOption } from "@/server/services/product-admin.service";
import { AdminField, FormSection } from "../AdminForm";
import { MarkdownEditor } from "../MarkdownEditor";
import { PricingFields } from "./PricingFields";
import { SpecsEditor } from "./RowsEditor";
import { SeoFields } from "../SeoFields";

const CHECK = "text-small flex min-h-11 items-center gap-2";
const BOX = "accent-ink size-4";

/** Product form sections (07 §3.2), shared by the create and edit pages. Photos live apart. */
export function ProductFields({
  product,
  categories,
  defaultCategoryId,
}: {
  product: AdminProductRow | null;
  categories: CategoryOption[];
  defaultCategoryId?: number;
}) {
  const published = product?.status === "PUBLISHED";
  return (
    <>
      {product && <input type="hidden" name="id" value={product.id} />}

      <FormSection title="Basic info">
        <AdminField name="title" label="Title">
          <Input name="title" defaultValue={product?.title ?? ""} required maxLength={150} />
        </AdminField>
        <AdminField
          name="slug"
          label="Web address"
          hint={published ? undefined : "Leave blank to create it from the title."}
        >
          <Input
            name="slug"
            defaultValue={product?.slug ?? ""}
            maxLength={170}
            placeholder="oslo-3-seater-sofa"
            autoCapitalize="none"
            spellCheck={false}
          />
        </AdminField>
        <AdminField name="categoryId" label="Category">
          <Select
            name="categoryId"
            defaultValue={String(product?.categoryId ?? defaultCategoryId ?? "")}
            required
          >
            <option value="" disabled>
              Choose a category
            </option>
            {categories.map((c) => (
              <option key={c.id} value={c.id} data-slug={c.slug}>
                {c.name}
                {c.isActive ? "" : " (hidden)"}
              </option>
            ))}
          </Select>
        </AdminField>
        <AdminField
          name="description"
          label="Full description (optional)"
          hint="Formatting: **bold**, _italic_, ## heading, - list. Use Preview to check it."
        >
          <MarkdownEditor
            name="description"
            defaultValue={product?.description ?? ""}
            maxLength={20000}
          />
        </AdminField>
        <AdminField name="keywords" label="Search keywords (optional)">
          <Input name="keywords" defaultValue={product?.keywords ?? ""} maxLength={255} />
        </AdminField>
      </FormSection>

      <FormSection title="Pricing">
        <PricingFields
          regularPrice={product?.regularPrice ?? null}
          discountPrice={product?.discountPrice ?? null}
          maxPrice={product?.maxPrice ?? null}
          options={product?.priceOptions ?? []}
          categorySlug={product?.category.slug ?? null}
          defaultType={product ? initialPriceType(product) : "fixed"}
        />
      </FormSection>

      <FormSection title="Video">
        <AdminField name="youtubeUrl" label="YouTube video (optional)">
          <Input
            name="youtubeUrl"
            type="url"
            inputMode="url"
            defaultValue={product?.youtubeVideoId ? youtubeWatchUrl(product.youtubeVideoId) : ""}
            maxLength={300}
            placeholder="https://www.youtube.com/watch?v=…"
            autoCapitalize="none"
            spellCheck={false}
          />
        </AdminField>
      </FormSection>

      <FormSection
        title="Sales activity"
        description="A small card under the order buttons, such as “30 units sold in the last 30 days”."
      >
        <label className={CHECK}>
          <input
            type="checkbox"
            name="showSalesCount"
            defaultChecked={product?.showSalesCount ?? false}
            className={BOX}
          />
          Show the sales card on this product
        </label>
        <AdminField
          name="salesCount"
          label="Units sold in the last 30 days"
          hint="Update it yourself when the number changes. Hidden while the box above is off."
        >
          <Input
            name="salesCount"
            inputMode="numeric"
            pattern="[0-9,]*"
            defaultValue={product?.salesCount ? String(product.salesCount) : ""}
            maxLength={String(MAX_SALES_COUNT).length + 1}
            placeholder="30"
            className="max-w-40"
          />
        </AdminField>
      </FormSection>

      <FormSection title="Specifications">
        <SpecsEditor
          initial={product?.specs ?? []}
          max={MAX_SPECS}
          categories={categories.map(({ id, slug }) => ({ id, slug }))}
          fillDefaultsOnStart={!product}
        />
      </FormSection>

      <FormSection title="Visibility">
        <AdminField name="status" label="Status">
          <Select name="status" defaultValue={product?.status ?? "DRAFT"}>
            <option value="DRAFT">Draft</option>
            <option value="PUBLISHED">Published</option>
          </Select>
        </AdminField>
        <div className="flex flex-col">
          <label className={CHECK}>
            <input
              type="checkbox"
              name="isPopular"
              defaultChecked={product?.isPopular ?? false}
              className={BOX}
            />
            Popular (ranked higher in search and related products)
          </label>
          <label className={CHECK}>
            <input
              type="checkbox"
              name="isNewArrival"
              defaultChecked={product?.isNewArrival ?? false}
              className={BOX}
            />
            New arrival (badge + homepage “New arrivals”)
          </label>
        </div>
      </FormSection>

      <FormSection title="Search engines">
        <SeoFields
          seoTitle={product?.seoTitle ?? null}
          seoDescription={product?.shortDescription ?? null}
          slug={product?.slug ?? ""}
          descriptionName="shortDescription"
          descriptionMax={300}
          descriptionRequired
        />
      </FormSection>
    </>
  );
}
