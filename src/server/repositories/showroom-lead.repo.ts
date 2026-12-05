// Showroom visitor leads (ADR-112). A lead's head count is added to its salesman's visitor count
// for the day (ShowroomVisit), in the same transaction, so the day totals and every chart built on
// them include logged leads automatically. Editing or deleting a lead moves the count back.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { dateToDay, dayToDate, normalizeSalesman, type DayRange } from "@/lib/showroom";
import {
  FOLLOW_UP_STATUSES,
  readLeadDetails,
  readLeadInterests,
  type LeadData,
  type LeadDetails,
  type LeadInterest,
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
  name: true,
  phone: true,
  interests: true,
  productId: true,
  productName: true,
  product: { select: { title: true, slug: true } },
  status: true,
  amount: true,
  lostReason: true,
  followUpAt: true,
  source: true,
  budget: true,
  details: true,
  note: true,
  createdBy: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ShowroomLeadSelect;

type LeadRow = Prisma.ShowroomLeadGetPayload<{ select: typeof LEAD_SELECT }>;

/** A stored lead, JSON columns parsed, dates as "YYYY-MM-DD". */
export type ShowroomLeadRecord = LeadData & {
  id: number;
  clientId: string | null;
  day: string;
  salesmanKey: string;
  product: { title: string; slug: string } | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
};

function toRecord(row: LeadRow): ShowroomLeadRecord {
  return {
    id: row.id,
    clientId: row.clientId,
    day: dateToDay(row.day),
    salesman: row.salesman,
    salesmanKey: row.salesmanKey,
    visitors: row.visitors,
    name: row.name,
    phone: row.phone,
    interests: readLeadInterests(row.interests),
    productId: row.productId,
    productName: row.productName,
    product: row.product,
    status: row.status as LeadStatus,
    amount: row.amount,
    lostReason: row.lostReason,
    followUpAt: row.followUpAt ? dateToDay(row.followUpAt) : null,
    source: row.source,
    budget: row.budget,
    note: row.note,
    details: readLeadDetails(row.details),
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Columns written from validated lead data. */
function columns(lead: LeadData) {
  const { key } = normalizeSalesman(lead.salesman);
  return {
    salesman: lead.salesman,
    salesmanKey: key,
    visitors: lead.visitors,
    name: lead.name,
    phone: lead.phone,
    interests: lead.interests as Prisma.InputJsonValue,
    productId: lead.productId,
    productName: lead.productName,
    status: lead.status,
    amount: lead.amount,
    lostReason: lead.lostReason,
    followUpAt: lead.followUpAt ? dayToDate(lead.followUpAt) : null,
    source: lead.source,
    budget: lead.budget,
    details: lead.details as Prisma.InputJsonValue,
    note: lead.note,
  };
}

/**
 * Adds (or, with a negative number, removes) head count on a salesman's day. Never below what that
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
  // Nobody left for that salesman that day: drop the row (as removing them in the editor does).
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

/** Creates a lead on `day` and adds its head count to the salesman's day. */
export async function insertLead(
  day: string,
  lead: LeadData,
  by: ShowroomSource,
  clientId: string | null,
): Promise<ShowroomLeadRecord> {
  const date = dayToDate(day);
  const row = await db.$transaction(async (tx) => {
    const created = await tx.showroomLead.create({
      data: { ...columns(lead), clientId, day: date, createdBy: by },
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

/** Replaces a lead's fields; moves the head count if the salesman or the count changed. */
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
    if (old.salesmanKey === next.salesmanKey) {
      await adjustVisit(tx, old.day, updated.salesman, updated.visitors - old.visitors, by);
    } else {
      await adjustVisit(tx, old.day, old.salesman, -old.visitors, by);
      await adjustVisit(tx, old.day, updated.salesman, updated.visitors, by);
    }
    return updated;
  });
  return row ? toRecord(row) : null;
}

/** Deletes a lead and takes its head count off the salesman's day. */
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

/** Hot and Follow-up leads due on or before `day`, oldest due first. */
export async function findDueFollowUps(
  day: string,
  salesmanKey?: string,
  take = 100,
): Promise<ShowroomLeadRecord[]> {
  const rows = await db.showroomLead.findMany({
    where: {
      status: { in: [...FOLLOW_UP_STATUSES] },
      followUpAt: { lte: dayToDate(day) },
      ...(salesmanKey ? { salesmanKey } : {}),
    },
    orderBy: [{ followUpAt: "asc" }, { id: "asc" }],
    take,
    select: LEAD_SELECT,
  });
  return rows.map(toRecord);
}

/** The light columns the analytics need, for every lead in a range. */
export type LeadFact = {
  day: string;
  salesmanKey: string;
  salesman: string;
  visitors: number;
  status: LeadStatus;
  amount: number | null;
  lostReason: string | null;
  source: string | null;
  interests: LeadInterest[];
  productName: string | null;
  productTitle: string | null;
  details: LeadDetails;
};

export async function findLeadFacts(range: DayRange, salesmanKey?: string): Promise<LeadFact[]> {
  const rows = await db.showroomLead.findMany({
    where: {
      day: { gte: dayToDate(range.from), lte: dayToDate(range.to) },
      ...(salesmanKey ? { salesmanKey } : {}),
    },
    select: {
      day: true,
      salesmanKey: true,
      salesman: true,
      visitors: true,
      status: true,
      amount: true,
      lostReason: true,
      source: true,
      interests: true,
      productName: true,
      product: { select: { title: true } },
      details: true,
    },
  });
  return rows.map((r) => ({
    day: dateToDay(r.day),
    salesmanKey: r.salesmanKey,
    salesman: r.salesman,
    visitors: r.visitors,
    status: r.status as LeadStatus,
    amount: r.amount,
    lostReason: r.lostReason,
    source: r.source,
    interests: readLeadInterests(r.interests),
    productName: r.productName,
    productTitle: r.product?.title ?? null,
    details: readLeadDetails(r.details),
  }));
}

/** Leads in a range for the CSV export (capped). */
export async function findLeadsInRange(
  range: DayRange,
  take = 5000,
): Promise<ShowroomLeadRecord[]> {
  const rows = await db.showroomLead.findMany({
    where: { day: { gte: dayToDate(range.from), lte: dayToDate(range.to) } },
    orderBy: [{ day: "desc" }, { createdAt: "desc" }],
    take,
    select: LEAD_SELECT,
  });
  return rows.map(toRecord);
}
