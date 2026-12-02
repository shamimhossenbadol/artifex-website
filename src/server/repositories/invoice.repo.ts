// Saved invoices and quotations (ADR-094, ADR-095). Uncached: only the admin's invoice maker
// reads them.
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

export type InvoiceRecord = {
  kind: string;
  number: string | null;
  customerName: string;
  customerPhone: string | null;
  issuedOn: Date;
  subtotal: number;
  due: number;
  draft: Prisma.InputJsonValue;
};

export async function createInvoice(data: InvoiceRecord): Promise<number> {
  const row = await db.invoice.create({ data, select: { id: true } });
  return row.id;
}

/** Updates a saved invoice; false when it no longer exists. */
export async function updateInvoice(id: number, data: InvoiceRecord): Promise<boolean> {
  const result = await db.invoice.updateMany({ where: { id }, data });
  return result.count > 0;
}

/** The most recently printed invoice or quotation with this (6-digit) number. */
export function findInvoiceByNumber(number: string) {
  return db.invoice.findFirst({
    where: { number },
    orderBy: { updatedAt: "desc" },
    select: { id: true, draft: true },
  });
}

/**
 * The most recently printed invoice or quotation whose customer name or phone contains `term`
 * (already LIKE-escaped; ADR-096).
 */
export function findInvoiceByCustomer(term: string) {
  return db.invoice.findFirst({
    where: {
      OR: [{ customerName: { contains: term } }, { customerPhone: { contains: term } }],
    },
    orderBy: { updatedAt: "desc" },
    select: { id: true, draft: true },
  });
}

/** Deletes records not printed or changed since `before` (ADR-095). */
export async function deleteInvoicesNotUpdatedSince(before: Date): Promise<number> {
  const result = await db.invoice.deleteMany({ where: { updatedAt: { lt: before } } });
  return result.count;
}

/** Invoices (not quotations) created in this and the previous month. */
export async function countInvoices(thisMonth: Date, lastMonth: Date) {
  const [current, previous] = await db.$transaction([
    db.invoice.count({ where: { kind: "invoice", createdAt: { gte: thisMonth } } }),
    db.invoice.count({ where: { kind: "invoice", createdAt: { gte: lastMonth, lt: thisMonth } } }),
  ]);
  return { thisMonth: current, lastMonth: previous };
}
