import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { Metadata } from "next";
import { AdminPageHeader, AdminPanel } from "@/components/admin/AdminPageHeader";
import { ShowroomChart } from "@/components/admin/showroom/ShowroomChart";
import { ShowroomDayPanel } from "@/components/admin/showroom/ShowroomDayPanel";
import { ShowroomExploreForm } from "@/components/admin/showroom/ShowroomExploreForm";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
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
import {
  exploreShowroom,
  getShowroomDay,
  getShowroomSummary,
} from "@/server/services/showroom.service";

export const metadata: Metadata = { title: "Showroom" };

const number = new Intl.NumberFormat("en-US");
const dayLabel = (day: string) =>
  dayToDate(day).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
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
 * Showroom visitors (ADR-105, ADR-107; 07 §3.10): five KPI cards, the chosen day's salesmen with
 * corrections, then the explorer: any period (presets or dates), grouped by day/week/month/year,
 * for everyone or one salesman, optionally against the previous period. Everything lives in the
 * URL, so a view can be bookmarked or shared.
 */
export default async function ShowroomPage({ searchParams }: PageProps<"/admin/showroom">) {
  await requireAdmin();
  const query = showroomExploreSchema.parse(await searchParams);
  const summary = await getShowroomSummary();
  const today = summary.date;
  const day = query.day && isRealDay(query.day) && query.day <= today ? query.day : today;

  const [data, dayData] = await Promise.all([exploreShowroom(query, today), getShowroomDay(day)]);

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
  // The day picker keeps the explorer's settings as hidden fields.
  const keep = [...new URLSearchParams(exploreParams(view).slice(1))];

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
      <AdminPageHeader title="Showroom" />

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
        <AdminPanel
          title="Day"
          hint="Pick a date, or a day in the chart below. Edits replace that day's list."
          action={
            <form method="get" action="/admin/showroom" className="flex items-center gap-2">
              {keep.map(([k, v]) => (
                <input key={k} type="hidden" name={k} value={v} />
              ))}
              <label className="sr-only" htmlFor="pick-day">
                Day
              </label>
              <Input
                id="pick-day"
                type="date"
                name="day"
                defaultValue={day}
                max={today}
                className="w-40"
              />
              <Button type="submit" variant="secondary">
                Show
              </Button>
            </form>
          }
        >
          <div id="day" className="scroll-mt-6">
            <ShowroomDayPanel
              key={day}
              date={day}
              label={dayLabel(day)}
              total={dayData.total}
              entries={dayData.entries}
            />
          </div>
        </AdminPanel>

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

          <dl className="border-line mt-5 grid grid-cols-2 gap-4 border-t pt-5 lg:grid-cols-4">
            <div>
              <dt className="text-small text-muted">Visitors</dt>
              <dd>
                <span className="text-h2 block lining-nums tabular-nums">
                  {number.format(data.total.value)}
                </span>
                <Change change={data.total.change} versus="vs previous period" />
              </dd>
            </div>
            <div>
              <dt className="text-small text-muted">Days recorded</dt>
              <dd className="text-h2 lining-nums tabular-nums">
                {number.format(data.recordedDays)}
              </dd>
            </div>
            <div>
              <dt className="text-small text-muted">Average per day</dt>
              <dd className="text-h2 lining-nums tabular-nums">{number.format(data.perDay)}</dd>
            </div>
            <div>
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
            <p className="text-small text-muted mb-2">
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

        <div className="grid gap-6 lg:grid-cols-2">
          <AdminPanel title="Salesmen" hint={`${period} · share of visitors`}>
            {data.salesmen.length === 0 ? (
              <p className="text-muted">No salesmen recorded in this period.</p>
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
            <div className="max-h-[28rem] overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="bg-surface sticky top-0">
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
                <tbody>
                  {[...data.buckets].reverse().map((b) => {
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
                </tbody>
              </table>
            </div>
          </AdminPanel>
        </div>
      </div>
    </>
  );
}
