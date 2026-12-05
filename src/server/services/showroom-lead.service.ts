// Showroom visitor leads (ADR-112): create from the app (idempotent by clientId) or the admin,
// partial updates, deletes, the day's list, follow-ups due and the analytics.
import { connection } from "next/server";
import { dhakaToday, normalizeSalesman, type DayRange } from "@/lib/showroom";
import {
  LEAD_PATCH_KEYS,
  leadToInput,
  parseLead,
  type LeadData,
  type LeadIssue,
  type LeadStatus,
} from "@/lib/showroom-leads";
import { leadStats, type LeadStats } from "@/lib/showroom-lead-stats";
import { findProductNamesForChallan } from "@/server/repositories/product-admin.repo";
import {
  deleteLead,
  findDueFollowUps,
  findLead,
  findLeadByClientId,
  findLeadFacts,
  findLeadsForDay,
  findLeadsInRange,
  insertLead,
  updateLead,
  type ShowroomLeadRecord,
} from "@/server/repositories/showroom-lead.repo";
import type { ShowroomSource } from "@/server/repositories/showroom.repo";

export type { ShowroomLeadRecord };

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

export type LeadChange =
  | { ok: true; lead: ShowroomLeadRecord }
  | { ok: false; status: 400 | 403 | 404; error: string; issues?: LeadIssue[] };

/**
 * Changes a lead. `patch` replaces only the top-level fields it carries (the rest is kept), then
 * the merged lead is validated as a whole. `todayOnly` (the app) refuses leads from other days
 * unless the lead is an open follow-up: those are exactly the ones a salesman calls back.
 */
export async function changeLead(
  id: number,
  patch: Record<string, unknown>,
  by: ShowroomSource,
  options: { todayOnly?: boolean; replace?: boolean } = {},
): Promise<LeadChange> {
  const existing = await findLead(id);
  if (!existing) return { ok: false, status: 404, error: "That lead doesn't exist." };
  const today = dhakaToday();
  const openFollowUp = existing.status === "hot" || existing.status === "follow_up";
  if (options.todayOnly && existing.day !== today && !openFollowUp) {
    return { ok: false, status: 403, error: "Only today's leads and open follow-ups can change." };
  }
  const base = options.replace ? {} : leadToInput(existing);
  const picked = Object.fromEntries(
    Object.entries(patch).filter(([k]) => (LEAD_PATCH_KEYS as readonly string[]).includes(k)),
  );
  // A changed status drops the old status block unless the patch sends a new one.
  const merged: Record<string, unknown> = { ...base, ...picked };
  const parsed = parseLead(merged, today);
  if (!parsed.ok) {
    return { ok: false, status: 400, error: "Some values are not valid.", issues: parsed.issues };
  }
  const lead = await updateLead(id, parsed.data, by);
  return lead ? { ok: true, lead } : { ok: false, status: 404, error: "That lead doesn't exist." };
}

/** Deletes a lead; `todayOnly` (the app) only allows today's. */
export async function removeLead(
  id: number,
  by: ShowroomSource,
  options: { todayOnly?: boolean } = {},
): Promise<{ ok: true } | { ok: false; status: 403 | 404; error: string }> {
  const existing = await findLead(id);
  if (!existing) return { ok: false, status: 404, error: "That lead doesn't exist." };
  if (options.todayOnly && existing.day !== dhakaToday()) {
    return { ok: false, status: 403, error: "Only today's leads can be deleted from the app." };
  }
  await deleteLead(id, by);
  return { ok: true };
}

export async function getDayLeads(
  day: string,
  filter: { status?: LeadStatus; salesmanKey?: string } = {},
): Promise<ShowroomLeadRecord[]> {
  await connection();
  return findLeadsForDay(day, filter);
}

export async function getDueFollowUps(
  today: string,
  salesmanKey?: string,
): Promise<ShowroomLeadRecord[]> {
  await connection();
  return findDueFollowUps(today, salesmanKey);
}

export async function getLead(id: number): Promise<ShowroomLeadRecord | null> {
  await connection();
  return findLead(id);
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
    findLeadFacts(range, key),
    findLeadFacts(previous, key),
  ]);
  return { current: leadStats(current), previous: leadStats(before) };
}

export async function getLeadsForExport(range: DayRange): Promise<ShowroomLeadRecord[]> {
  await connection();
  return findLeadsInRange(range);
}

/** Catalogue products for the lead form's product picker. */
export async function getLeadProductOptions(): Promise<{ id: number; label: string }[]> {
  await connection();
  const rows = await findProductNamesForChallan();
  return rows.map((p) => ({ id: p.id, label: p.title }));
}

/** API shape of a lead (dates as strings; never cached, key-protected). */
export function leadJson(lead: ShowroomLeadRecord) {
  return {
    ...lead,
    product: lead.product,
    createdAt: lead.createdAt.toISOString(),
    updatedAt: lead.updatedAt.toISOString(),
  };
}
