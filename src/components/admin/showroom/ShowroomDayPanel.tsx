"use client";
// One day's walk-ins (ADR-105, ADR-109): a panel whose header holds the date picker (choosing a
// date loads it at once, no Show button) and the Edit / Add button. The body is the day's total
// and its salesmen, best first, each with a share-of-day bar; editing swaps in the editor.
import { CalendarDays, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { AdminPanel } from "../AdminPageHeader";
import { useSoftNavigate } from "../SoftNav";
import { ShowroomDayEditor } from "./ShowroomDayEditor";

const number = new Intl.NumberFormat("en-US");

const HEADER_CONTROL =
  "border-line bg-surface text-ink hover:border-ink focus-visible:focus-ring inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-200";

export function ShowroomDayPanel({
  date,
  today,
  label,
  total,
  entries,
  baseQuery,
}: {
  date: string;
  today: string;
  label: string;
  total: number;
  entries: { salesman: string; visitors: number }[];
  /** The explorer's current settings, kept when another day is picked. */
  baseQuery: string;
}) {
  const navigate = useSoftNavigate();
  const [editing, setEditing] = useState(false);
  const top = entries[0]?.visitors ?? 0;
  const empty = entries.length === 0;

  const pick = (day: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today) return;
    const params = new URLSearchParams(baseQuery);
    if (day === today) params.delete("day");
    else params.set("day", day);
    const qs = params.toString();
    setEditing(false);
    navigate(`/admin/showroom${qs ? `?${qs}` : ""}`);
  };

  return (
    <AdminPanel
      title="Day"
      hint={label}
      action={
        <div className="flex shrink-0 items-center gap-2">
          <label className={cn(HEADER_CONTROL, "relative cursor-pointer px-3 sm:px-4")}>
            <CalendarDays
              aria-hidden
              strokeWidth={1.5}
              className="text-muted size-4 max-sm:hidden"
            />
            <span className="sr-only">Day</span>
            <input
              key={date}
              type="date"
              defaultValue={date}
              max={today}
              onChange={(e) => pick(e.target.value)}
              className="text-ink w-[7.75rem] bg-transparent text-sm tabular-nums outline-none sm:w-[8.5rem]"
            />
          </label>
          {!editing && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className={cn(
                HEADER_CONTROL,
                "bg-ink border-ink text-bg hover:bg-ink-soft max-sm:size-10 max-sm:justify-center max-sm:px-0",
              )}
            >
              {empty ? (
                <Plus aria-hidden strokeWidth={1.75} className="size-4" />
              ) : (
                <Pencil aria-hidden strokeWidth={1.5} className="size-4" />
              )}
              {/* Phones: a round icon button; the words stay for screen readers. */}
              <span className="max-sm:sr-only">{empty ? "Add" : "Edit"}</span>
              <span className="sr-only"> visitors for {label}</span>
            </button>
          )}
        </div>
      }
    >
      <div id="day" className="scroll-mt-6">
        <p className="text-h2 mb-4 lining-nums tabular-nums">
          {number.format(total)}
          <span className="text-small text-muted ml-2 font-normal">visitors</span>
        </p>

        {editing ? (
          <ShowroomDayEditor date={date} entries={entries} onDone={() => setEditing(false)} />
        ) : empty ? (
          <p className="text-muted">Nothing recorded for this day.</p>
        ) : (
          <ol className="flex flex-col gap-3" aria-label={`Salesmen on ${label}`}>
            {entries.map((e, i) => {
              const share = total > 0 ? Math.round((e.visitors / total) * 100) : 0;
              return (
                <li
                  key={e.salesman}
                  className="grid grid-cols-[1.5rem_1fr_auto] items-center gap-3"
                >
                  <span className="text-small text-muted tabular-nums">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="text-ink truncate font-medium">{e.salesman}</p>
                    <div className="bg-line mt-1.5 h-1.5 overflow-hidden rounded-full" aria-hidden>
                      <div
                        className="bg-gold h-full rounded-full"
                        style={{ width: `${top > 0 ? (e.visitors / top) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                  <p className="text-right tabular-nums">
                    <span className="text-ink font-semibold">{number.format(e.visitors)}</span>
                    <span className="text-small text-muted ml-1.5">{share}%</span>
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </AdminPanel>
  );
}
