"use client";
// Price options editor (ADR-103): name · price · sale price rows, reorderable, 2–12 per product.
// Sent as JSON in the hidden "priceOptions" input; the server validates every row.
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import type { ActionResult } from "@/lib/action-result";
import { MAX_PRICE_OPTIONS } from "@/lib/validation/product";
import { useAdminFormState } from "../AdminForm";
import { fieldError } from "../FormMessage";

export type OptionRow = { key: number; label: string; price: string; discountPrice: string };

/** Common sofa set names, offered as suggestions in the name field. */
const SOFA_SETS = ["3+2+1", "3+2+2", "3+3", "2+2+1", "3+1+1", "2+1+1", "3+2", "L-shape"];

const ICON_BUTTON =
  "text-ink-soft hover:text-ink inline-flex size-11 shrink-0 items-center justify-center disabled:opacity-30";

let nextKey = 1;
export const toOptionRows = (
  options: { label: string; price: number; discountPrice: number | null }[],
): OptionRow[] =>
  options.map((o) => ({
    key: nextKey++,
    label: o.label,
    price: String(o.price),
    discountPrice: o.discountPrice === null ? "" : String(o.discountPrice),
  }));
export const blankOptionRow = (label = ""): OptionRow => ({
  key: nextKey++,
  label,
  price: "",
  discountPrice: "",
});

function RowError({ index }: { index: number }) {
  const { state } = useAdminFormState();
  const s = state as ActionResult | null;
  const messages = ["label", "price", "discountPrice"]
    .map((f) => fieldError(s, `priceOptions.${index}.${f}`))
    .filter(Boolean);
  return messages.length > 0 ? (
    <p className="text-small text-danger" aria-live="polite">
      {messages.join(" · ")}
    </p>
  ) : null;
}

export function PriceOptionsEditor({
  rows,
  onChange,
  suggestSofaSets,
}: {
  rows: OptionRow[];
  onChange: (rows: OptionRow[]) => void;
  suggestSofaSets: boolean;
}) {
  const { state, markDirty } = useAdminFormState();
  const [listId] = useState(() => `price-option-names-${nextKey++}`);
  const listError = fieldError(state as ActionResult | null, "priceOptions");
  const update = (next: OptionRow[]) => {
    onChange(next);
    markDirty();
  };
  const patch = (key: number, p: Partial<OptionRow>) =>
    update(rows.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const move = (index: number, delta: -1 | 1) => {
    const next = [...rows];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target]!, next[index]!];
    update(next);
  };

  const value = JSON.stringify(
    rows.map(({ label, price, discountPrice }) => ({ label, price, discountPrice })),
  );

  return (
    <div className="flex flex-col gap-3">
      <input type="hidden" name="priceOptions" value={value} />
      {suggestSofaSets && (
        <datalist id={listId}>
          {SOFA_SETS.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
      <ol className="flex flex-col gap-3">
        {rows.map((row, index) => {
          const name = row.label ? `“${row.label}”` : `option ${index + 1}`;
          return (
            <li key={row.key} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={row.label}
                  onChange={(e) => patch(row.key, { label: e.target.value })}
                  aria-label={`Name of option ${index + 1}`}
                  placeholder={suggestSofaSets ? "3+2+1" : "Option name"}
                  list={suggestSofaSets ? listId : undefined}
                  maxLength={40}
                  className="min-w-32 flex-[2]"
                />
                <Input
                  value={row.price}
                  onChange={(e) => patch(row.key, { price: e.target.value })}
                  aria-label={`Price of ${name} (৳)`}
                  placeholder="Price ৳"
                  inputMode="numeric"
                  maxLength={14}
                  className="min-w-28 flex-1"
                />
                <Input
                  value={row.discountPrice}
                  onChange={(e) => patch(row.key, { discountPrice: e.target.value })}
                  aria-label={`Sale price of ${name} (৳, optional)`}
                  placeholder="Sale ৳ (optional)"
                  inputMode="numeric"
                  maxLength={14}
                  className="min-w-28 flex-1"
                />
                <div className="flex items-center">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    className={ICON_BUTTON}
                  >
                    <ArrowUp aria-hidden strokeWidth={1.5} className="size-4" />
                    <span className="sr-only">Move {name} up</span>
                  </button>
                  <button
                    type="button"
                    disabled={index === rows.length - 1}
                    onClick={() => move(index, 1)}
                    className={ICON_BUTTON}
                  >
                    <ArrowDown aria-hidden strokeWidth={1.5} className="size-4" />
                    <span className="sr-only">Move {name} down</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => update(rows.filter((r) => r.key !== row.key))}
                    className={ICON_BUTTON}
                  >
                    <X aria-hidden strokeWidth={1.5} className="size-4" />
                    <span className="sr-only">Remove {name}</span>
                  </button>
                </div>
              </div>
              <RowError index={index} />
            </li>
          );
        })}
      </ol>
      {listError && (
        <p className="text-small text-danger" aria-live="polite">
          {listError}
        </p>
      )}
      <div>
        <Button
          type="button"
          variant="secondary"
          disabled={rows.length >= MAX_PRICE_OPTIONS}
          onClick={() => update([...rows, blankOptionRow()])}
        >
          <Plus aria-hidden strokeWidth={1.5} className="size-4" />
          Add option
        </Button>
      </div>
    </div>
  );
}
