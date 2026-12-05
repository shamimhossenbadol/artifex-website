// CSV export of showroom leads for a period (ADR-112). Admin only: the proxy guards /admin and
// requireAdmin() checks again here. Contains customer names and phones, so never cached.
import type { NextRequest } from "next/server";
import { dhakaToday, isRealDay } from "@/lib/showroom";
import {
  LEAD_BUDGETS,
  LEAD_INTERESTS,
  LEAD_SOURCES,
  LEAD_STATUSES,
  LOST_REASONS,
  optionLabel,
} from "@/lib/showroom-leads";
import { toCsv } from "@/lib/showroom-lead-stats";
import { requireAdmin } from "@/server/services/auth.service";
import { getLeadsForExport } from "@/server/services/showroom-lead.service";

const MAX_DAYS = 800;

export async function GET(request: NextRequest): Promise<Response> {
  await requireAdmin();
  const today = dhakaToday();
  const params = request.nextUrl.searchParams;
  const pick = (v: string | null, fallback: string) => (v && isRealDay(v) ? v : fallback);
  let to = pick(params.get("to"), today);
  let from = pick(params.get("from"), `${today.slice(0, 7)}-01`);
  if (from > to) [from, to] = [to, from];
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  if (days > MAX_DAYS) {
    return new Response("Choose a period of at most two years.", { status: 400 });
  }

  const leads = await getLeadsForExport({ from, to });
  const label = (list: readonly { value: string; label: string }[], v: string | null) =>
    v ? optionLabel(list, v) : "";
  const csv = toCsv([
    [
      "Date",
      "Salesman",
      "Visitors",
      "Customer",
      "Phone",
      "Came for",
      "Product",
      "Status",
      "Amount (BDT)",
      "Advance (BDT)",
      "Lost reason",
      "Competitor",
      "Follow-up",
      "Heard about us",
      "Budget",
      "Note",
      "Logged by",
    ],
    ...leads.map((l) => [
      l.day,
      l.salesman,
      l.visitors,
      l.name,
      l.phone,
      l.interests.map((i) => optionLabel(LEAD_INTERESTS, i)).join("; "),
      l.product?.title ?? l.productName,
      label(LEAD_STATUSES, l.status),
      l.amount,
      l.details.advance?.advance ?? null,
      label(LOST_REASONS, l.lostReason),
      l.details.lost?.competitor ?? null,
      l.followUpAt,
      label(LEAD_SOURCES, l.source),
      label(LEAD_BUDGETS, l.budget),
      l.note,
      l.createdBy,
    ]),
  ]);
  return new Response(`﻿${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="showroom-leads-${from}-to-${to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
