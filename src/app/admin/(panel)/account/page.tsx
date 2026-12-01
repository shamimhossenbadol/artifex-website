import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { AdminPageHeader, AdminPanel } from "@/components/admin/AdminPageHeader";
import { ChangePasswordForm } from "@/components/admin/ChangePasswordForm";
import { LogoutEverywhereForm } from "@/components/admin/LogoutEverywhereForm";
import { ProfileForm } from "@/components/admin/ProfileForm";
import { requireAdmin } from "@/server/services/auth.service";

export const metadata: Metadata = { title: "Account" };

/** "Shamim Hossen" → "SH". */
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts.at(-1)] : parts;
  return letters.map((p) => (p ?? "").charAt(0).toUpperCase()).join("") || "A";
}

/**
 * Account (07 §3.7): profile, change password, log out everywhere. A summary card on top, then
 * the forms side by side on wide screens (ADR-093).
 */
export default async function AccountPage() {
  const admin = await requireAdmin();
  return (
    <>
      <AdminPageHeader title="Account" />
      <div className="grid max-w-5xl gap-6">
        <section
          aria-label="Signed in as"
          className="admin-sidebar flex items-center gap-4 rounded-[0.875rem] p-5 sm:p-6"
        >
          <span
            aria-hidden
            className="bg-gold text-espresso inline-flex size-14 shrink-0 items-center justify-center rounded-full text-lg font-semibold"
          >
            {initials(admin.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-bg truncate text-lg font-semibold tracking-tight">{admin.name}</p>
            <p className="text-small text-espresso-muted truncate">{admin.email}</p>
          </div>
          <span className="text-small text-gold hidden items-center gap-1.5 sm:inline-flex">
            <ShieldCheck aria-hidden strokeWidth={1.5} className="size-4" />
            Administrator
          </span>
        </section>

        <div className="grid items-start gap-6 xl:grid-cols-2">
          <AdminPanel title="Profile" hint="Your name and the email you sign in with.">
            <ProfileForm name={admin.name} email={admin.email} />
          </AdminPanel>
          <AdminPanel
            title="Change password"
            hint="Use a long password you don't use anywhere else."
          >
            <ChangePasswordForm />
          </AdminPanel>
        </div>

        <AdminPanel title="Devices" hint="Signed in on a phone or computer you no longer use?">
          <LogoutEverywhereForm />
        </AdminPanel>
      </div>
    </>
  );
}
