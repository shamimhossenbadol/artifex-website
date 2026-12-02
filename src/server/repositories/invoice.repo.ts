// Saved invoices and quotations (ADR-094). Uncached: only the admin's invoice maker reads them.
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

export function findInvoiceDraft(id: number) {
  return db.invoice.findUnique({ where: { id }, select: { id: true, draft: true } });
}

/** Newest first; `term` (already LIKE-escaped) matches the name, phone or number. */
export function findSavedInvoices(term: string | undefined, take: number) {
  return db.invoice.findMany({
    where: term
      ? {
          OR: [
            { customerName: { contains: term } },
            { customerPhone: { contains: term } },
            { number: { contains: term } },
          ],
        }
      : undefined,
    orderBy: { updatedAt: "desc" },
    take,
    select: {
      id: true,
      kind: true,
      number: true,
      customerName: true,
      customerPhone: true,
      issuedOn: true,
      due: true,
      updatedAt: true,
    },
  });
}

/** Invoices (not quotations) created since each instant, and in total. */
export async function countInvoices(thisMonth: Date, lastMonth: Date) {
  const [current, previous, total] = await db.$transaction([
    db.invoice.count({ where: { kind: "invoice", createdAt: { gte: thisMonth } } }),
    db.invoice.count({ where: { kind: "invoice", createdAt: { gte: lastMonth, lt: thisMonth } } }),
    db.invoice.count({ where: { kind: "invoice" } }),
  ]);
  return { thisMonth: current, lastMonth: previous, total };
}
