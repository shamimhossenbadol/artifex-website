"use server";
// Saved invoices (07 §3.9, ADR-094, ADR-095): requireAdmin → Zod → service. The admin pages are
// uncached, so revalidating the invoice page refreshes its counts.
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import type { InvoiceDraft } from "@/lib/invoice";
import {
  invoiceDraftSchema,
  savedInvoiceIdSchema,
  savedInvoiceNumberSchema,
} from "@/lib/validation/invoice";
import { requireAdmin } from "@/server/services/auth.service";
import { loadInvoiceByNumber, saveInvoice } from "@/server/services/invoice.service";

/** Called when an invoice is printed; `id` is the reopened invoice, or null for a new one. */
export async function saveInvoiceAction(
  id: number | null,
  draft: unknown,
): Promise<ActionResult<{ id: number }>> {
  await requireAdmin();
  const parsedId = id === null ? null : savedInvoiceIdSchema.safeParse(id);
  if (parsedId && !parsedId.success) return { ok: false, error: "Unknown invoice." };
  const parsed = invoiceDraftSchema.safeParse(draft);
  if (!parsed.success) return { ok: false, error: "The invoice couldn't be saved." };
  const result = await saveInvoice(parsedId ? parsedId.data : null, parsed.data);
  if (!result.ok) return result;
  revalidatePath("/admin/invoice");
  return { ok: true, data: { id: result.id } };
}

/** Reopens the latest saved invoice or quotation with this number. */
export async function loadInvoiceByNumberAction(
  number: string,
): Promise<ActionResult<{ id: number; draft: InvoiceDraft }>> {
  await requireAdmin();
  const parsed = savedInvoiceNumberSchema.safeParse(number);
  if (!parsed.success) return { ok: false, error: "Enter the invoice number (digits only)." };
  const found = await loadInvoiceByNumber(parsed.data);
  return found
    ? { ok: true, data: found }
    : { ok: false, error: "No saved invoice with that number." };
}
