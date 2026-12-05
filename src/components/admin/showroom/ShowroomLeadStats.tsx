// Lead analytics for the explorer's period and salesman (ADR-112): leads, wins, conversion and
// revenue against the previous period, the outcome of every lead, why sales were lost, what people
// came for, where they heard of Artifex, what sold, and each salesman's conversion. Server-rendered.
import { Download } from "lucide-react";
import { percentChange } from "@/lib/analytics";
import type { LeadStatus } from "@/lib/showroom-leads";
import type { CountRow, LeadStats } from "@/lib/showroom-lead-stats";
import { cn } from "@/lib/utils";
import { AdminPanel } from "../AdminPageHeader";
import { LEAD_STATUS_BAR, formatTaka } from "./lead-ui";

const number = new Intl.NumberFormat("en-US");
const STAT = "bg-bg rounded-lg px-4 py-3.5";

function Delta({ value, previous }: { value: number; previous: number }) {
  const change = percentChange(value, previous);
  if (change === null) return <span className="text-small text-muted block">– vs previous</span>;
  return (
    <span
      className={cn(
        "text-small block",
        change > 0 ? "text-success" : change < 0 ? "text-danger" : "text-muted",
      )}
    >
      {change > 0 ? "+" : ""}
      {change}% <span className="text-muted">vs previous</span>
    </span>
  );
}

function Bars({
  title,
  rows,
  empty,
  barClass = "bg-espresso",
  barFor,
}: {
  title: string;
  rows: CountRow[];
  empty: string;
  barClass?: string;
  barFor?: (value: string) => string;
}) {
  const top = Math.max(0, ...rows.map((r) => r.count));
  const total = rows.reduce((n, r) => n + r.count, 0);
  return (
    <div>
      <h3 className="text-ink mb-3 text-sm font-semibold">{title}</h3>
      {total === 0 ? (
        <p className="text-small text-muted">{empty}</p>
      ) : (
        <ol className="flex flex-col gap-2.5">
          {rows.map((r) => (
            <li
              key={r.value}
              className="grid grid-cols-[minmax(0,9.5rem)_1fr_auto] items-center gap-3"
            >
              <span className="text-small text-ink-soft truncate">{r.label}</span>
              <span className="bg-line h-2 overflow-hidden rounded-full" aria-hidden>
                <span
                  className={cn("block h-full rounded-full", barFor?.(r.value) ?? barClass)}
                  style={{ width: `${top > 0 ? (r.count / top) * 100 : 0}%` }}
                />
              </span>
              <span className="text-small text-ink text-right font-medium tabular-nums">
                {number.format(r.count)}
                <span className="text-muted ml-1.5 font-normal">
                  {Math.round((r.count / total) * 100)}%
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function ShowroomLeadStats({
  stats,
  previous,
  hint,
  exportHref,
  visitors,
}: {
  stats: LeadStats;
  previous: LeadStats;
  hint: string;
  exportHref: string;
  /** All visitors in the period (counts and leads), to show how many were logged as leads. */
  visitors: number;
}) {
  const logged = visitors > 0 ? Math.min(100, Math.round((stats.people / visitors) * 100)) : null;
  return (
    <AdminPanel
      title="Leads & sales"
      hint={hint}
      action={
        <a
          href={exportHref}
          download
          className="border-line bg-surface text-ink hover:border-ink focus-visible:focus-ring inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-200 max-sm:size-10 max-sm:justify-center max-sm:px-0"
        >
          <Download aria-hidden strokeWidth={1.5} className="size-4" />
          <span className="max-sm:sr-only">CSV</span>
          <span className="sr-only"> export of the leads in this period</span>
        </a>
      }
    >
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className={STAT}>
          <dt className="text-small text-muted">Leads</dt>
          <dd>
            <span className="text-h2 block lining-nums tabular-nums">
              {number.format(stats.leads)}
            </span>
            <span className="text-small text-muted block">
              {number.format(stats.people)} people
              {logged !== null && ` · ${logged}% of visitors`}
            </span>
          </dd>
        </div>
        <div className={STAT}>
          <dt className="text-small text-muted">Won (sold + advance)</dt>
          <dd>
            <span className="text-h2 block lining-nums tabular-nums">
              {number.format(stats.won)}
            </span>
            <Delta value={stats.won} previous={previous.won} />
          </dd>
        </div>
        <div className={STAT}>
          <dt className="text-small text-muted">Conversion</dt>
          <dd>
            <span className="text-h2 block lining-nums tabular-nums">
              {stats.conversion === null ? "–" : `${stats.conversion}%`}
            </span>
            <span className="text-small text-muted block">
              {previous.conversion === null ? "–" : `${previous.conversion}%`} previous period
            </span>
          </dd>
        </div>
        <div className={STAT}>
          <dt className="text-small text-muted">Sales value</dt>
          <dd>
            <span className="text-h2 block lining-nums tabular-nums">
              {formatTaka(stats.revenue)}
            </span>
            {stats.advances > 0 ? (
              <span className="text-small text-muted block">
                {formatTaka(stats.advances)} in advances
              </span>
            ) : (
              <Delta value={stats.revenue} previous={previous.revenue} />
            )}
          </dd>
        </div>
      </dl>

      {stats.leads === 0 ? (
        <p className="text-muted mt-6">
          No leads in this period yet. Leads logged from the app or with Add lead show up here.
        </p>
      ) : (
        <>
          <div className="mt-6 grid gap-x-10 gap-y-8 lg:grid-cols-2">
            <Bars
              title="Outcome"
              rows={stats.byStatus}
              empty="No leads."
              barFor={(v) => LEAD_STATUS_BAR[v as LeadStatus] ?? "bg-espresso"}
            />
            <Bars
              title="Why sales were lost"
              rows={stats.lostReasons}
              empty="No lost sales in this period."
              barClass="bg-danger"
            />
            <Bars
              title="What they came for"
              rows={stats.interests}
              empty="No interests recorded."
              barClass="bg-gold"
            />
            <Bars
              title="Heard about us"
              rows={stats.sources}
              empty="Nobody said where they heard of us."
              barClass="bg-walnut"
            />
          </div>

          <div className="mt-8 grid gap-x-10 gap-y-8 lg:grid-cols-2">
            <div>
              <h3 className="text-ink mb-3 text-sm font-semibold">Products sold</h3>
              {stats.products.length === 0 ? (
                <p className="text-small text-muted">
                  No product names on won leads yet. Add the product when logging a sale.
                </p>
              ) : (
                <ol className="flex flex-col">
                  {stats.products.map((p, i) => (
                    <li
                      key={p.name}
                      className="border-line flex items-center gap-3 border-b py-2 last:border-0"
                    >
                      <span className="text-small text-muted w-5 tabular-nums">{i + 1}</span>
                      <span className="text-ink min-w-0 flex-1 truncate">{p.name}</span>
                      <span className="text-small text-muted tabular-nums">× {p.count}</span>
                      <span className="text-ink w-24 text-right font-medium tabular-nums">
                        {p.amount > 0 ? formatTaka(p.amount) : "–"}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div>
              <h3 className="text-ink mb-3 text-sm font-semibold">Salesmen</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-muted border-line border-b text-left">
                      <th scope="col" className="py-2 font-medium">
                        Salesman
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Leads
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Won
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Lost
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Conv.
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Sales
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.salesmen.map((s) => (
                      <tr key={s.key} className="border-line border-b last:border-0">
                        <td className="text-ink py-2 font-medium">{s.salesman}</td>
                        <td className="py-2 text-right tabular-nums">{s.leads}</td>
                        <td className="text-success py-2 text-right font-medium tabular-nums">
                          {s.won}
                        </td>
                        <td className="text-danger py-2 text-right tabular-nums">{s.lost}</td>
                        <td className="py-2 text-right tabular-nums">
                          {s.conversion === null ? "–" : `${s.conversion}%`}
                        </td>
                        <td className="text-ink py-2 text-right tabular-nums">
                          {s.revenue > 0 ? formatTaka(s.revenue) : "–"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          <p className="text-small text-muted mt-6">
            Won = Sold + Advance paid · conversion = won ÷ leads.
          </p>
        </>
      )}
    </AdminPanel>
  );
}
