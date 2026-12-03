"use client";
// One day's walk-ins (ADR-105): salesmen built from that day's data, best first, each with a
// share-of-day bar; "Edit day" swaps in the editor.
import { Pencil } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ShowroomDayEditor } from "./ShowroomDayEditor";

const number = new Intl.NumberFormat("en-US");

export function ShowroomDayPanel({
  date,
  label,
  total,
  entries,
}: {
  date: string;
  label: string;
  total: number;
  entries: { salesman: string; visitors: number }[];
}) {
  const [editing, setEditing] = useState(false);
  const top = entries[0]?.visitors ?? 0;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-small text-muted">{label}</p>
          <p className="text-h2 lining-nums tabular-nums">
            {number.format(total)}
            <span className="text-small text-muted ml-2 font-normal">visitors</span>
          </p>
        </div>
        {!editing && (
          <Button type="button" variant="secondary" onClick={() => setEditing(true)}>
            <Pencil aria-hidden strokeWidth={1.5} className="size-4" />
            Edit day
          </Button>
        )}
      </div>

      {editing ? (
        <ShowroomDayEditor date={date} entries={entries} onDone={() => setEditing(false)} />
      ) : entries.length === 0 ? (
        <p className="text-muted">Nothing recorded for this day.</p>
      ) : (
        <ol className="flex flex-col gap-3" aria-label={`Salesmen on ${label}`}>
          {entries.map((e, i) => {
            const share = total > 0 ? Math.round((e.visitors / total) * 100) : 0;
            return (
              <li key={e.salesman} className="grid grid-cols-[1.5rem_1fr_auto] items-center gap-3">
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
  );
}
