import type { Metadata } from "next";
import { AdminField, AdminForm, FormSection } from "@/components/admin/AdminForm";
import { AdminPanel } from "@/components/admin/AdminPageHeader";
import { InstantSwitch } from "@/components/admin/InstantSwitch";
import { SettingsFrame } from "@/components/admin/settings/SettingsFrame";
import { ShowroomPinForm } from "@/components/admin/settings/ShowroomPinForm";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { setSalesBumpEnabledAction } from "@/server/actions/sales-activity.actions";
import { saveSettingsAction } from "@/server/actions/settings.actions";
import { requireAdmin } from "@/server/services/auth.service";
import { isSalesBumpEnabled } from "@/server/services/sales-activity.service";
import { isShowroomPinSet } from "@/server/services/showroom-pin.service";
import { getSettingsForEdit } from "@/server/services/settings-admin.service";

export const metadata: Metadata = { title: "Settings · Business" };

/**
 * Settings → Business (07 §3.6): name, tagline, short intro, About page content, and the daily
 * sales bump switch (ADR-137), which saves on its own as soon as it is clicked, and the Showroom
 * PIN (ADR-143).
 */
export default async function BusinessSettingsPage() {
  await requireAdmin();
  const [s, salesBump, pinSet] = await Promise.all([
    getSettingsForEdit(),
    isSalesBumpEnabled(),
    isShowroomPinSet(),
  ]);
  return (
    <SettingsFrame>
      <AdminForm action={saveSettingsAction}>
        <input type="hidden" name="section" value="business" />
        <FormSection title="Business">
          <AdminField name="businessName" label="Business name">
            <Input name="businessName" defaultValue={s.businessName} required maxLength={100} />
          </AdminField>
          <AdminField
            name="tagline"
            label="Tagline"
            hint="A short line under the name, used in the footer and search results."
          >
            <Input name="tagline" defaultValue={s.tagline ?? ""} maxLength={160} />
          </AdminField>
        </FormSection>
        <FormSection title="About">
          <AdminField
            name="aboutShort"
            label="Short introduction"
            hint="Two or three sentences for the homepage and footer."
          >
            <Textarea
              name="aboutShort"
              defaultValue={s.aboutShort ?? ""}
              rows={4}
              maxLength={600}
            />
          </AdminField>
          <AdminField
            name="aboutContent"
            label="About page"
            hint="Markdown: ## for headings, **bold**, - for lists, blank line between paragraphs."
          >
            <Textarea
              name="aboutContent"
              defaultValue={s.aboutContent ?? ""}
              rows={14}
              maxLength={20000}
              className="font-mono text-sm"
            />
          </AdminField>
        </FormSection>
      </AdminForm>
      <AdminPanel
        title="Daily sales bump"
        className="mt-6"
        action={
          <InstantSwitch enabled={salesBump} label="Bump" action={setSalesBumpEnabledAction} />
        }
      >
        <p className="text-small text-ink-soft">
          When on, 5 products that show their sales card gain 1 sale each day. Turn it off and the
          counts stay where they are; they only change when you edit a product.
        </p>
      </AdminPanel>
      <div id="showroom-pin" className="mt-6 scroll-mt-24">
        <AdminPanel
          title="Showroom PIN"
          hint={
            pinSet
              ? "A 6-digit PIN that locks the Showroom report. Changing it locks every other browser."
              : "A 6-digit PIN that locks the Showroom report. Until it is set, the report stays locked."
          }
        >
          <ShowroomPinForm pinSet={pinSet} />
        </AdminPanel>
      </div>
    </SettingsFrame>
  );
}
