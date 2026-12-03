"use client";
// Explorer controls (ADR-107): a plain GET form, so every view has its own shareable URL. Dropdowns
// and the compare switch apply at once; editing a date switches the period to "Custom dates" and
// waits for Apply. Without JavaScript it is still a normal form.
import { useRef } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import {
  SHOWROOM_GROUPS,
  SHOWROOM_PRESETS,
  type ShowroomGroup,
  type ShowroomPreset,
} from "@/lib/showroom-explore";

const LABEL = "text-small text-muted mb-1 block";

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
    <form
      method="get"
      action="/admin/showroom"
      className="grid grid-cols-2 items-end gap-3 md:grid-cols-4 xl:grid-cols-[1.2fr_1fr_1fr_auto_1fr_1.2fr]"
      onChange={(event) => {
        const t = event.target;
        if (t instanceof HTMLInputElement && t.type === "date") {
          if (preset.current) preset.current.value = "custom";
          return;
        }
        if (
          t instanceof HTMLSelectElement ||
          (t instanceof HTMLInputElement && t.type === "checkbox")
        ) {
          event.currentTarget.requestSubmit();
        }
      }}
    >
      {day && <input type="hidden" name="day" value={day} />}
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
        <Input type="date" name="from" defaultValue={from} max={today} />
      </label>
      <label>
        <span className={LABEL}>To</span>
        <Input type="date" name="to" defaultValue={to} max={today} />
      </label>
      <Button type="submit" variant="secondary" className="max-md:col-span-2">
        Apply
      </Button>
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
      <label className="text-small text-ink col-span-2 flex min-h-11 items-center gap-2 md:col-span-4 xl:col-span-6">
        <input
          type="checkbox"
          name="compare"
          value="1"
          defaultChecked={compare}
          className="accent-ink size-4"
        />
        Compare with the previous period of the same length
      </label>
    </form>
  );
}
