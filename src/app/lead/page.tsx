// The salesmen's lead app (ADR-116): a single page added to the phone's home screen. Not part of
// the public site: no header or footer, never indexed. All data goes through the key-protected
// lead API; without the setup link the page only asks for it.
import type { Metadata, Viewport } from "next";
import { LeadApp } from "@/components/lead-app/LeadApp";

export const metadata: Metadata = {
  title: "Artifex leads",
  robots: { index: false, follow: false },
  manifest: "/lead.webmanifest",
  appleWebApp: { capable: true, title: "Artifex leads", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#F8F6F2" };

export default function LeadPage() {
  return <LeadApp />;
}
