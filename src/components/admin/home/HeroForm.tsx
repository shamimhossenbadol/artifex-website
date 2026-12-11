// Hero editor (07 §3.5). The hero is image-only (ADR-130): the photos are managed in
// <HeroSlides> (ADR-039) and nothing is written over them, so the only field left is the page
// heading, read by screen readers and search engines but not shown. The old small line,
// subheading and buttons are no longer edited here; their saved values pass through unchanged as
// hidden inputs (the typographic fallback hero, shown only when there are no photos, still uses
// them).
import { Input } from "@/components/ui/Input";
import { saveHeroAction } from "@/server/actions/home.actions";
import type { HeroForEdit } from "@/server/services/home-admin.service";
import { AdminField, AdminForm, FormSection } from "../AdminForm";

export function HeroForm({ hero }: { hero: HeroForEdit }) {
  const kept: Record<string, string> = {
    eyebrow: hero.eyebrow ?? "",
    subheading: hero.subheading ?? "",
    ctaLabel: hero.ctaLabel,
    ctaHref: hero.ctaHref,
    secondaryLabel: hero.secondaryLabel ?? "",
    secondaryHref: hero.secondaryHref ?? "",
  };
  return (
    <AdminForm action={saveHeroAction} submitLabel="Save heading">
      <FormSection
        title="Page heading"
        description="The hero shows photos only. This heading isn't shown on the page: screen readers and search engines read it."
      >
        {Object.entries(kept).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <AdminField name="heading" label="Heading">
          <Input name="heading" defaultValue={hero.heading} required maxLength={120} />
        </AdminField>
      </FormSection>
    </AdminForm>
  );
}
