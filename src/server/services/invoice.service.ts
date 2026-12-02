// Saved invoices and quotations (07 §3.9, ADR-094, ADR-095). Printing saves the invoice maker's
// form; the hidden button in the header reopens one by its number so it can be reprinted or
// adjusted (e.g. a later re-advance). Records not printed for 60 days are deleted on the next
// save (no cron on shared hosting). The delivery challan is still never stored.
import { connection } from "next/server";
import {
  dhakaMonthStarts,
  formatInvoiceNumber,
  invoiceProblems,
  invoiceTotals,
  type InvoiceDraft,
} from "@/lib/invoice";
import { invoiceDraftSchema } from "@/lib/validation/invoice";
import {
  countInvoices,
  createInvoice,
  deleteInvoicesNotUpdatedSince,
  findInvoiceByNumber,
  updateInvoice,
  type InvoiceRecord,
} from "@/server/repositories/invoice.repo";

/** Saved invoices are kept this long after they were last printed (ADR-095). */
export const SAVED_INVOICE_DAYS = 60;

export type InvoiceStats = { thisMonth: number; lastMonth: number };

export type SaveInvoiceResult = { ok: true; id: number } | { ok: false; error: string };

export async function getInvoiceStats(now = new Date()): Promise<InvoiceStats> {
  await connection();
  const { thisMonth, lastMonth } = dhakaMonthStarts(now);
  return countInvoices(thisMonth, lastMonth);
}

/** The instant before which saved invoices are deleted. */
export function savedInvoiceCutoff(now: Date): Date {
  return new Date(now.getTime() - SAVED_INVOICE_DAYS * 24 * 60 * 60 * 1000);
}

function toRecord(draft: InvoiceDraft): InvoiceRecord {
  const totals = invoiceTotals(draft);
  return {
    kind: draft.kind,
    number: formatInvoiceNumber(draft.invoiceNumber) || null,
    customerName: draft.customerName.trim(),
    customerPhone: draft.customerPhone.trim() || null,
    issuedOn: new Date(`${draft.date}T00:00:00.000Z`),
    subtotal: totals.subtotal,
    due: totals.due,
    draft,
  };
}

/**
 * Saves a printed invoice: updates `id` when given (a reopened invoice), otherwise creates one.
 * If the saved invoice was removed meanwhile, a new one is created. Old records are cleared first.
 */
export async function saveInvoice(
  id: number | null,
  draft: InvoiceDraft,
  now = new Date(),
): Promise<SaveInvoiceResult> {
  const problems = invoiceProblems(draft);
  if (problems.length > 0) return { ok: false, error: problems[0] ?? "Check the invoice." };
  await deleteInvoicesNotUpdatedSince(savedInvoiceCutoff(now));
  const record = toRecord(draft);
  if (id !== null && (await updateInvoice(id, record))) return { ok: true, id };
  return { ok: true, id: await createInvoice(record) };
}

/**
 * The saved form for an invoice number ("88" or "000088"), checked again; null when there is
 * none, it's older than the keep period, or it's no longer valid.
 */
export async function loadInvoiceByNumber(
  number: string,
  now = new Date(),
): Promise<{ id: number; draft: InvoiceDraft } | null> {
  const formatted = formatInvoiceNumber(number);
  if (!formatted) return null;
  // Clear expired records first, so one past the keep period can't be reopened.
  await deleteInvoicesNotUpdatedSince(savedInvoiceCutoff(now));
  const row = await findInvoiceByNumber(formatted);
  if (!row) return null;
  const parsed = invoiceDraftSchema.safeParse(row.draft);
  return parsed.success ? { id: row.id, draft: parsed.data } : null;
}
