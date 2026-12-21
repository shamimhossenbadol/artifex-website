import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { Metadata } from "next";
import { AdminPageHeader, AdminPanel } from "@/components/admin/AdminPageHeader";
import { ShowroomChart } from "@/components/admin/showroom/ShowroomChart";
import { ShowroomDayPanel, type LeadItem } from "@/components/admin/showroom/ShowroomDayPanel";
import { ShowroomExploreForm } from "@/components/admin/showroom/ShowroomExploreForm";
import { ShowroomInsights } from "@/components/admin/showroom/ShowroomInsights";
import { ShowroomPinGate } from "@/components/admin/showroom/ShowroomPinGate";
import { LockShowroomButton } from "@/components/admin/showroom/LockShowroomButton";
import {
  ShowroomPhonesPanel,
  type PhoneSalesman,
} from "@/components/admin/showroom/ShowroomPhonesPanel";
import { ShowMoreRows } from "@/components/admin/ShowMore";
import { SoftNav } from "@/components/admin/SoftNav";
import { dayToDate, isRealDay, type ShowroomKpi } from "@/lib/showroom";
import {
  bucketLabel,
  bucketTick,
  exploreParams,
  rangeLabel,
  showroomExploreSchema,
} from "@/lib/showroom-explore";
import { cn } from "@/lib/utils";
import { requireAdmin } from "@/server/services/auth.service";
import { getShowroomAccess } from "@/server/services/showroom-pin.service";
import { getSalesmenWithPhones } from "@/server/services/showroom-device.service";
import {
  exploreShowroom,
  getShowroomDay,
  getShowroomSummary,
} from "@/server/services/showroom.service";
import {
  getDayLeads,
  getKnownSalesmen,
  getLeadStats,
  type ShowroomLeadRecord,
} from "@/server/services/showroom-lead.service";

export const metadata: Metadata = { title: "Showroom" };

const number = new Intl.NumberFormat("en-US");
const shortDate = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" });
const STAT = "bg-bg rounded-lg px-4 py-3.5";
const dayLabel = (day: string) =>
  dayToDate(day).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

/** Only what the day panel needs (no salesman keys or client ids); the time in Dhaka. */
const leadItem = (l: ShowroomLeadRecord): LeadItem => ({
  id: l.id,
  day: l.day,
  time: l.createdAt.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Dhaka",
  }),
  salesman: l.salesman,
  status: l.status,
  interests: l.interests,
  waitingFor: l.waitingFor,
  lostReason: l.lostReason,
  customerName: l.customerName,
  customerPhone: l.customerPhone,
  soldPrice: l.soldPrice,
  advanceAmount: l.advanceAmount,
  invoiceNumber: l.invoiceNumber,
});

function Change({ change, versus }: { change: number | null; versus?: string }) {
  if (change === null) {
    return <p className="text-small text-muted mt-1">{versus ? `– ${versus}` : "–"}</p>;
  }
  const Icon = change > 0 ? ArrowUpRight : change < 0 ? ArrowDownRight : Minus;
  return (
    <p
      className={cn(
        "text-small mt-1 inline-flex items-center gap-1",
        change > 0 ? "text-success" : change < 0 ? "text-danger" : "text-muted",
      )}
    >
      <Icon aria-hidden strokeWidth={1.5} className="size-4" />
      <span>
        {change > 0 ? "+" : ""}
        {change}%{versus && <span className="text-muted"> {versus}</span>}
      </span>
    </p>
  );
}

/**
 * Showroom (ADR-105, ADR-107, ADR-116; 07 §3.10): five KPI cards, the chosen day (its customers
 * per salesman and the customers logged, with Log customer), the explorer (any period, grouped by
 * day/week/month/year, for everyone or one salesman, optionally against the previous period), and
 * the customer insights for that period. Everything lives in the
 * URL, so a view can be bookmarked or shared. No visible title: the page opens on the cards, and
 * every control loads in place without a page reload (ADR-109).
 */
export default async function ShowroomPage({ searchParams }: PageProps<"/admin/showroom">) {
  const admin = await requireAdmin();
  // Showroom PIN (ADR-143): nothing below is loaded until this browser has entered it.
  const access = await getShowroomAccess(admin);
  if (access !== "open") {
    return (
      <>
        <AdminPageHeader title="Showroom" srOnly />
        <ShowroomPinGate pinSet={access === "locked"} />
      </>
    );
  }
  const query = showroomExploreSchema.parse(await searchParams);
  const summary = await getShowroomSummary();
  const today = summary.date;
  const day = query.day && isRealDay(query.day) && query.day <= today ? query.day : today;

  const data = await exploreShowroom(query, today);
  const [dayData, dayLeads, knownSalesmen, leadStats, phoneSalesmen] = await Promise.all([
    getShowroomDay(day),
    getDayLeads(day),
    getKnownSalesmen(today),
    getLeadStats(data.range, data.previousRange, data.salesman),
    getSalesmenWithPhones(),
  ]);
  const phones: PhoneSalesman[] = phoneSalesmen.map((s) => ({
    id: s.id,
    name: s.name,
    phones: s.phones.map((p) => ({
      id: p.id,
      label: p.label ?? "Phone",
      connected: shortDate(p.pairedAt),
      lastUsed: p.lastUsedAt ? shortDate(p.lastUsedAt) : null,
    })),
  }));

  // Links keep the current view; only what changes is overridden.
  const view = {
    range: data.range.preset,
    from: data.range.from,
    to: data.range.to,
    group: query.group,
    compare: data.compare,
    salesman: data.salesman ?? undefined,
  };
  const dayHref = (d: string) => `/admin/showroom${exploreParams({ ...view, day: d })}#day`;
  const zoomHref = (from: string, to: string) =>
    `/admin/showroom${exploreParams({ ...view, range: "custom", from, to, group: undefined, day: query.day })}`;
  // The day picker keeps the explorer's settings.
  const keep = exploreParams(view).slice(1);

  const kpis: { label: string; kpi: ShowroomKpi; versus: string }[] = [
    { label: "Today", kpi: summary.today, versus: "vs yesterday" },
    { label: "Yesterday", kpi: summary.yesterday, versus: "vs the day before" },
    { label: "This month", kpi: summary.thisMonth, versus: "vs same days last month" },
    { label: "Last month", kpi: summary.lastMonth, versus: "vs the month before" },
    { label: "This year", kpi: summary.thisYear, versus: "vs same days last year" },
  ];
  const period = rangeLabel(data.range);
  const who = data.salesman ?? "All salesmen";
  const unit = data.group;
  const topSalesman = data.salesmen[0]?.visitors ?? 0;
  const bars = data.buckets.map((b, i) => ({
    key: b.from,
    tick: bucketTick(b, data.group, i),
    label: bucketLabel(b, data.group),
    visitors: b.visitors,
    previous: b.previous,
    href: data.group === "day" ? dayHref(b.from) : zoomHref(b.from, b.to),
    selected: data.group === "day" && b.from === day,
  }));

  return (
    <>
      <AdminPageHeader title="Showroom" srOnly />
      <div className="-mt-2 mb-2 flex justify-end">
        <LockShowroomButton />
      </div>
      <SoftNav>
        <dl className="admin-stagger mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4 xl:grid-cols-5">
          {kpis.map((card) => (
            <div key={card.label} className="admin-card admin-lift p-4 sm:p-5">
              <dt className="text-small text-muted">{card.label}</dt>
              <dd>
                <span className="text-h2 mt-1 block lining-nums tabular-nums">
                  {number.format(card.kpi.value)}
                </span>
                <Change change={card.kpi.change} versus={card.versus} />
              </dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-col gap-6">
          <ShowroomDayPanel
            key={day}
            date={day}
            today={today}
            label={dayLabel(day)}
            total={dayData.total}
            entries={dayData.entries}
            leads={dayLeads.map(leadItem)}
            salesmen={knownSalesmen}
            baseQuery={keep}
          />

          <AdminPanel title="Explore visitors" hint={`${period} · ${who}`}>
            <ShowroomExploreForm
              range={data.range.preset}
              from={data.range.from}
              to={data.range.to}
              today={today}
              group={query.group}
              salesman={data.salesman}
              salesmanOptions={data.salesmanOptions}
              compare={data.compare}
              day={query.day}
            />

            <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className={STAT}>
                <dt className="text-small text-muted">Visitors</dt>
                <dd>
                  <span className="text-h2 block lining-nums tabular-nums">
                    {number.format(data.total.value)}
                  </span>
                  <Change change={data.total.change} versus="vs previous period" />
                </dd>
              </div>
              <div className={STAT}>
                <dt className="text-small text-muted">Days recorded</dt>
                <dd className="text-h2 lining-nums tabular-nums">
                  {number.format(data.recordedDays)}
                </dd>
              </div>
              <div className={STAT}>
                <dt className="text-small text-muted">Average per day</dt>
                <dd className="text-h2 lining-nums tabular-nums">{number.format(data.perDay)}</dd>
              </div>
              <div className={STAT}>
                <dt className="text-small text-muted">Best {unit}</dt>
                <dd>
                  <span className="text-h2 block lining-nums tabular-nums">
                    {data.best ? number.format(data.best.visitors) : "–"}
                  </span>
                  {data.best && (
                    <span className="text-small text-muted">
                      {bucketLabel(data.best, data.group)}
                    </span>
                  )}
                </dd>
              </div>
            </dl>

            <div className="mt-6">
              <p className="text-small text-muted mb-3">
                Visitors by {unit}
                {data.compare && (
                  <>
                    {" · "}
                    <span
                      aria-hidden
                      className="bg-gold mr-1 inline-block size-2.5 rounded-sm align-middle"
                    />
                    this period
                    <span
                      aria-hidden
                      className="bg-line mr-1 ml-3 inline-block size-2.5 rounded-sm align-middle"
                    />
                    previous ({rangeLabel(data.previousRange)})
                  </>
                )}
                {unit !== "day" && " · select a bar to zoom in"}
              </p>
              <ShowroomChart bars={bars} label={`Visitors by ${unit}`} />
            </div>
          </AdminPanel>

          <ShowroomInsights
            stats={leadStats.current}
            previous={leadStats.previous}
            hint={`${period} · ${who}`}
            exportHref={`/admin/showroom/leads.csv?from=${data.range.from}&to=${data.range.to}`}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <AdminPanel title="Salesmen" hint={`${period} · share of visitors`}>
              {data.salesmen.length === 0 ? (
                <p className="text-muted">No customers logged in this period.</p>
              ) : (
                <ol className="flex flex-col gap-3.5">
                  {data.salesmen.map((s, i) => (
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
                        <p
                          className={cn(
                            "truncate font-medium",
                            data.salesman === s.salesman ? "text-gold-dark" : "text-ink",
                          )}
                        >
                          {s.salesman}
                          <span className="text-small text-muted ml-2 font-normal tabular-nums">
                            {s.share}%
                          </span>
                        </p>
                        <div
                          className="bg-line mt-1.5 h-1.5 overflow-hidden rounded-full"
                          aria-hidden
                        >
                          <div
                            className="bg-espresso h-full rounded-full"
                            style={{
                              width: `${topSalesman > 0 ? (s.visitors / topSalesman) * 100 : 0}%`,
                            }}
                          />
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-ink block font-semibold tabular-nums">
                          {number.format(s.visitors)}
                        </span>
                        <span className="text-small text-muted block tabular-nums">
                          {s.days} {s.days === 1 ? "day" : "days"} · {s.perDay}/day
                        </span>
                        {data.compare && <Change change={s.change} />}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </AdminPanel>

            <AdminPanel title="Breakdown" hint={`By ${unit} · ${who} · newest first`}>
              <div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-muted border-line border-b text-left">
                      <th scope="col" className="py-2 font-medium">
                        Period
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Visitors
                      </th>
                      {data.compare && (
                        <>
                          <th scope="col" className="py-2 text-right font-medium">
                            Previous
                          </th>
                          <th scope="col" className="py-2 text-right font-medium">
                            Change
                          </th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <ShowMoreRows
                    limit={10}
                    colSpan={data.compare ? 4 : 2}
                    noun={`${unit === "day" ? "days" : `${unit}s`}`}
                    rows={[...data.buckets].reverse().map((b) => {
                      const change =
                        b.previous !== null && b.previous > 0
                          ? Math.round(((b.visitors - b.previous) / b.previous) * 100)
                          : null;
                      return (
                        <tr key={b.from} className="border-line border-b last:border-0">
                          <td className="text-ink py-2">{bucketLabel(b, data.group)}</td>
                          <td className="text-ink py-2 text-right font-medium tabular-nums">
                            {number.format(b.visitors)}
                          </td>
                          {data.compare && (
                            <>
                              <td className="text-muted py-2 text-right tabular-nums">
                                {number.format(b.previous ?? 0)}
                              </td>
                              <td
                                className={cn(
                                  "py-2 text-right tabular-nums",
                                  change === null || change === 0
                                    ? "text-muted"
                                    : change > 0
                                      ? "text-success"
                                      : "text-danger",
                                )}
                              >
                                {change === null ? "–" : `${change > 0 ? "+" : ""}${change}%`}
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  />
                </table>
              </div>
            </AdminPanel>
          </div>

          <ShowroomPhonesPanel salesmen={phones} />
        </div>
      </SoftNav>
    </>
  );
}
