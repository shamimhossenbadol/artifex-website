// Saved invoices and quotations (07 §3.9, ADR-094). Printing saves the invoice maker's form;
// the hidden "saved invoices" button lists and reopens them so they can be reprinted or adjusted
// (e.g. a later re-advance). The delivery challan is still never stored.
import { connection } from "next/server";
import {
  dhakaMonthStarts,
  formatInvoiceDate,
  formatInvoiceNumber,
  invoiceProblems,
  invoiceTotals,
  type DocumentKind,
  type InvoiceDraft,
} from "@/lib/invoice";
import { escapeLike } from "@/lib/search";
import { invoiceDraftSchema } from "@/lib/validation/invoice";
import {
  countInvoices,
  createInvoice,
  findInvoiceDraft,
  findSavedInvoices,
  updateInvoice,
  type InvoiceRecord,
} from "@/server/repositories/invoice.repo";

/** Rows shown in the saved-invoices dialog. */
export const SAVED_INVOICES_SHOWN = 30;

export type InvoiceStats = { thisMonth: number; lastMonth: number; total: number };

export type SavedInvoiceRow = {
  id: number;
  kind: DocumentKind;
  number: string;
  customerName: string;
  customerPhone: string;
  date: string;
  due: number;
  updatedAt: string;
};

export type SaveInvoiceResult = { ok: true; id: number } | { ok: false; error: string };

export async function getInvoiceStats(now = new Date()): Promise<InvoiceStats> {
  await connection();
  const { thisMonth, lastMonth } = dhakaMonthStarts(now);
  return countInvoices(thisMonth, lastMonth);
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
 * If the saved invoice was removed meanwhile, a new one is created.
 */
export async function saveInvoice(
  id: number | null,
  draft: InvoiceDraft,
): Promise<SaveInvoiceResult> {
  const problems = invoiceProblems(draft);
  if (problems.length > 0) return { ok: false, error: problems[0] ?? "Check the invoice." };
  const record = toRecord(draft);
  if (id !== null && (await updateInvoice(id, record))) return { ok: true, id };
  return { ok: true, id: await createInvoice(record) };
}

export async function listSavedInvoices(search: string): Promise<SavedInvoiceRow[]> {
  const rows = await findSavedInvoices(
    search ? escapeLike(search) : undefined,
    SAVED_INVOICES_SHOWN,
  );
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind === "quotation" ? "quotation" : "invoice",
    number: row.number ?? "",
    customerName: row.customerName,
    customerPhone: row.customerPhone ?? "",
    date: formatInvoiceDate(row.issuedOn.toISOString().slice(0, 10)),
    due: Number(row.due),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

/** The saved form, checked again; null when it's missing or no longer valid. */
export async function loadInvoice(id: number): Promise<InvoiceDraft | null> {
  const row = await findInvoiceDraft(id);
  if (!row) return null;
  const parsed = invoiceDraftSchema.safeParse(row.draft);
  return parsed.success ? parsed.data : null;
}
