import type { Metadata } from "next";
import { InvoiceMaker } from "@/components/admin/invoice/InvoiceMaker";
import { requireAdmin } from "@/server/services/auth.service";
import { getChallanSetup } from "@/server/services/challan.service";
import { getInvoiceStats } from "@/server/services/invoice.service";

export const metadata: Metadata = { title: "Invoice" };

/**
 * Invoice maker (07 §3.9, ADR-067): fill, preview, print. Printing saves the invoice so it can be
 * reopened later (ADR-094). It reuses the challan's setup (letterhead details and the product
 * names for the item picker). The header (title, counts, saved invoices) is in InvoiceMaker.
 */
export default async function InvoicePage() {
  await requireAdmin();
  const [{ business, products, issuedAt }, stats] = await Promise.all([
    getChallanSetup(),
    getInvoiceStats(),
  ]);
  return <InvoiceMaker business={business} products={products} issuedAt={issuedAt} stats={stats} />;
}
