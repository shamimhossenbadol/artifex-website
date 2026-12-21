// Showroom visitor leads (ADR-112, ADR-116): create from the app (idempotent by clientId) or the
// admin, admin edits and deletes, the day's list, the salesmen for the form, and the analytics.
import { connection } from "next/server";
import { addDays, dhakaToday, normalizeSalesman, type DayRange } from "@/lib/showroom";
import { leadStats, type LeadStats } from "@/lib/showroom-lead-stats";
import type { LeadData } from "@/lib/showroom-leads";
import {
  deleteLead,
  findLeadByClientId,
  findLeadsForDay,
  findLeadsInRange,
  insertLead,
  updateLead,
  type ShowroomLeadRecord,
} from "@/server/repositories/showroom-lead.repo";
import { findActiveSalesmanNames } from "@/server/repositories/showroom-device.repo";
import { showroomSalesmanNames, type ShowroomSource } from "@/server/repositories/showroom.repo";

export type { ShowroomLeadRecord };

/** Salesmen offered in the form: everyone who served a customer in this many days. */
const SALESMAN_DAYS = 180;

const isUniqueClash = (err: unknown) =>
  typeof err === "object" && err !== null && "code" in err && err.code === "P2002";

/**
 * Creates a lead. With a clientId (the app), a second request with the same id returns the lead
 * already saved instead of a duplicate (`created: false`), so offline queues can retry safely.
 */
export async function createLead(
  day: string,
  lead: LeadData,
  by: ShowroomSource,
  clientId: string | null = null,
): Promise<{ lead: ShowroomLeadRecord; created: boolean }> {
  if (clientId) {
    const existing = await findLeadByClientId(clientId);
    if (existing) return { lead: existing, created: false };
  }
  try {
    return { lead: await insertLead(day, lead, by, clientId), created: true };
  } catch (err) {
    if (clientId && isUniqueClash(err)) {
      const existing = await findLeadByClientId(clientId);
      if (existing) return { lead: existing, created: false };
    }
    throw err;
  }
}

/** Replaces a lead (admin edit). null when it no longer exists. */
export async function changeLead(
  id: number,
  lead: LeadData,
  by: ShowroomSource,
): Promise<ShowroomLeadRecord | null> {
  return updateLead(id, lead, by);
}

/** Deletes a lead (admin). */
export async function removeLead(id: number, by: ShowroomSource): Promise<boolean> {
  return deleteLead(id, by);
}

export async function getDayLeads(day: string): Promise<ShowroomLeadRecord[]> {
  await connection();
  return findLeadsForDay(day);
}

/**
 * Names for the admin form's salesman picker, A–Z: the salesmen in the list (ADR-116) and anyone
 * else who served customers in the last 180 days.
 */
export async function getKnownSalesmen(today: string = dhakaToday()): Promise<string[]> {
  await connection();
  const [listed, recent] = await Promise.all([
    findActiveSalesmanNames(),
    showroomSalesmanNames({ from: addDays(today, -SALESMAN_DAYS), to: today }),
  ]);
  const byKey = new Map<string, string>();
  for (const name of [...recent.values(), ...listed]) byKey.set(normalizeSalesman(name).key, name);
  return [...byKey.values()].sort((a, b) => a.localeCompare(b));
}

/** Lead analytics for a period (optionally one salesman), with the previous period's numbers. */
export async function getLeadStats(
  range: DayRange,
  previous: DayRange,
  salesman?: string | null,
): Promise<{ current: LeadStats; previous: LeadStats }> {
  await connection();
  const key = salesman ? normalizeSalesman(salesman).key : undefined;
  const [current, before] = await Promise.all([
    findLeadsInRange(range, key),
    findLeadsInRange(previous, key),
  ]);
  return { current: leadStats(current), previous: leadStats(before) };
}

export async function getLeadsForExport(range: DayRange): Promise<ShowroomLeadRecord[]> {
  await connection();
  return findLeadsInRange(range);
}

/** API shape of a lead (no internal keys). */
export function leadJson(lead: ShowroomLeadRecord) {
  return {
    id: lead.id,
    clientId: lead.clientId,
    day: lead.day,
    salesman: lead.salesman,
    status: lead.status,
    interests: lead.interests,
    waitingFor: lead.waitingFor,
    lostReason: lead.lostReason,
    customerName: lead.customerName,
    customerPhone: lead.customerPhone,
    soldPrice: lead.soldPrice,
    advanceAmount: lead.advanceAmount,
    invoiceNumber: lead.invoiceNumber,
    createdAt: lead.createdAt.toISOString(),
  };
}
