"use client";
// A two-or-more option segmented control (ADR-092, ADR-098): toggle buttons in a bordered track;
// the pressed one is filled with ink, like the catalogue's sort chips. Used by the invoice maker
// (Invoice | Quotation) and the challan maker (Challan | Gate Pass).
import { cn } from "@/lib/utils";

export function SegmentedSwitch<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  /** Names the group for assistive tech, e.g. "Document type". */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="border-line bg-surface grid auto-cols-fr grid-flow-col gap-1 rounded-md border p-1"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "text-small focus-visible:focus-ring min-h-11 rounded-sm px-4 font-medium transition-colors duration-200 ease-out",
              active ? "bg-ink text-bg" : "text-ink-soft hover:text-ink",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
