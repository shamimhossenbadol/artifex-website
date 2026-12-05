"use client";
// Long admin lists show their first rows and a "Show all" toggle instead of an inner scroll area
// (ADR-117): no second scrollbar inside a card, and the page keeps one scroll.
import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function ShowMoreButton({
  open,
  total,
  noun,
  onToggle,
}: {
  open: boolean;
  total: number;
  /** Plural, e.g. "days". */
  noun: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="text-ink-soft hover:text-ink focus-visible:focus-ring hover:bg-bg mx-auto mt-2 flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors duration-200"
    >
      {open ? "Show fewer" : `Show all ${total} ${noun}`}
      <ChevronDown
        aria-hidden
        strokeWidth={1.75}
        className={cn("size-4 transition-transform duration-200", open && "rotate-180")}
      />
    </button>
  );
}

/** A table body showing the first `limit` rows, with a toggle row for the rest. */
export function ShowMoreRows({
  rows,
  limit,
  colSpan,
  noun,
}: {
  rows: ReactNode[];
  limit: number;
  colSpan: number;
  noun: string;
}) {
  const [open, setOpen] = useState(false);
  const more = rows.length > limit;
  return (
    <tbody>
      {open || !more ? rows : rows.slice(0, limit)}
      {more && (
        <tr>
          <td colSpan={colSpan} className="pt-1">
            <ShowMoreButton
              open={open}
              total={rows.length}
              noun={noun}
              onToggle={() => setOpen((v) => !v)}
            />
          </td>
        </tr>
      )}
    </tbody>
  );
}
