// The showroom CSV report (ADR-152): a heading and summary, then one numbered row per customer.
// Laid out to be read and shown to people in Excel or Google Sheets. Pure, so it's unit tested.
import { percent, toCsv } from "@/lib/showroom-lead-stats";
import {
  LEAD_INTERESTS,
  LEAD_STATUSES,
  LOST_REASONS,
  WAITING_FOR,
  optionLabel,
  type LeadData,
} from "@/lib/showroom-leads";

export type ReportLead = LeadData & { day: string; createdAt: Date; createdBy: string };

/** "2026-12-26" → "26 Dec 2026". */
const longDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

/** "5:30 PM", Dhaka time. */
const clock = (at: Date) =>
  at
    .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Dhaka" })
    .replace(/\s/g, " ");

const dhakaDate = (at: Date) => longDay(at.toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }));

/** 01712345678 → 01712-345678: read as text, so spreadsheets keep the first 0. */
const mobile = (phone: string | null) => (phone ? `${phone.slice(0, 5)}-${phone.slice(5)}` : "");

export function leadReportCsv(
  leads: readonly ReportLead[],
  { from, to, now }: { from: string; to: string; now: Date },
): string {
  const period = from === to ? longDay(from) : `${longDay(from)} to ${longDay(to)}`;
  const totalAmount = leads.reduce(
    (sum, l) => sum + (l.status === "sold" ? (l.soldPrice ?? 0) : 0),
    0,
  );
  const totalAdvance = leads.reduce(
    (sum, l) => sum + (l.status === "sold" ? (l.advanceAmount ?? 0) : 0),
    0,
  );
  return toCsv([
    ["Artifex Furniture"],
    ["Showroom Customer Report"],
    [],
    ["Period", period],
    ["Generated", `${dhakaDate(now)} at ${clock(now)}`],
    [],
    ["Summary", "Customers", "Share"],
    ...LEAD_STATUSES.map((s) => {
      const n = leads.filter((l) => l.status === s.value).length;
      return [s.label, n, `${percent(n, leads.length) ?? 0}%`];
    }),
    ["Total", leads.length],
    ["Total Amount (Tk)", totalAmount],
    ["Total Advance (Tk)", totalAdvance],
    [],
    [
      "No.",
      "Date",
      "Time",
      "Salesman",
      "Status",
      "Customer Name",
      "Mobile Number",
      "Amount (Tk)",
      "Advance (Tk)",
      "Products",
      "Waiting For",
      "Reason Lost",
      "Logged By",
    ],
    ...leads.map((l, i) => [
      i + 1,
      longDay(l.day),
      clock(l.createdAt),
      l.salesman,
      optionLabel(LEAD_STATUSES, l.status),
      l.customerName,
      mobile(l.customerPhone),
      l.soldPrice,
      l.advanceAmount,
      l.interests.map((v) => optionLabel(LEAD_INTERESTS, v)).join(", "),
      l.waitingFor && optionLabel(WAITING_FOR, l.waitingFor),
      l.lostReason && optionLabel(LOST_REASONS, l.lostReason),
      l.createdBy === "app" ? "Phone app" : "Admin",
    ]),
  ]);
}
