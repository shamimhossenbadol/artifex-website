import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, Minus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader, AdminPanel } from "@/components/admin/AdminPageHeader";
import { ShowroomDayPanel } from "@/components/admin/showroom/ShowroomDayPanel";
import { ShowroomMonthChart } from "@/components/admin/showroom/ShowroomMonthChart";
import {
  dayToDate,
  isRealDay,
  monthEnd,
  parseMonth,
  shiftMonth,
  type ShowroomKpi,
} from "@/lib/showroom";
import { cn } from "@/lib/utils";
import { requireAdmin } from "@/server/services/auth.service";
import {
  getShowroomDay,
  getShowroomMonth,
  getShowroomSummary,
} from "@/server/services/showroom.service";

export const metadata: Metadata = { title: "Showroom" };

const number = new Intl.NumberFormat("en-US");
const monthLabel = (month: string) =>
  dayToDate(`${month}-01`).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
const dayLabel = (day: string) =>
  dayToDate(day).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

const NAV_BUTTON =
  "text-ink-soft hover:text-ink hover:bg-sand inline-flex size-10 items-center justify-center rounded-md transition-colors";

function Change({ kpi, versus }: { kpi: ShowroomKpi; versus: string }) {
  if (kpi.change === null) {
    return <p className="text-small text-muted mt-1">{`– ${versus}`}</p>;
  }
  const Icon = kpi.change > 0 ? ArrowUpRight : kpi.change < 0 ? ArrowDownRight : Minus;
  return (
    <p
      className={cn(
        "text-small mt-1 inline-flex items-center gap-1",
        kpi.change > 0 ? "text-success" : kpi.change < 0 ? "text-danger" : "text-muted",
      )}
    >
      <Icon aria-hidden strokeWidth={1.5} className="size-4" />
      <span>
        {kpi.change > 0 ? "+" : ""}
        {kpi.change}% <span className="text-muted">{versus}</span>
      </span>
    </p>
  );
}

/**
 * Showroom visitors (ADR-105, 07 §3.10): KPIs with % change (day, month and year, ADR-106), the
 * chosen day's salesmen with corrections, then the month's daily chart and salesman leaderboard. Data comes from the Android app
 * (POST /api/showroom/visits) or "Edit day".
 */
export default async function ShowroomPage({ searchParams }: PageProps<"/admin/showroom">) {
  await requireAdmin();
  const params = await searchParams;
  const summary = await getShowroomSummary();
  const today = summary.date;
  const thisMonth = today.slice(0, 7);
  const requested = parseMonth(params.month);
  const month = requested && requested <= thisMonth ? requested : thisMonth;
  const rawDay = typeof params.day === "string" ? params.day : "";
  const day =
    isRealDay(rawDay) && rawDay.startsWith(month) && rawDay <= today
      ? rawDay
      : month === thisMonth
        ? today
        : monthEnd(month);

  const [monthData, dayData] = await Promise.all([getShowroomMonth(month), getShowroomDay(day)]);
  const prevMonth = shiftMonth(`${month}-01`, -1).slice(0, 7);
  const nextMonth = shiftMonth(`${month}-01`, 1).slice(0, 7);
  const href = (m: string, d?: string) => `/admin/showroom?month=${m}${d ? `&day=${d}` : ""}`;

  const kpis = [
    { label: "Today", kpi: summary.today, versus: "vs yesterday" },
    { label: "Yesterday", kpi: summary.yesterday, versus: "vs the day before" },
    { label: "This month", kpi: summary.thisMonth, versus: "vs same days last month" },
    { label: "Last month", kpi: summary.lastMonth, versus: "vs the month before" },
    { label: "This year", kpi: summary.thisYear, versus: "vs same days last year" },
    { label: "Last year", kpi: summary.lastYear, versus: "vs the year before" },
  ];
  const topSalesman = monthData.salesmen[0]?.visitors ?? 0;

  return (
    <>
      <AdminPageHeader
        title="Showroom"
        action={
          <nav aria-label="Month" className="admin-card inline-flex items-center gap-1 p-1">
            <Link href={href(prevMonth)} className={NAV_BUTTON}>
              <ChevronLeft aria-hidden strokeWidth={1.5} className="size-5" />
              <span className="sr-only">Previous month</span>
            </Link>
            <span className="text-ink min-w-32 text-center text-sm font-semibold">
              {monthLabel(month)}
            </span>
            {month < thisMonth ? (
              <Link href={href(nextMonth)} className={NAV_BUTTON}>
                <ChevronRight aria-hidden strokeWidth={1.5} className="size-5" />
                <span className="sr-only">Next month</span>
              </Link>
            ) : (
              <span aria-hidden className={cn(NAV_BUTTON, "text-line hover:text-line")}>
                <ChevronRight strokeWidth={1.5} className="size-5" />
              </span>
            )}
          </nav>
        }
      />

      <dl className="admin-stagger mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4 xl:grid-cols-6">
        {kpis.map((card) => (
          <div key={card.label} className="admin-card admin-lift p-4 sm:p-5">
            <dt className="text-small text-muted">{card.label}</dt>
            <dd>
              <span className="text-h2 mt-1 block lining-nums tabular-nums">
                {number.format(card.kpi.value)}
              </span>
              <Change kpi={card.kpi} versus={card.versus} />
            </dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 lg:grid-cols-3">
        <AdminPanel
          title="Day"
          hint="Pick a day in the chart below. Edits replace that day's list."
          className="lg:col-span-3"
        >
          <ShowroomDayPanel
            key={day}
            date={day}
            label={dayLabel(day)}
            total={dayData.total}
            entries={dayData.entries}
          />
        </AdminPanel>

        <AdminPanel
          title="Visitors per day"
          hint={
            monthData.total > 0
              ? `${number.format(monthData.total)} in ${monthLabel(month)} · best day ${
                  monthData.best
                    ? `${Number(monthData.best.day.slice(8))} (${number.format(monthData.best.visitors)})`
                    : "–"
                }`
              : `No visitors recorded in ${monthLabel(month)} yet.`
          }
          className="lg:col-span-2"
        >
          <ShowroomMonthChart
            days={monthData.days}
            average={monthData.average}
            selected={day}
            today={today}
            hrefFor={(d) => href(month, d)}
          />
        </AdminPanel>

        <AdminPanel title="Salesmen this month" hint="Visitors, days worked and per-day average">
          {monthData.salesmen.length === 0 ? (
            <p className="text-muted">No salesmen recorded this month.</p>
          ) : (
            <ol className="flex flex-col gap-3.5">
              {monthData.salesmen.map((s, i) => (
                <li
                  key={s.salesman}
                  className="grid grid-cols-[1.5rem_1fr_auto] items-center gap-3"
                >
                  <span
                    className={cn(
                      "text-small tabular-nums",
                      i === 0 ? "text-gold-dark font-semibold" : "text-muted",
                    )}
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-ink truncate font-medium">{s.salesman}</p>
                    <div className="bg-line mt-1.5 h-1.5 overflow-hidden rounded-full" aria-hidden>
                      <div
                        className="bg-espresso h-full rounded-full"
                        style={{
                          width: `${topSalesman > 0 ? (s.visitors / topSalesman) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                  <p className="text-right">
                    <span className="text-ink block font-semibold tabular-nums">
                      {number.format(s.visitors)}
                    </span>
                    <span className="text-small text-muted block tabular-nums">
                      {s.days} {s.days === 1 ? "day" : "days"} · {s.perDay}/day
                    </span>
                  </p>
                </li>
              ))}
            </ol>
          )}
        </AdminPanel>
      </div>
    </>
  );
}
