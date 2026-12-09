"use client";
// Delivery challan maker (07 §3.8, ADR-046). Everything lives in this component's memory: nothing
// is sent to the server, saved, or kept in browser storage. Print shows only the A4 sheet (a copy
// portalled under <body>, see globals.css), and the form stays filled after printing
// until "Clear" (ADR-073).
import { Plus, Printer, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import {
  CHALLAN_KINDS,
  MAX_CHALLAN_ITEMS,
  challanDateInput,
  challanFieldErrors,
  itemField,
  commonUnit,
  filledItems,
  totalQuantity,
  type ChallanBusiness,
  type ChallanDraft,
  type ChallanItem,
} from "@/lib/challan";
import { INVOICE_UNITS } from "@/lib/invoice";
import type { ChallanProductOption } from "@/server/services/challan.service";
import { PRINT_NOT_READY, PrintPortal, printRootReady } from "../print/PrintPortal";
import { SegmentedSwitch } from "../SegmentedSwitch";
import { CHALLAN_PREVIEW_ID, ChallanSheet, sheetOverflows } from "./ChallanSheet";

export const CHALLAN_PRINT_ROOT_ID = "challan-print-root";

let nextKey = 1;
const emptyItem = (): ChallanItem => ({
  key: nextKey++,
  description: "",
  note: "",
  quantity: "1",
  // The invoice's unit list, "pcs" by default (ADR-098).
  unit: "pcs",
});

function newDraft(at: Date): ChallanDraft {
  return {
    kind: "challan",
    date: challanDateInput(at),
    customerName: "",
    customerPhone: "",
    customerAddress: "",
    salesmanName: "",
    items: [emptyItem()],
    driverEnabled: false,
    driverName: "",
    driverPhone: "",
    vehicleNumber: "",
  };
}

export function ChallanMaker({
  business,
  products,
  issuedAt,
}: {
  business: ChallanBusiness;
  products: ChallanProductOption[];
  issuedAt: string;
}) {
  const listId = useId();
  // Same starting date on the server and in the browser (from the request time).
  const [draft, setDraft] = useState<ChallanDraft>(() => newDraft(new Date(issuedAt)));
  // Errors show under the fields after the first Print press, then update as you type (ADR-128).
  const [showProblems, setShowProblems] = useState(false);
  const [printFailed, setPrintFailed] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  // The challan is exactly one A4 page: the preview is measured to make sure everything fits.
  const [overflows, setOverflows] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);

  // Printing keeps the form (ADR-073): reprint or adjust freely; "Clear" starts a new challan.

  useEffect(() => {
    const container = previewRef.current;
    if (!container) return;
    const measure = () => setOverflows(sheetOverflows(document.getElementById(CHALLAN_PREVIEW_ID)));
    const observer = new MutationObserver(measure);
    observer.observe(container, { childList: true, subtree: true, characterData: true });
    const frame = requestAnimationFrame(measure);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  const fieldErrors = challanFieldErrors(draft);
  const errors = showProblems ? fieldErrors : {};
  const errorCount = Object.keys(fieldErrors).length;
  const problems = [
    // "items" has no field to sit under (no item rows at all).
    ...(fieldErrors.items ? [fieldErrors.items] : []),
    ...(errorCount > 0
      ? [
          errorCount === 1
            ? "Fix the field marked in red."
            : `Fix the ${errorCount} fields marked in red.`,
        ]
      : []),
    ...(overflows
      ? [
          "Too much for one A4 page: remove an item, shorten the address or item notes, or turn off driver details.",
        ]
      : []),
    ...(printFailed ? [PRINT_NOT_READY] : []),
  ];
  const set = <K extends keyof ChallanDraft>(key: K, value: ChallanDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const setItem = (key: number, patch: Partial<ChallanItem>) =>
    setDraft((d) => ({
      ...d,
      items: d.items.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    }));

  const items = filledItems(draft.items);
  const unit = commonUnit(draft.items);
  const printLabel = draft.kind === "gatepass" ? "Print gate pass" : "Print challan";

  function print() {
    if (errorCount > 0 || overflows) {
      setShowProblems(true);
      // Take the admin to the first field to fix (Field marks it aria-invalid).
      requestAnimationFrame(() => {
        const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        first?.focus();
        first?.scrollIntoView({ block: "center" });
      });
      return;
    }
    // Never send a blank page (ADR-128): the print copy must be in the page, alone, with a sheet.
    if (!printRootReady(CHALLAN_PRINT_ROOT_ID)) {
      setPrintFailed(true);
      return;
    }
    setPrintFailed(false);
    window.print();
  }

  return (
    <div className="grid items-start gap-8 xl:grid-cols-[minmax(22rem,26rem)_1fr]">
      <form
        ref={formRef}
        noValidate
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          print();
        }}
      >
        {/* Challan or gate pass (ADR-098): only the printed title changes. */}
        <SegmentedSwitch
          label="Document type"
          options={CHALLAN_KINDS}
          value={draft.kind}
          onChange={(kind) => set("kind", kind)}
        />

        <section className="admin-card flex flex-col gap-5 p-5">
          <h2 className="text-h3">Customer</h2>
          <Field label="Name" error={errors.customerName}>
            <Input
              value={draft.customerName}
              onChange={(e) => set("customerName", e.target.value)}
              maxLength={80}
              autoComplete="off"
            />
          </Field>
          <Field label="Phone" error={errors.customerPhone}>
            <Input
              type="tel"
              inputMode="tel"
              value={draft.customerPhone}
              onChange={(e) => set("customerPhone", e.target.value)}
              maxLength={30}
              autoComplete="off"
            />
          </Field>
          <Field label="Delivery address" error={errors.customerAddress}>
            <Textarea
              value={draft.customerAddress}
              onChange={(e) => set("customerAddress", e.target.value)}
              rows={2}
              maxLength={240}
            />
          </Field>
        </section>

        <section className="admin-card flex flex-col gap-4 p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-h3">Items</h2>
            <p className="text-small text-muted tabular-nums">
              {items.length === 1 ? "1 item" : `${items.length} items`}
              {unit && ` · ${totalQuantity(draft.items)} ${unit}`}
            </p>
          </div>
          <p className="text-small text-muted -mt-2">
            Start typing to pick a product, or type any item.
          </p>
          <datalist id={listId}>
            {products.map((product) => (
              <option key={product.id} value={product.label} />
            ))}
          </datalist>
          <ol className="flex flex-col gap-4">
            {draft.items.map((item, index) => (
              <li key={item.key} className="border-line flex flex-col gap-3 border-b pb-4">
                <Field
                  label={`Item ${index + 1}`}
                  error={errors[itemField(item.key, "description")]}
                >
                  <Input
                    list={listId}
                    value={item.description}
                    onChange={(e) => setItem(item.key, { description: e.target.value })}
                    maxLength={120}
                    autoComplete="off"
                  />
                </Field>
                {/* Quantity (up to two decimals) and unit, like the invoice (ADR-098). */}
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Qty" error={errors[itemField(item.key, "quantity")]}>
                    <Input
                      inputMode="decimal"
                      value={item.quantity}
                      onChange={(e) =>
                        setItem(item.key, { quantity: e.target.value.replace(/[^\d.]/g, "") })
                      }
                      maxLength={6}
                    />
                  </Field>
                  <Field label="Unit">
                    <Select
                      value={item.unit}
                      onChange={(e) => setItem(item.key, { unit: e.target.value })}
                    >
                      {INVOICE_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <Field label="Note (optional)">
                      <Input
                        value={item.note}
                        onChange={(e) => setItem(item.key, { note: e.target.value })}
                        maxLength={120}
                        placeholder="Size or finish"
                        autoComplete="off"
                      />
                    </Field>
                  </div>
                  <button
                    type="button"
                    disabled={draft.items.length === 1}
                    onClick={() =>
                      setDraft((d) => ({ ...d, items: d.items.filter((i) => i.key !== item.key) }))
                    }
                    className="text-ink-soft hover:text-danger inline-flex size-11 shrink-0 items-center justify-center disabled:opacity-30"
                  >
                    <Trash2 aria-hidden strokeWidth={1.5} className="size-5" />
                    <span className="sr-only">Remove item {index + 1}</span>
                  </button>
                </div>
              </li>
            ))}
          </ol>
          <Button
            type="button"
            variant="secondary"
            disabled={draft.items.length >= MAX_CHALLAN_ITEMS}
            onClick={() => setDraft((d) => ({ ...d, items: [...d.items, emptyItem()] }))}
          >
            <Plus aria-hidden strokeWidth={1.5} className="size-4" />
            Add item
          </Button>
          <p className="text-small text-muted">Up to {MAX_CHALLAN_ITEMS} items.</p>
        </section>

        <section className="admin-card flex flex-col gap-5 p-5">
          <h2 className="text-h3">Details</h2>
          <Field label="Date" error={errors.date}>
            <Input type="date" value={draft.date} onChange={(e) => set("date", e.target.value)} />
          </Field>
          <Field
            label="Salesman"
            hint="Printed beside the title and under the salesman's signature."
          >
            <Input
              value={draft.salesmanName}
              onChange={(e) => set("salesmanName", e.target.value)}
              maxLength={60}
              autoComplete="off"
            />
          </Field>
        </section>

        <section className="admin-card flex flex-col gap-4 p-5">
          <h2 className="text-h3">Driver</h2>
          <label className="text-small flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={draft.driverEnabled}
              onChange={(e) => set("driverEnabled", e.target.checked)}
              className="accent-ink size-4"
            />
            Print driver details under the items
          </label>
          {draft.driverEnabled && (
            <>
              <p className="text-small text-muted -mt-2">
                All optional: empty lines print blank, to fill in by hand.
              </p>
              <Field label="Driver name">
                <Input
                  value={draft.driverName}
                  onChange={(e) => set("driverName", e.target.value)}
                  maxLength={60}
                  autoComplete="off"
                />
              </Field>
              <Field label="Driver phone">
                <Input
                  type="tel"
                  inputMode="tel"
                  value={draft.driverPhone}
                  onChange={(e) => set("driverPhone", e.target.value)}
                  maxLength={30}
                  autoComplete="off"
                />
              </Field>
              <Field label="Vehicle number">
                <Input
                  value={draft.vehicleNumber}
                  onChange={(e) => set("vehicleNumber", e.target.value)}
                  maxLength={40}
                  placeholder="Dhaka Metro-Ta 11-2233"
                  autoComplete="off"
                />
              </Field>
            </>
          )}
        </section>

        {(showProblems || overflows || printFailed) && problems.length > 0 && (
          <ul
            role="alert"
            className="border-danger/40 bg-danger/5 text-small text-danger flex flex-col gap-1 rounded-md border px-4 py-3"
          >
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap gap-3">
          <Button type="submit">
            <Printer aria-hidden strokeWidth={1.5} className="size-4" />
            {printLabel}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              // A new one keeps the Challan / Gate Pass choice (ADR-098).
              setDraft((d) => ({ ...newDraft(new Date()), kind: d.kind }));
              setShowProblems(false);
              setPrintFailed(false);
            }}
          >
            <RotateCcw aria-hidden strokeWidth={1.5} className="size-4" />
            Clear
          </Button>
        </div>
      </form>

      <section aria-label="Preview" className="xl:sticky xl:top-6">
        <p className="text-small text-muted mb-2">Preview: exactly one A4 page (210 × 297 mm)</p>
        <div ref={previewRef} className="border-line bg-sand overflow-auto rounded-md border p-4">
          <ChallanSheet
            id={CHALLAN_PREVIEW_ID}
            draft={draft}
            business={business}
            className="mx-auto xl:[zoom:0.72] 2xl:[zoom:0.9]"
          />
        </div>
      </section>

      {/* The print copy: the only thing shown when printing (ADR-128, print-sheets.md). */}
      <PrintPortal id={CHALLAN_PRINT_ROOT_ID}>
        <ChallanSheet draft={draft} business={business} />
      </PrintPortal>
    </div>
  );
}
