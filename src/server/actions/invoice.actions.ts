"use server";
// Saved invoices (07 §3.9, ADR-094): requireAdmin → Zod → service. The admin pages are uncached,
// so revalidating the invoice page refreshes its counts.
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import type { InvoiceDraft } from "@/lib/invoice";
import {
  invoiceDraftSchema,
  savedInvoiceIdSchema,
  savedInvoiceSearchSchema,
} from "@/lib/validation/invoice";
import { requireAdmin } from "@/server/services/auth.service";
import {
  listSavedInvoices,
  loadInvoice,
  saveInvoice,
  type SavedInvoiceRow,
} from "@/server/services/invoice.service";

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

export async function listSavedInvoicesAction(
  search: string,
): Promise<ActionResult<SavedInvoiceRow[]>> {
  await requireAdmin();
  return { ok: true, data: await listSavedInvoices(savedInvoiceSearchSchema.parse(search)) };
}

export async function loadInvoiceAction(id: number): Promise<ActionResult<InvoiceDraft>> {
  await requireAdmin();
  const parsed = savedInvoiceIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, error: "Unknown invoice." };
  const draft = await loadInvoice(parsed.data);
  return draft ? { ok: true, data: draft } : { ok: false, error: "That invoice can't be opened." };
}
