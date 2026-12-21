// Showroom visitor leads (ADR-112, ADR-116). Each lead is one customer, counted for its salesman
// on its day (ShowroomVisit) in the same transaction, so the day totals and every chart built on
// them come from the leads. Editing a lead's salesman moves the count; deleting takes it off.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { dateToDay, dayToDate, normalizeSalesman, type DayRange } from "@/lib/showroom";
import {
  readAdvanceDetails,
  readLeadInterests,
  readWaitingFor,
  type LeadData,
  type LeadStatus,
} from "@/lib/showroom-leads";
import type { ShowroomSource } from "./showroom.repo";

type Tx = Prisma.TransactionClient;

const LEAD_SELECT = {
  id: true,
  clientId: true,
  day: true,
  salesman: true,
  salesmanKey: true,
  visitors: true,
  status: true,
  interests: true,
  lostReason: true,
  name: true,
  phone: true,
  amount: true,
  details: true,
  createdBy: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ShowroomLeadSelect;

type LeadRow = Prisma.ShowroomLeadGetPayload<{ select: typeof LEAD_SELECT }>;

/** A stored lead, dates as "YYYY-MM-DD". `visitors` is 1, except on some ADR-112 group leads. */
export type ShowroomLeadRecord = LeadData & {
  id: number;
  clientId: string | null;
  day: string;
  salesmanKey: string;
  visitors: number;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
};

function toRecord(row: LeadRow): ShowroomLeadRecord {
  const paid = readAdvanceDetails(row.details);
  return {
    id: row.id,
    clientId: row.clientId,
    day: dateToDay(row.day),
    salesman: row.salesman,
    salesmanKey: row.salesmanKey,
    visitors: row.visitors,
    status: row.status as LeadStatus,
    interests: readLeadInterests(row.interests),
    waitingFor: readWaitingFor(row.details),
    lostReason: row.lostReason,
    // Sold leads only (ADR-144); ADR-112 rows of other statuses may still hold old values.
    customerName: row.status === "sold" ? row.name : null,
    customerPhone: row.status === "sold" ? row.phone : null,
    soldPrice: row.status === "sold" ? row.amount : null,
    // ADR-146: the advance (Sold or Advance paid) and the invoice number (Advance paid).
    advanceAmount: row.status === "sold" || row.status === "advance" ? paid.advanceAmount : null,
    invoiceNumber: row.status === "advance" ? paid.invoiceNumber : null,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * Columns written from validated lead data. The product and date columns of ADR-112 are no longer
 * used (ADR-116) and are cleared, so an edited old lead holds only what the form shows. Name and
 * phone hold the customer of a Sold lead (ADR-144) and amount its price (ADR-145), null for
 * every other status. `details` holds waitingFor, and the advance and invoice number (ADR-146).
 */
function columns(lead: LeadData) {
  const { key } = normalizeSalesman(lead.salesman);
  return {
    salesman: lead.salesman,
    salesmanKey: key,
    status: lead.status,
    interests: lead.interests as Prisma.InputJsonValue,
    lostReason: lead.lostReason,
    details: {
      ...(lead.waitingFor ? { waitingFor: lead.waitingFor } : {}),
      ...(lead.advanceAmount !== null ? { advance: lead.advanceAmount } : {}),
      ...(lead.invoiceNumber ? { invoiceNumber: lead.invoiceNumber } : {}),
    } as Prisma.InputJsonValue,
    name: lead.customerName,
    phone: lead.customerPhone,
    productId: null,
    productName: null,
    amount: lead.soldPrice,
    followUpAt: null,
    source: null,
    budget: null,
    note: null,
  };
}

/**
 * Adds (or, with a negative number, removes) visitors on a salesman's day. Never below what that
 * salesman's remaining leads account for; a day that drops to zero is removed.
 */
async function adjustVisit(
  tx: Tx,
  day: Date,
  salesman: string,
  change: number,
  source: ShowroomSource,
): Promise<void> {
  if (change === 0) return;
  const { key } = normalizeSalesman(salesman);
  const where = { day_salesmanKey: { day, salesmanKey: key } };
  const row = await tx.showroomVisit.findUnique({ where, select: { visitors: true } });
  if (!row) {
    if (change > 0) {
      await tx.showroomVisit.create({
        data: { day, salesman, salesmanKey: key, visitors: change, source },
      });
    }
    return;
  }
  const leads = await tx.showroomLead.aggregate({
    where: { day, salesmanKey: key },
    _sum: { visitors: true },
  });
  const visitors = Math.max(row.visitors + change, leads._sum.visitors ?? 0, 0);
  if (visitors === 0) await tx.showroomVisit.delete({ where });
  else await tx.showroomVisit.update({ where, data: { visitors, source } });
}

export async function findLeadByClientId(clientId: string): Promise<ShowroomLeadRecord | null> {
  const row = await db.showroomLead.findUnique({ where: { clientId }, select: LEAD_SELECT });
  return row ? toRecord(row) : null;
}

export async function findLead(id: number): Promise<ShowroomLeadRecord | null> {
  const row = await db.showroomLead.findUnique({ where: { id }, select: LEAD_SELECT });
  return row ? toRecord(row) : null;
}

/** Creates a lead on `day` and counts the customer for the salesman's day. */
export async function insertLead(
  day: string,
  lead: LeadData,
  by: ShowroomSource,
  clientId: string | null,
): Promise<ShowroomLeadRecord> {
  const date = dayToDate(day);
  const row = await db.$transaction(async (tx) => {
    const created = await tx.showroomLead.create({
      data: { ...columns(lead), visitors: 1, clientId, day: date, createdBy: by },
      select: LEAD_SELECT,
    });
    await tx.showroomLeadEvent.create({
      data: { leadId: created.id, fromStatus: null, toStatus: lead.status, by },
    });
    await adjustVisit(tx, date, created.salesman, created.visitors, by);
    return created;
  });
  return toRecord(row);
}

/** Replaces a lead's fields; moves its count when the salesman changes. */
export async function updateLead(
  id: number,
  lead: LeadData,
  by: ShowroomSource,
): Promise<ShowroomLeadRecord | null> {
  const row = await db.$transaction(async (tx) => {
    const old = await tx.showroomLead.findUnique({
      where: { id },
      select: { day: true, salesman: true, salesmanKey: true, visitors: true, status: true },
    });
    if (!old) return null;
    const next = columns(lead);
    const updated = await tx.showroomLead.update({
      where: { id },
      data: next,
      select: LEAD_SELECT,
    });
    if (old.status !== lead.status) {
      await tx.showroomLeadEvent.create({
        data: { leadId: id, fromStatus: old.status, toStatus: lead.status, by },
      });
    }
    if (old.salesmanKey !== next.salesmanKey) {
      await adjustVisit(tx, old.day, old.salesman, -old.visitors, by);
      await adjustVisit(tx, old.day, updated.salesman, updated.visitors, by);
    }
    return updated;
  });
  return row ? toRecord(row) : null;
}

/** Deletes a lead and takes it off the salesman's day. */
export async function deleteLead(id: number, by: ShowroomSource): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const old = await tx.showroomLead.findUnique({
      where: { id },
      select: { day: true, salesman: true, visitors: true },
    });
    if (!old) return false;
    await tx.showroomLead.delete({ where: { id } });
    await adjustVisit(tx, old.day, old.salesman, -old.visitors, by);
    return true;
  });
}

/** A day's leads, newest first, optionally filtered. */
export async function findLeadsForDay(
  day: string,
  filter: { status?: LeadStatus; salesmanKey?: string } = {},
): Promise<ShowroomLeadRecord[]> {
  const rows = await db.showroomLead.findMany({
    where: {
      day: dayToDate(day),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.salesmanKey ? { salesmanKey: filter.salesmanKey } : {}),
    },
    orderBy: { createdAt: "desc" },
    select: LEAD_SELECT,
  });
  return rows.map(toRecord);
}

/** Every lead in a range (optionally one salesman), for the analytics. */
export async function findLeadsInRange(
  range: DayRange,
  salesmanKey?: string,
  take = 20_000,
): Promise<ShowroomLeadRecord[]> {
  const rows = await db.showroomLead.findMany({
    where: {
      day: { gte: dayToDate(range.from), lte: dayToDate(range.to) },
      ...(salesmanKey ? { salesmanKey } : {}),
    },
    orderBy: [{ day: "desc" }, { createdAt: "desc" }],
    take,
    select: LEAD_SELECT,
  });
  return rows.map(toRecord);
}
