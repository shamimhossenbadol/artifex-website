"use client";
// Explorer controls (ADR-107, ADR-109): every change applies at once and loads in place (no Apply
// button, no page reload). Choosing a date switches the period to "Custom dates". Each view still
// has its own URL, so it can be bookmarked. Without JavaScript it is a normal GET form.
import { useRef } from "react";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import {
  SHOWROOM_GROUPS,
  SHOWROOM_PRESETS,
  type ShowroomGroup,
  type ShowroomPreset,
} from "@/lib/showroom-explore";
import { SoftGetForm } from "../SoftNav";

const LABEL = "text-small text-muted mb-1.5 block";

/** Leave out what the server would ignore or use by default, so links stay short. */
function tidy(p: URLSearchParams) {
  if (p.get("range") !== "custom") {
    p.delete("from");
    p.delete("to");
  }
  if (p.get("range") === "this-month") p.delete("range");
}

export function ShowroomExploreForm({
  range,
  from,
  to,
  today,
  group,
  salesman,
  salesmanOptions,
  compare,
  day,
}: {
  range: ShowroomPreset;
  from: string;
  to: string;
  today: string;
  /** The grouping the admin picked; undefined means automatic. */
  group: ShowroomGroup | undefined;
  salesman: string | null;
  salesmanOptions: string[];
  compare: boolean;
  day: string | undefined;
}) {
  const preset = useRef<HTMLSelectElement>(null);

  return (
    <SoftGetForm
      action="/admin/showroom"
      autoSubmit
      clean={tidy}
      className="flex flex-col gap-4"
      onChange={(event) => {
        const t = event.target;
        if (t instanceof HTMLInputElement && t.type === "date" && preset.current) {
          preset.current.value = "custom";
        }
      }}
    >
      {day && <input type="hidden" name="day" value={day} />}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <label className="col-span-2 md:col-span-1">
          <span className={LABEL}>Period</span>
          <Select ref={preset} name="range" defaultValue={range}>
            {SHOWROOM_PRESETS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>
        </label>
        <label>
          <span className={LABEL}>From</span>
          <Input
            key={`from-${from}`}
            type="date"
            name="from"
            defaultValue={from}
            max={today}
            className="tabular-nums max-sm:px-3"
          />
        </label>
        <label>
          <span className={LABEL}>To</span>
          <Input
            key={`to-${to}`}
            type="date"
            name="to"
            defaultValue={to}
            max={today}
            className="tabular-nums max-sm:px-3"
          />
        </label>
        <label>
          <span className={LABEL}>Group</span>
          <Select name="group" defaultValue={group ?? ""}>
            <option value="">Automatic</option>
            {SHOWROOM_GROUPS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </Select>
        </label>
        <label>
          <span className={LABEL}>Salesman</span>
          <Select name="salesman" defaultValue={salesman ?? ""}>
            <option value="">All salesmen</option>
            {salesmanOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
        </label>
      </div>
      {/* A switch: the real checkbox stays in the form (and keyboard reachable) under the track. */}
      <label className="text-small text-ink-soft inline-flex min-h-11 w-fit cursor-pointer items-center gap-3">
        <span className="relative inline-flex">
          <input
            type="checkbox"
            name="compare"
            value="1"
            defaultChecked={compare}
            className="peer absolute inset-0 cursor-pointer opacity-0"
          />
          <span
            aria-hidden
            className="bg-line peer-checked:bg-ink peer-focus-visible:focus-ring h-6 w-10 rounded-full transition-colors duration-200"
          />
          <span
            aria-hidden
            className="bg-surface shadow-card pointer-events-none absolute top-0.5 left-0.5 size-5 rounded-full transition-transform duration-200 peer-checked:translate-x-4"
          />
        </span>
        Compare with the previous period of the same length
      </label>
    </SoftGetForm>
  );
}
