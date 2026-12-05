// Showroom insights for the explorer's period and salesman (ADR-116). Built to decide three
// things: how to bring more customers in (when they come, what they come for), what they expect
// (what they want, what follow-ups wait for), and what we get wrong (why sales are lost, and for
// which products). Plain-language findings first, then the evidence. Server-rendered, no client JS.
import { CircleAlert, CircleCheck, Download, Lightbulb } from "lucide-react";
import { percentChange } from "@/lib/analytics";
import {
  WEEKDAYS,
  hourLabel,
  type CountRow,
  type Insight,
  type LeadStats,
} from "@/lib/showroom-lead-stats";
import type { LeadStatus } from "@/lib/showroom-leads";
import { cn } from "@/lib/utils";
import { AdminPanel } from "../AdminPageHeader";
import { LEAD_STATUS_BAR } from "./lead-ui";

const number = new Intl.NumberFormat("en-US");
const STAT = "bg-bg rounded-lg px-4 py-3.5";
const H3 = "text-ink text-sm font-semibold";
/** Opening hours shown in the heatmap at least (more when customers were logged outside them). */
const OPEN_FROM = 10;
const OPEN_TO = 21;

/** A token colour at a strength (0–1) over the page background: heatmap cells. */
const shade = (token: string, strength: number) =>
  strength <= 0
    ? undefined
    : `color-mix(in oklab, var(${token}) ${Math.round(12 + strength * 88)}%, var(--color-bg))`;

function Delta({ value, previous, points }: { value: number; previous: number; points?: boolean }) {
  const change = points ? value - previous : percentChange(value, previous);
  if (change === null) return <span className="text-small text-muted block">– vs previous</span>;
  return (
    <span
      className={cn(
        "text-small block",
        change > 0 ? "text-success" : change < 0 ? "text-danger" : "text-muted",
      )}
    >
      {change > 0 ? "+" : ""}
      {change}
      {points ? " pts" : "%"} <span className="text-muted">vs previous</span>
    </span>
  );
}

function Bars({
  rows,
  empty,
  barClass = "bg-espresso",
  tag,
}: {
  rows: CountRow[];
  empty: string;
  barClass?: string | ((value: string) => string);
  /** A small label after the name (e.g. "fixable"). */
  tag?: (value: string) => string | null;
}) {
  const top = Math.max(0, ...rows.map((r) => r.count));
  if (rows.length === 0) return <p className="text-small text-muted">{empty}</p>;
  return (
    <ol className="flex flex-col gap-2.5">
      {rows.map((r) => {
        const label = tag?.(r.value);
        return (
          <li
            key={r.value}
            className="grid grid-cols-[minmax(0,11rem)_1fr_auto] items-center gap-3"
          >
            <span className="text-small text-ink-soft truncate">
              {r.label}
              {label && (
                <span className="text-danger ml-1.5 text-[11px] font-semibold tracking-wide uppercase">
                  {label}
                </span>
              )}
            </span>
            <span className="bg-line h-2 overflow-hidden rounded-full" aria-hidden>
              <span
                className={cn(
                  "block h-full rounded-full",
                  typeof barClass === "function" ? barClass(r.value) : barClass,
                )}
                style={{ width: `${top > 0 ? (r.count / top) * 100 : 0}%` }}
              />
            </span>
            <span className="text-small text-ink text-right font-medium tabular-nums">
              {number.format(r.count)}
              <span className="text-muted ml-1.5 inline-block w-9 font-normal">{r.share}%</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Finding({ insight }: { insight: Insight }) {
  const Icon =
    insight.tone === "bad" ? CircleAlert : insight.tone === "good" ? CircleCheck : Lightbulb;
  return (
    <li className="bg-bg flex gap-3 rounded-lg p-4">
      <Icon
        aria-hidden
        strokeWidth={1.5}
        className={cn(
          "mt-0.5 size-5 shrink-0",
          insight.tone === "bad"
            ? "text-danger"
            : insight.tone === "good"
              ? "text-success"
              : "text-gold-dark",
        )}
      />
      <div className="min-w-0">
        <p className="text-ink text-sm font-semibold">{insight.title}</p>
        <p className="text-small text-ink-soft mt-0.5">{insight.text}</p>
      </div>
    </li>
  );
}

export function ShowroomInsights({
  stats,
  previous,
  insights,
  hint,
  exportHref,
}: {
  stats: LeadStats;
  previous: LeadStats;
  insights: Insight[];
  hint: string;
  exportHref: string;
}) {
  const open = stats.hot + stats.followUp;
  const { matrix } = stats;
  const matrixTop = Math.max(0, ...matrix.cells.flat());
  // Hours shown: opening hours, widened to any hour with customers.
  const used = stats.byHour.flatMap((n, h) => (n > 0 ? [h] : []));
  const from = Math.min(OPEN_FROM, ...used);
  const to = Math.max(OPEN_TO, ...used);
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const heatTop = Math.max(0, ...stats.heat.flat());

  return (
    <AdminPanel
      title="Customer insights"
      hint={hint}
      action={
        <a
          href={exportHref}
          download
          className="border-line bg-surface text-ink hover:border-ink focus-visible:focus-ring inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-200 max-sm:size-10 max-sm:justify-center max-sm:px-0"
        >
          <Download aria-hidden strokeWidth={1.5} className="size-4" />
          <span className="max-sm:sr-only">CSV</span>
          <span className="sr-only"> export of the customers in this period</span>
        </a>
      }
    >
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className={STAT}>
          <dt className="text-small text-muted">Customers logged</dt>
          <dd>
            <span className="text-h2 block lining-nums tabular-nums">
              {number.format(stats.leads)}
            </span>
            <Delta value={stats.leads} previous={previous.leads} />
          </dd>
        </div>
        <div className={STAT}>
          <dt className="text-small text-muted">Bought (sold + advance)</dt>
          <dd>
            <span className="text-h2 block lining-nums tabular-nums">
              {stats.conversion === null ? "–" : `${stats.conversion}%`}
            </span>
            {stats.conversion !== null && previous.conversion !== null ? (
              <Delta value={stats.conversion} previous={previous.conversion} points />
            ) : (
              <span className="text-small text-muted block">
                {number.format(stats.won)} customers
              </span>
            )}
          </dd>
        </div>
        <div className={STAT}>
          <dt className="text-small text-muted">Lost</dt>
          <dd>
            <span className="text-h2 block lining-nums tabular-nums">
              {stats.lossRate === null ? "–" : `${stats.lossRate}%`}
            </span>
            <span className="text-small text-muted block">
              {number.format(stats.lost)} customers
              {stats.fixableShare !== null && (
                <span className="text-danger"> · {stats.fixableShare}% fixable</span>
              )}
            </span>
          </dd>
        </div>
        <div className={STAT}>
          <dt className="text-small text-muted">Still to win</dt>
          <dd>
            <span className="text-h2 block lining-nums tabular-nums">{number.format(open)}</span>
            <span className="text-small text-muted block">
              {stats.hot} hot · {stats.followUp} follow-up
            </span>
          </dd>
        </div>
      </dl>

      {stats.leads === 0 ? (
        <p className="text-muted mt-6">
          No customers logged in this period yet. Each customer logged from the app or with Log
          customer feeds these insights.
        </p>
      ) : (
        <>
          {/* Outcome of every customer, as one bar. */}
          <div className="mt-6">
            <div className="flex h-3 overflow-hidden rounded-full" aria-hidden>
              {stats.byStatus.map((s) =>
                s.count > 0 ? (
                  <span
                    key={s.value}
                    className={LEAD_STATUS_BAR[s.value as LeadStatus]}
                    style={{ width: `${(s.count / stats.leads) * 100}%` }}
                  />
                ) : null,
              )}
            </div>
            <ul className="text-small mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5">
              {stats.byStatus.map((s) => (
                <li key={s.value} className="text-ink-soft inline-flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className={cn("size-2.5 rounded-sm", LEAD_STATUS_BAR[s.value as LeadStatus])}
                  />
                  {s.label}
                  <span className="text-ink font-medium tabular-nums">{s.count}</span>
                  <span className="text-muted tabular-nums">{s.share}%</span>
                </li>
              ))}
            </ul>
          </div>

          {insights.length > 0 && (
            <section className="mt-8" aria-labelledby="insights-findings">
              <h3 id="insights-findings" className={cn(H3, "mb-3")}>
                What the numbers say
              </h3>
              <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {insights.map((i) => (
                  <Finding key={i.title} insight={i} />
                ))}
              </ul>
            </section>
          )}

          <div className="mt-8 grid gap-x-10 gap-y-8 lg:grid-cols-2">
            <section>
              <h3 className={H3}>What customers come for</h3>
              <p className="text-small text-muted mb-3">Hot, browsing and lost customers</p>
              <Bars rows={stats.demand} empty="Nothing recorded yet." barClass="bg-gold" />
            </section>
            <section>
              <h3 className={H3}>Why we lose sales</h3>
              <p className="text-small text-muted mb-3">
                Fixable = range, price, stock or service: ours to solve
              </p>
              <Bars
                rows={stats.lostReasons}
                empty="No lost sales in this period."
                barClass={(v) =>
                  stats.lostReasons.find((r) => r.value === v)?.fixable ? "bg-danger" : "bg-line"
                }
                tag={(v) =>
                  stats.lostReasons.find((r) => r.value === v)?.fixable ? "fixable" : null
                }
              />
            </section>
          </div>

          {matrix.rows.length > 0 && (
            <section className="mt-8">
              <h3 className={H3}>Where we lose: what they came for × why they left</h3>
              <p className="text-small text-muted mb-3">
                Lost customers. Darker = more. Fix the darkest cells first.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] border-separate border-spacing-1 text-sm">
                  <thead>
                    <tr>
                      <th scope="col" className="text-small text-muted w-36 text-left font-medium">
                        Came for
                      </th>
                      {matrix.columns.map((c) => (
                        <th
                          key={c.value}
                          scope="col"
                          className={cn(
                            "text-small px-1 pb-1 text-center align-bottom leading-tight font-medium",
                            c.fixable ? "text-ink-soft" : "text-muted",
                          )}
                        >
                          {c.label}
                        </th>
                      ))}
                      <th scope="col" className="text-small text-muted px-2 text-right font-medium">
                        Lost / asked
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {matrix.rows.map((row, r) => (
                      <tr key={row.value}>
                        <th scope="row" className="text-ink truncate pr-2 text-left font-medium">
                          {row.label}
                        </th>
                        {matrix.cells[r]!.map((n, c) => (
                          <td
                            key={matrix.columns[c]!.value}
                            className={cn(
                              "h-10 min-w-12 rounded-md text-center tabular-nums",
                              n === 0
                                ? "bg-bg text-line"
                                : n / matrixTop > 0.55
                                  ? "font-semibold text-white"
                                  : "text-ink",
                            )}
                            style={{
                              backgroundColor: shade(
                                matrix.columns[c]!.fixable ? "--color-danger" : "--color-walnut",
                                matrixTop > 0 ? n / matrixTop : 0,
                              ),
                            }}
                          >
                            {n === 0 ? "·" : n}
                          </td>
                        ))}
                        <td className="text-small text-muted px-2 text-right tabular-nums">
                          {row.lost} / {row.asked}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <div className="mt-8 grid gap-x-10 gap-y-8 xl:grid-cols-[1.6fr_1fr]">
            <section>
              <h3 className={H3}>When customers come</h3>
              <p className="text-small text-muted mb-3">
                Customers by day and hour (when they were logged). Staff and advertise for the busy
                slots.
              </p>
              <div className="overflow-x-auto">
                <table className="border-separate border-spacing-0.5 text-xs">
                  <thead>
                    <tr>
                      <th scope="col" className="sr-only">
                        Day
                      </th>
                      {hours.map((h) => (
                        <th
                          key={h}
                          scope="col"
                          className="text-muted w-8 pb-1 text-center font-normal"
                        >
                          {h % 2 === from % 2 ? hourLabel(h).replace(" ", "") : ""}
                          <span className="sr-only">{h % 2 === from % 2 ? "" : hourLabel(h)}</span>
                        </th>
                      ))}
                      <th scope="col" className="text-muted pl-2 text-right font-normal">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {WEEKDAYS.map((day, d) => (
                      <tr key={day}>
                        <th scope="row" className="text-ink-soft pr-2 text-left font-medium">
                          {day}
                        </th>
                        {hours.map((h) => {
                          const n = stats.heat[d]![h]!;
                          return (
                            <td
                              key={h}
                              title={`${day} ${hourLabel(h)}: ${n}`}
                              className={cn(
                                "bg-bg h-7 w-8 rounded text-center tabular-nums",
                                n > 0 && n / heatTop > 0.55 ? "text-white" : "text-ink-soft",
                              )}
                              style={{
                                backgroundColor: shade(
                                  "--color-gold-dark",
                                  heatTop > 0 ? n / heatTop : 0,
                                ),
                              }}
                            >
                              {n > 0 ? n : <span className="sr-only">0</span>}
                            </td>
                          );
                        })}
                        <td className="text-ink pl-2 text-right font-semibold tabular-nums">
                          {stats.byWeekday[d]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section>
              <h3 className={H3}>What follow-ups wait for</h3>
              <p className="text-small text-muted mb-3">Customers who need time before buying</p>
              <Bars
                rows={stats.waitingFor}
                empty="No follow-ups in this period."
                barClass="bg-gold"
              />
            </section>
          </div>

          <section className="mt-8">
            <h3 className={cn(H3, "mb-3")}>Salesmen</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm">
                <thead>
                  <tr className="text-muted border-line border-b text-left">
                    <th scope="col" className="py-2 font-medium">
                      Salesman
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Customers
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Bought
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Conversion
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Lost (fixable)
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      To win
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {stats.salesmen.map((s) => (
                    <tr key={s.key} className="border-line border-b last:border-0">
                      <td className="text-ink py-2.5 font-medium">{s.salesman}</td>
                      <td className="py-2.5 text-right tabular-nums">{s.leads}</td>
                      <td className="text-success py-2.5 text-right font-medium tabular-nums">
                        {s.won}
                      </td>
                      <td className="py-2.5 text-right">
                        <span className="inline-flex items-center justify-end gap-2">
                          <span
                            className="bg-line hidden h-1.5 w-16 overflow-hidden rounded-full sm:block"
                            aria-hidden
                          >
                            <span
                              className="bg-success block h-full rounded-full"
                              style={{ width: `${s.conversion ?? 0}%` }}
                            />
                          </span>
                          <span className="text-ink w-10 font-semibold tabular-nums">
                            {s.conversion === null ? "–" : `${s.conversion}%`}
                          </span>
                        </span>
                      </td>
                      <td className="text-danger py-2.5 text-right tabular-nums">
                        {s.lost}
                        <span className="text-muted"> ({s.fixableLost})</span>
                      </td>
                      <td className="py-2.5 text-right tabular-nums">{s.open}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-small text-muted mt-3">
              Bought = sold + advance paid · conversion = bought ÷ customers · to win = hot +
              follow-up.
            </p>
          </section>
        </>
      )}
    </AdminPanel>
  );
}
