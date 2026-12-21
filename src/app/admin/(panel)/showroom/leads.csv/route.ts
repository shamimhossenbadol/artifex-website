// CSV export of the customers logged in a period (ADR-112, ADR-116). Admin + Showroom PIN: the proxy guards
// /admin and requireAdmin() checks again here. Never cached.
import type { NextRequest } from "next/server";
import { dhakaToday, isRealDay } from "@/lib/showroom";
import {
  LEAD_INTERESTS,
  LEAD_STATUSES,
  LOST_REASONS,
  WAITING_FOR,
  optionLabel,
} from "@/lib/showroom-leads";
import { toCsv } from "@/lib/showroom-lead-stats";
import { requireAdmin } from "@/server/services/auth.service";
import { hasShowroomAccess } from "@/server/services/showroom-pin.service";
import { getLeadsForExport } from "@/server/services/showroom-lead.service";

const MAX_DAYS = 800;

export async function GET(request: NextRequest): Promise<Response> {
  const admin = await requireAdmin();
  // The Showroom PIN (ADR-143) guards the export too.
  if (!(await hasShowroomAccess(admin))) {
    return new Response("The Showroom is locked. Enter the PIN on the Showroom page first.", {
      status: 403,
    });
  }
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
  const csv = toCsv([
    [
      "Date",
      "Time",
      "Salesman",
      "Status",
      "Customer",
      "Mobile",
      "Sold price (Tk)",
      "Advance (Tk)",
      "Invoice no.",
      "Products (bought / came for)",
      "Waiting for",
      "Lost reason",
      "Logged by",
    ],
    ...leads.map((l) => [
      l.day,
      l.createdAt.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Dhaka",
      }),
      l.salesman,
      optionLabel(LEAD_STATUSES, l.status),
      l.customerName ?? "",
      l.customerPhone ?? "",
      l.soldPrice,
      l.advanceAmount,
      l.invoiceNumber ?? "",
      l.interests.map((i) => optionLabel(LEAD_INTERESTS, i)).join("; "),
      l.waitingFor ? optionLabel(WAITING_FOR, l.waitingFor) : "",
      l.lostReason ? optionLabel(LOST_REASONS, l.lostReason) : "",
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
