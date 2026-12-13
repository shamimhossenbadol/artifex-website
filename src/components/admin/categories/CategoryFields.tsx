import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import type { AdminCategoryVM } from "@/server/services/category-admin.service";
import { AdminField, FormSection } from "../AdminForm";
import { ImageField } from "../ImageField";

const CHECK = "text-small flex min-h-11 items-center gap-2";
const BOX = "accent-ink size-4";

/**
 * Category fields (07 §3.3), shared by the create and edit pages. Compact since ADR-140: three
 * sections with no descriptions, name and web address side by side, the tile photo beside the
 * visibility switches, and no category description field.
 */
export function CategoryFields({ category }: { category: AdminCategoryVM | null }) {
  return (
    <>
      {category && <input type="hidden" name="id" value={category.id} />}
      <FormSection title="Details">
        <div className="grid gap-5 sm:grid-cols-2">
          <AdminField name="name" label="Name">
            <Input name="name" defaultValue={category?.name ?? ""} required maxLength={80} />
          </AdminField>
          <AdminField
            name="slug"
            label="Web address"
            hint={
              category
                ? "Changing it breaks links people have saved."
                : "Leave blank to make it from the name."
            }
          >
            <Input
              name="slug"
              defaultValue={category?.slug ?? ""}
              maxLength={100}
              placeholder="dining-tables"
              autoCapitalize="none"
              spellCheck={false}
            />
          </AdminField>
        </div>
      </FormSection>

      <FormSection title="Photo and visibility">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
          <div className="sm:w-56 sm:shrink-0">
            <ImageField
              key={category?.imagePath ?? "new"}
              name="image"
              label="Tile photo (optional)"
              hint="Square works best. Without one, the tile shows its icon."
              currentPath={category?.imagePath ?? null}
              currentAlt={category?.name}
              aspect="aspect-square max-w-40"
            />
          </div>
          <div className="flex flex-col">
            <label className={CHECK}>
              <input
                type="checkbox"
                name="isActive"
                defaultChecked={category?.isActive ?? true}
                className={BOX}
              />
              Active (in the menu, with its own page)
            </label>
            <label className={CHECK}>
              <input
                type="checkbox"
                name="showOnHome"
                defaultChecked={category?.showOnHome ?? true}
                className={BOX}
              />
              Show on the homepage
            </label>
            {category?.imagePath && (
              <label className={CHECK}>
                <input type="checkbox" name="removeImage" className={BOX} />
                Remove the current photo
              </label>
            )}
          </div>
        </div>
      </FormSection>

      <FormSection title="Search engines">
        <AdminField
          name="seoTitle"
          label="SEO title (optional)"
          hint="Up to 70 characters. Blank uses the category name."
        >
          <Input name="seoTitle" defaultValue={category?.seoTitle ?? ""} maxLength={70} />
        </AdminField>
        <AdminField
          name="seoDescription"
          label="SEO description (optional)"
          hint="Up to 170 characters. Blank uses a standard line with the category name."
        >
          <Textarea
            name="seoDescription"
            rows={2}
            defaultValue={category?.seoDescription ?? ""}
            maxLength={170}
          />
        </AdminField>
      </FormSection>
    </>
  );
}
