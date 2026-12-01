import { Suspense, type ReactNode } from "react";
import { AdminPageHeader } from "../AdminPageHeader";
import { SettingsTabLinks, SettingsTabs } from "./SettingsTabs";

/** Shared header + tab bar for the settings pages (rendered after requireAdmin()). */
export function SettingsFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <AdminPageHeader title="Settings" />
      <Suspense fallback={<SettingsTabLinks pathname={null} />}>
        <SettingsTabs />
      </Suspense>
      <div className="max-w-4xl">{children}</div>
    </>
  );
}
