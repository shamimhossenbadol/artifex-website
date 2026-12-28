// The showroom CSV report (ADR-152).
import { expect, it } from "vitest";
import { leadReportCsv, type ReportLead } from "@/lib/showroom-report";

const base: ReportLead = {
  salesman: "Karim",
  status: "sold",
  interests: ["sofa", "lighting"],
  waitingFor: null,
  lostReason: null,
  customerName: "Rina Akter",
  customerPhone: "01712345678",
  soldPrice: 45000,
  advanceAmount: 10000,
  day: "2026-12-05",
  createdAt: new Date("2026-12-05T11:30:00Z"),
  createdBy: "app",
};
const range = { from: "2026-12-01", to: "2026-12-26", now: new Date("2026-12-26T09:05:00Z") };

it("puts a heading and summary above a numbered table", () => {
  const lines = leadReportCsv(
    [
      base,
      {
        ...base,
        status: "lost",
        interests: ["bed"],
        lostReason: "price_high",
        customerName: null,
        customerPhone: null,
        soldPrice: null,
        advanceAmount: null,
        createdBy: "admin",
      },
    ],
    range,
  ).split("\r\n");
  expect(lines).toEqual([
    "Artifex Furniture",
    "Showroom Customer Report",
    "",
    "Period,1 Dec 2026 to 26 Dec 2026",
    "Generated,26 Dec 2026 at 3:05 PM",
    "",
    "Summary,Customers,Share",
    "Sold,1,50%",
    "Follow-up,0,0%",
    "Lost,1,50%",
    "Total,2",
    "Total Amount (Tk),45000",
    "Total Advance (Tk),10000",
    "",
    "No.,Date,Time,Salesman,Status,Customer Name,Mobile Number,Amount (Tk),Advance (Tk),Products,Waiting For,Reason Lost,Logged By",
    '1,5 Dec 2026,5:30 PM,Karim,Sold,Rina Akter,01712-345678,45000,10000,"Sofa, Chandelier",,,Phone app',
    "2,5 Dec 2026,5:30 PM,Karim,Lost,,,,,Bed,,Price too high,Admin",
    "",
  ]);
});

it("handles an empty period and defuses formula-looking names", () => {
  expect(leadReportCsv([], range)).toContain("Total,0");
  expect(leadReportCsv([{ ...base, customerName: "=1+1" }], range)).toContain(",'=1+1,");
});
