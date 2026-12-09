"use client";
// Invoice maker (07 §3.9, ADR-067), built like the delivery challan: everything lives in this
// component's memory. Nothing is sent to the server, saved, or kept in browser storage. Print
// shows only the A4 sheet (a copy portalled under <body>, see globals.css), and the form stays
// filled after printing until "Clear" (ADR-073).
import { ChevronDown, ChevronUp, Plus, Printer, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import {
  ADVANCE_METHODS,
  DOCUMENT_KINDS,
  INVOICE_TERMS,
  INVOICE_UNITS,
  advanceMethodLabel,
  documentKindLabel,
  SIGNATURE_LIFT_MAX_MM,
  SIGNATURE_LIFT_STEP_MM,
  TERMS_GAP_MAX_MM,
  formatInvoiceNumber,
  invoiceNumberInput,
  filledInvoiceItems,
  formatAmount,
  invoiceDateInput,
  INVOICE_OVERFLOW_PROBLEM,
  invoiceFieldErrors,
  itemField,
  reAdvanceField,
  invoiceTotals,
  lineTotal,
  nextSignaturePlacement,
  signatureLayout,
  type AdvanceMethod,
  type InvoiceDraft,
  type InvoiceItem,
  type InvoiceReAdvance,
  type SignaturePlacement,
  type SignaturePosition,
  type SignatureSide,
} from "@/lib/invoice";
import { saveInvoiceAction } from "@/server/actions/invoice.actions";
import type { ChallanProductOption } from "@/server/services/challan.service";
import type { InvoiceStats } from "@/server/services/invoice.service";
import { sheetOverflows, type LetterheadBusiness } from "../print/Letterhead";
import { PRINT_NOT_READY, PrintPortal, printRootReady } from "../print/PrintPortal";
import { SegmentedSwitch } from "../SegmentedSwitch";
import { useToast } from "../Toaster";
import { INVOICE_PREVIEW_ID, InvoiceSheet } from "./InvoiceSheet";
import { SavedInvoices } from "./SavedInvoices";

export const INVOICE_PRINT_ROOT_ID = "invoice-print-root";

/** Amount fields: digits, one dot and commas only. */
const amountOnly = (value: string) => value.replace(/[^\d.,]/g, "");

let nextKey = 1;
const emptyItem = (): InvoiceItem => ({
  key: nextKey++,
  description: "",
  quantity: "1",
  unit: "pcs",
  unitPrice: "",
});

let nextReAdvanceKey = 1;
/** A new re-advance row, dated today (Dhaka) by default (ADR-086). */
const emptyReAdvance = (date: string): InvoiceReAdvance => ({
  key: nextReAdvanceKey++,
  amount: "",
  date,
  method: "",
});

/** A reopened invoice gets fresh row keys, so rows added later never clash with saved ones. */
function rekey(draft: InvoiceDraft): InvoiceDraft {
  return {
    ...draft,
    items: draft.items.map((item) => ({ ...item, key: nextKey++ })),
    reAdvances: draft.reAdvances.map((row) => ({ ...row, key: nextReAdvanceKey++ })),
  };
}

/**
 * Invoices made this month and last month (ADR-095), as one compact pill at the end of the
 * header. Quotations aren't counted.
 */
function InvoiceCounts({ stats }: { stats: InvoiceStats }) {
  const cells = [
    { label: "This month", value: stats.thisMonth },
    { label: "Last month", value: stats.lastMonth },
  ];
  return (
    <dl
      aria-label="Invoices"
      className="admin-card inline-flex h-10 items-center gap-3 rounded-full pr-4 pl-3 text-[13px] whitespace-nowrap"
    >
      <span aria-hidden className="bg-gold size-1.5 shrink-0 rounded-full" />
      {cells.map((cell, index) => (
        <div key={cell.label} className="flex items-center gap-3">
          {index > 0 && <span aria-hidden className="bg-line h-4 w-px" />}
          <div className="flex items-baseline gap-1.5">
            <dt className="text-muted">{cell.label}</dt>
            <dd className="text-ink font-semibold tabular-nums">{cell.value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

function newDraft(at: Date): InvoiceDraft {
  return {
    kind: "invoice",
    date: invoiceDateInput(at),
    invoiceNumber: "",
    customerName: "",
    customerPhone: "",
    customerAddress: "",
    items: [emptyItem()],
    discount: "",
    advance: "",
    advanceMethod: "",
    reAdvances: [],
    // Right by default (ADR-087).
    signatureSide: "right",
    signaturePosition: "auto",
    signatureLift: 0,
    termsGap: 0,
    salesman: "",
    terms: [],
  };
}

/** Space the bottom signature needs besides its own block: 40 px to sign above the line, 12 px
 * above the red band (InvoiceSheet). */
const BOTTOM_SIGNATURE_EXTRA = 52;
/** CSS px per mm (96 dpi). */
const PX_PER_MM = 96 / 25.4;

/**
 * Measures the on-screen preview (in sheet px, whatever the preview zoom): whether it runs past
 * one A4 page, the free space between the content after the items (totals, terms) and the red
 * band, the room the signature needs at the bottom of the page (with its chosen lift, ADR-082),
 * and the empty space above the bottom signature, which limits how far it can move up
 * (ADR-077, ADR-080).
 */
/**
 * Resolves once the print dialog has closed: at once where window.print() blocks (desktop), on
 * afterprint where it returns straight away, and after a minute at the latest, so a browser that
 * never sends afterprint still saves (ADR-115).
 */
function printDialogClosed(printing: { current: boolean }): Promise<void> {
  if (!printing.current) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", done);
      resolve();
    };
    const timer = window.setTimeout(done, 60_000);
    window.addEventListener("afterprint", done);
  });
}

function measurePreview(liftMm: number) {
  const sheet = document.getElementById(INVOICE_PREVIEW_ID);
  if (!sheet) return null;
  const scale =
    sheet.offsetHeight > 0 ? sheet.getBoundingClientRect().height / sheet.offsetHeight : 1;
  const totals = sheet.querySelector("[data-invoice-totals]");
  const flowEnd = sheet.querySelector("[data-invoice-flow-end]");
  const footer = sheet.querySelector("footer");
  const signature = sheet.querySelector("[data-invoice-signature]");
  const freeSpace =
    totals && flowEnd && footer
      ? (footer.getBoundingClientRect().top - flowEnd.getBoundingClientRect().bottom) / scale
      : Number.POSITIVE_INFINITY;
  const signatureHeight = signature ? signature.getBoundingClientRect().height / scale : 0;
  // The page's empty space: above the bottom signature, or above the red band when the signature
  // sits after the totals. Moving the signature up or the terms down uses it up (ADR-082/083).
  const slot = sheet.querySelector("[data-invoice-signature-slot]");
  const below = slot ?? footer;
  const emptySpace =
    below && flowEnd
      ? (below.getBoundingClientRect().top - flowEnd.getBoundingClientRect().bottom) / scale
      : 0;
  return {
    overflows: sheetOverflows(sheet),
    freeSpace,
    bottomRoom: BOTTOM_SIGNATURE_EXTRA + signatureHeight + liftMm * PX_PER_MM,
    emptySpace,
  };
}

/**
 * "Move down · value · Move up" for nudging the signature or the terms (ADR-082, ADR-083). A
 * labelled group, so each pair of buttons is named by its label for assistive tech and tests.
 */
function MoveButtons({
  label,
  value,
  upDisabled,
  downDisabled,
  onUp,
  onDown,
}: {
  label: string;
  value: string;
  upDisabled: boolean;
  downDisabled: boolean;
  onUp: () => void;
  onDown: () => void;
}) {
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2">
      <p id={labelId} className="text-small text-ink font-medium">
        {label}
      </p>
      <div className="flex items-center gap-2">
        <Button type="button" variant="secondary" disabled={downDisabled} onClick={onDown}>
          <ChevronDown aria-hidden strokeWidth={1.5} className="size-4" />
          Move down
        </Button>
        <output
          aria-live="polite"
          className="text-small text-ink min-w-20 text-center tabular-nums"
        >
          {value}
        </output>
        <Button type="button" variant="secondary" disabled={upDisabled} onClick={onUp}>
          <ChevronUp aria-hidden strokeWidth={1.5} className="size-4" />
          Move up
        </Button>
      </div>
    </div>
  );
}

export function InvoiceMaker({
  business,
  products,
  issuedAt,
  stats,
}: {
  business: LetterheadBusiness;
  products: ChallanProductOption[];
  issuedAt: string;
  stats: InvoiceStats;
}) {
  const toast = useToast();
  // The saved record this form updates when printed (ADR-094): set by the first print or by
  // reopening a saved invoice; "Clear" starts a new one.
  const [savedId, setSavedId] = useState<number | null>(null);
  const [reopened, setReopened] = useState(false);
  const [saving, setSaving] = useState(false);
  /** True from beforeprint to afterprint: nothing may re-render the sheet meanwhile (ADR-115). */
  const printingRef = useRef(false);
  // Bumped by Clear and by reopening: a save that finishes after either belongs to the previous
  // invoice, so it must not attach its id to the form now showing (ADR-111: saving after print).
  const formGeneration = useRef(0);
  const productListId = useId();
  // Same starting date on the server and in the browser (from the request time).
  const [draft, setDraft] = useState<InvoiceDraft>(() => newDraft(new Date(issuedAt)));
  // Errors show under the fields after the first Print press, then update as you type (ADR-128).
  const [showProblems, setShowProblems] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  // The invoice is exactly one A4 page: the preview is measured to make sure everything fits.
  const [overflows, setOverflows] = useState(false);
  // "Auto" placement from the measurements: the signature sits at the bottom of the page, or
  // beside the totals when the items fill the page (ADR-080). The ref is the value the
  // measurements compare against. The admin can also fix the side and position (ADR-081).
  const [signature, setSignature] = useState<SignaturePlacement>("bottom");
  const signatureRef = useRef<SignaturePlacement>("bottom");
  const autoRef = useRef(true);
  const autoSignature = draft.signaturePosition === "auto" && draft.signatureSide === "left";
  // The bottom signature's lift (ADR-082), for the measurements; "Move up" is offered while there
  // is empty space above the signature.
  const liftRef = useRef(0);
  const [hasRoom, setHasRoom] = useState(true);
  useEffect(() => {
    autoRef.current = autoSignature;
    liftRef.current = draft.signatureLift;
  }, [autoSignature, draft.signatureLift]);
  const layout = signatureLayout(draft.signaturePosition, draft.signatureSide, signature);
  const previewRef = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLUListElement>(null);

  // Printing keeps the form (ADR-073): reprint or adjust freely; "Clear" starts a new invoice.

  useEffect(() => {
    const container = previewRef.current;
    if (!container) return;
    const measure = () => {
      // Never while printing (ADR-115): the preview is hidden then, so it measures as zero, and the
      // state change would re-render the invoice while the browser builds the print preview,
      // which then came out blank.
      if (printingRef.current || window.matchMedia("print").matches) return;
      const m = measurePreview(liftRef.current);
      if (!m) return;
      setHasRoom(m.emptySpace >= SIGNATURE_LIFT_STEP_MM * PX_PER_MM);
      // A fixed side/position (ADR-081) only needs the overflow check.
      const next = autoRef.current
        ? nextSignaturePlacement(signatureRef.current, m)
        : signatureRef.current;
      if (next !== signatureRef.current) {
        // The re-render changes the preview, so the observer measures again with the new layout.
        signatureRef.current = next;
        setSignature(next);
        return;
      }
      setOverflows(m.overflows);
    };
    // Text edits re-measure; so do the web fonts arriving and window resizes, which change the
    // layout without touching the DOM (ADR-077).
    const observer = new MutationObserver(measure);
    observer.observe(container, {
      childList: true,
      subtree: true,
      characterData: true,
      // The signature lift is an inline style (ADR-082).
      attributes: true,
      attributeFilter: ["style", "class"],
    });
    const frame = requestAnimationFrame(measure);
    let active = true;
    void document.fonts.ready.then(() => {
      if (active) measure();
    });
    window.addEventListener("resize", measure);
    const beforePrint = () => {
      printingRef.current = true;
    };
    const afterPrint = () => {
      printingRef.current = false;
    };
    window.addEventListener("beforeprint", beforePrint);
    window.addEventListener("afterprint", afterPrint);
    return () => {
      active = false;
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("beforeprint", beforePrint);
      window.removeEventListener("afterprint", afterPrint);
    };
  }, []);

  const totals = invoiceTotals(draft);
  const title = documentKindLabel(draft.kind);
  const itemCount = filledInvoiceItems(draft.items).length;
  const fieldErrors = invoiceFieldErrors(draft);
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
    ...(overflows ? [INVOICE_OVERFLOW_PROBLEM] : []),
  ];
  const set = <K extends keyof InvoiceDraft>(key: K, value: InvoiceDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const setItem = (key: number, patch: Partial<InvoiceItem>) =>
    setDraft((d) => ({
      ...d,
      items: d.items.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    }));
  const setReAdvance = (key: number, patch: Partial<InvoiceReAdvance>) =>
    setDraft((d) => ({
      ...d,
      reAdvances: d.reAdvances.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    }));

  async function print() {
    if (saving) return;
    // Measure the sheet now, not the last observed state, so Print never sends a sheet that
    // doesn't fit one A4 page (ADR-077).
    let m = measurePreview(draft.signatureLift);
    if (m?.overflows && autoRef.current && signatureRef.current === "bottom") {
      // Try the signature beside the totals first (ADR-080), then measure that layout.
      flushSync(() => {
        signatureRef.current = "beside";
        setSignature("beside");
      });
      m = measurePreview(draft.signatureLift);
    }
    const overflowsNow = m?.overflows ?? false;
    setOverflows(overflowsNow);
    if (errorCount > 0 || overflowsNow) {
      setShowProblems(true);
      // Take the admin to the first field to fix (Field marks it aria-invalid), else the message.
      requestAnimationFrame(() => {
        const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        if (first) {
          first.focus();
          first.scrollIntoView({ block: "center" });
        } else alertRef.current?.scrollIntoView({ block: "nearest" });
      });
      return;
    }
    // Print first, straight from the tap, then save (ADR-111; ADR-094 saved first). Waiting for
    // the save lost the tap's user activation and the save's page refresh could be mid-way when
    // the browser built the print preview. The save (and its re-render) also waits until the
    // print dialog has closed (ADR-115): window.print() returns at once on some browsers (phones),
    // and nothing may change the page while the preview is built. A failed save shows a toast.
    // Never send a blank page (ADR-128): the print copy must be in the page, alone, with a sheet.
    if (!printRootReady(INVOICE_PRINT_ROOT_ID)) {
      toast.error(PRINT_NOT_READY);
      return;
    }
    const printed = draft;
    const generation = formGeneration.current;
    window.print();
    await printDialogClosed(printingRef);
    setSaving(true);
    try {
      const result = await saveInvoiceAction(savedId, printed);
      if (result.ok && result.data) {
        if (formGeneration.current === generation) setSavedId(result.data.id);
      } else toast.error(result.ok ? "The invoice wasn't saved." : `Not saved: ${result.error}`);
    } catch {
      toast.error("The invoice wasn't saved. Check the connection.");
    } finally {
      setSaving(false);
    }
  }

  function reopen(id: number, saved: InvoiceDraft) {
    formGeneration.current++;
    setDraft(rekey(saved));
    setSavedId(id);
    setReopened(true);
    setShowProblems(false);
  }

  return (
    <>
      {/* Title, seven dots in the centre (the 4th reopens a saved invoice, ADR-096), and the
          counts at the end (ADR-095). On phones the counts take their own line. */}
      <div className="mb-5 grid grid-cols-[1fr_auto_1fr] items-center gap-3 lg:mb-6">
        <h1 className="text-h3 text-ink font-semibold tracking-tight">Invoice</h1>
        <SavedInvoices onOpen={reopen} />
        <div className="justify-self-end max-sm:col-span-3 max-sm:justify-self-start">
          <InvoiceCounts stats={stats} />
        </div>
      </div>
      <div className="grid items-start gap-8 xl:grid-cols-[minmax(24rem,28rem)_1fr]">
        <form
          ref={formRef}
          noValidate
          className="flex flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            void print();
          }}
        >
          {/* Invoice when actually sold, quotation for a price idea (ADR-092). */}
          <SegmentedSwitch
            label="Document type"
            options={DOCUMENT_KINDS}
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
            <Field label="Phone (optional)">
              <Input
                type="tel"
                inputMode="tel"
                value={draft.customerPhone}
                onChange={(e) => set("customerPhone", e.target.value)}
                maxLength={30}
                autoComplete="off"
              />
            </Field>
            <Field label="Address (optional)">
              <Textarea
                value={draft.customerAddress}
                onChange={(e) => set("customerAddress", e.target.value)}
                rows={2}
                maxLength={240}
              />
            </Field>
          </section>

          <section className="admin-card flex flex-col gap-5 p-5">
            <h2 className="text-h3">Details</h2>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date" error={errors.date}>
                <Input
                  type="date"
                  value={draft.date}
                  onChange={(e) => set("date", e.target.value)}
                />
              </Field>
              {/* Digits only, shown and printed as 6 digits: 88 → 000088 (ADR-082). */}
              <Field label={`${title} no. (optional)`}>
                <Input
                  inputMode="numeric"
                  value={draft.invoiceNumber}
                  onChange={(e) => set("invoiceNumber", invoiceNumberInput(e.target.value))}
                  onBlur={() => set("invoiceNumber", formatInvoiceNumber(draft.invoiceNumber))}
                  maxLength={6}
                  placeholder="000001"
                  autoComplete="off"
                />
              </Field>
            </div>
            {/* Printed under "Authorised signature" (ADR-084). Clear keeps it. */}
            <Field label="Salesman (optional)">
              <Input
                value={draft.salesman}
                onChange={(e) => set("salesman", e.target.value)}
                maxLength={60}
                autoComplete="off"
              />
            </Field>
          </section>

          <section className="admin-card flex flex-col gap-4 p-5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-h3">Items</h2>
              <p className="text-small text-muted tabular-nums">
                {itemCount === 1 ? "1 item" : `${itemCount} items`} · ৳{" "}
                {formatAmount(totals.subtotal)}
              </p>
            </div>
            <datalist id={productListId}>
              {products.map((product) => (
                <option key={product.id} value={product.label} />
              ))}
            </datalist>
            <ol className="flex flex-col gap-4">
              {draft.items.map((item, index) => {
                const total = lineTotal(item);
                return (
                  <li key={item.key} className="border-line flex flex-col gap-3 border-b pb-4">
                    <div className="flex items-end gap-2">
                      <div className="min-w-0 flex-1">
                        <Field
                          label={`Item ${index + 1}`}
                          error={errors[itemField(item.key, "description")]}
                        >
                          <Input
                            list={productListId}
                            value={item.description}
                            onChange={(e) => setItem(item.key, { description: e.target.value })}
                            maxLength={120}
                            autoComplete="off"
                          />
                        </Field>
                      </div>
                      <button
                        type="button"
                        disabled={draft.items.length === 1}
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            items: d.items.filter((i) => i.key !== item.key),
                          }))
                        }
                        className="text-ink-soft hover:text-danger inline-flex size-11 shrink-0 items-center justify-center disabled:opacity-30"
                      >
                        <Trash2 aria-hidden strokeWidth={1.5} className="size-5" />
                        <span className="sr-only">Remove item {index + 1}</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-[1fr_1fr_1.4fr] items-start gap-2">
                      <Field label="Qty" error={errors[itemField(item.key, "quantity")]}>
                        <Input
                          inputMode="decimal"
                          value={item.quantity}
                          onChange={(e) =>
                            setItem(item.key, { quantity: amountOnly(e.target.value) })
                          }
                          maxLength={12}
                        />
                      </Field>
                      {/* A fixed list of units, "pcs" by default (ADR-082). */}
                      <Field label="Unit">
                        <Select
                          value={item.unit}
                          onChange={(e) => setItem(item.key, { unit: e.target.value })}
                        >
                          {INVOICE_UNITS.map((unit) => (
                            <option key={unit} value={unit}>
                              {unit}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field
                        label="Unit price (৳)"
                        error={errors[itemField(item.key, "unitPrice")]}
                      >
                        <Input
                          inputMode="decimal"
                          value={item.unitPrice}
                          onChange={(e) =>
                            setItem(item.key, { unitPrice: amountOnly(e.target.value) })
                          }
                          maxLength={14}
                        />
                      </Field>
                    </div>
                    <p className="text-small text-muted text-right tabular-nums">
                      Line total:{" "}
                      <span className="text-ink font-medium">
                        {total === null ? "—" : `৳ ${formatAmount(total)}`}
                      </span>
                    </p>
                  </li>
                );
              })}
            </ol>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDraft((d) => ({ ...d, items: [...d.items, emptyItem()] }))}
            >
              <Plus aria-hidden strokeWidth={1.5} className="size-4" />
              Add item
            </Button>
          </section>

          <section className="admin-card flex flex-col gap-5 p-5">
            <h2 className="text-h3">Payment</h2>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Discount (৳, optional)" error={errors.discount}>
                <Input
                  inputMode="decimal"
                  value={draft.discount}
                  onChange={(e) => set("discount", amountOnly(e.target.value))}
                  maxLength={14}
                />
              </Field>
              <Field label="Advance paid (৳, optional)" error={errors.advance}>
                <Input
                  inputMode="decimal"
                  value={draft.advance}
                  onChange={(e) => set("advance", amountOnly(e.target.value))}
                  maxLength={14}
                />
              </Field>
            </div>
            {/* Printed after "Advance paid", e.g. "Advance paid (Cash)" (ADR-081). */}
            <Field label="Advance paid by (optional)">
              <Select
                value={draft.advanceMethod}
                onChange={(e) => set("advanceMethod", e.target.value as AdvanceMethod)}
              >
                <option value="">Not stated</option>
                {ADVANCE_METHODS.map((method) => (
                  <option key={method.value} value={method.value}>
                    {method.label}
                  </option>
                ))}
              </Select>
            </Field>
            {/* Later payments after the advance: amount, date and method, printed under "Advance
              paid" and deducted from the amount due (ADR-086). */}
            {draft.reAdvances.length > 0 && (
              <ol className="flex flex-col gap-4">
                {draft.reAdvances.map((row, index) => (
                  <li key={row.key} className="border-line flex flex-col gap-3 border-t pt-4">
                    <div className="flex items-end gap-2">
                      <div className="grid min-w-0 flex-1 grid-cols-2 gap-3">
                        <Field
                          label={`Re-advance ${index + 1} (৳)`}
                          error={errors[reAdvanceField(row.key, "amount")]}
                        >
                          <Input
                            inputMode="decimal"
                            value={row.amount}
                            onChange={(e) =>
                              setReAdvance(row.key, { amount: amountOnly(e.target.value) })
                            }
                            maxLength={14}
                          />
                        </Field>
                        <Field label="Paid on" error={errors[reAdvanceField(row.key, "date")]}>
                          <Input
                            type="date"
                            value={row.date}
                            onChange={(e) => setReAdvance(row.key, { date: e.target.value })}
                          />
                        </Field>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            reAdvances: d.reAdvances.filter((r) => r.key !== row.key),
                          }))
                        }
                        className="text-ink-soft hover:text-danger inline-flex size-11 shrink-0 items-center justify-center"
                      >
                        <Trash2 aria-hidden strokeWidth={1.5} className="size-5" />
                        <span className="sr-only">Remove re-advance {index + 1}</span>
                      </button>
                    </div>
                    <Field label="Paid by (optional)">
                      <Select
                        value={row.method}
                        onChange={(e) =>
                          setReAdvance(row.key, { method: e.target.value as AdvanceMethod })
                        }
                      >
                        <option value="">Not stated</option>
                        {ADVANCE_METHODS.map((method) => (
                          <option key={method.value} value={method.value}>
                            {method.label}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </li>
                ))}
              </ol>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  reAdvances: [...d.reAdvances, emptyReAdvance(invoiceDateInput(new Date()))],
                }))
              }
            >
              <Plus aria-hidden strokeWidth={1.5} className="size-4" />
              Add re-advance
            </Button>
            <dl className="bg-bg text-small flex flex-col gap-1 rounded-md px-4 py-3 tabular-nums">
              <div className="flex justify-between">
                <dt className="text-muted">Subtotal</dt>
                <dd>৳ {formatAmount(totals.subtotal)}</dd>
              </div>
              {totals.discount > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted">Discount</dt>
                  <dd>− ৳ {formatAmount(totals.discount)}</dd>
                </div>
              )}
              {totals.advance > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted">
                    Advance paid
                    {draft.advanceMethod && ` (${advanceMethodLabel(draft.advanceMethod)})`}
                  </dt>
                  <dd>− ৳ {formatAmount(totals.advance)}</dd>
                </div>
              )}
              {totals.reAdvance > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted">Re-advance</dt>
                  <dd>− ৳ {formatAmount(totals.reAdvance)}</dd>
                </div>
              )}
              <div className="border-line text-ink mt-1 flex justify-between border-t pt-1 font-semibold">
                <dt>Amount due</dt>
                <dd>৳ {formatAmount(totals.due)}</dd>
              </div>
            </dl>
          </section>

          {/* Signature placement and optional terms (ADR-081). Clear keeps these choices. */}
          <section className="admin-card flex flex-col gap-5 p-5">
            <h2 className="text-h3">Signature &amp; terms</h2>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Signature side">
                <Select
                  value={draft.signatureSide}
                  onChange={(e) => set("signatureSide", e.target.value as SignatureSide)}
                >
                  <option value="left">Left</option>
                  <option value="right">Right</option>
                </Select>
              </Field>
              <Field label="Signature position">
                <Select
                  value={draft.signaturePosition}
                  onChange={(e) => set("signaturePosition", e.target.value as SignaturePosition)}
                >
                  <option value="auto">Auto</option>
                  <option value="bottom">Bottom of page</option>
                  <option value="up">After the totals</option>
                </Select>
              </Field>
            </div>
            {/* Up/down for the bottom signature: adds or removes space below it, 2 mm a step. "Up"
              stops when there is no empty space left above it (ADR-082). */}
            {layout === "bottom" && (
              <MoveButtons
                label="Signature height"
                value={draft.signatureLift === 0 ? "Lowest" : `${draft.signatureLift} mm up`}
                downDisabled={draft.signatureLift <= 0}
                upDisabled={!hasRoom || draft.signatureLift >= SIGNATURE_LIFT_MAX_MM}
                onDown={() =>
                  set("signatureLift", Math.max(0, draft.signatureLift - SIGNATURE_LIFT_STEP_MM))
                }
                onUp={() =>
                  set(
                    "signatureLift",
                    Math.min(SIGNATURE_LIFT_MAX_MM, draft.signatureLift + SIGNATURE_LIFT_STEP_MM),
                  )
                }
              />
            )}
            <fieldset className="flex flex-col gap-1">
              <legend className="text-small text-ink mb-1 font-medium">
                Terms &amp; conditions (optional)
              </legend>
              {INVOICE_TERMS.map((term) => (
                <label key={term.id} className="text-small flex min-h-11 items-start gap-2 py-2">
                  <input
                    type="checkbox"
                    checked={draft.terms.includes(term.id)}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        terms: e.target.checked
                          ? [...d.terms, term.id]
                          : d.terms.filter((id) => id !== term.id),
                      }))
                    }
                    className="accent-ink mt-0.5 size-4 shrink-0"
                  />
                  <span>
                    <span className="text-ink font-medium">{term.title}:</span> {term.text}
                  </span>
                </label>
              ))}
            </fieldset>
            {/* Space above the terms, like the signature height: "Move down" adds 2 mm and stops
              when the page has no empty space left (ADR-083). */}
            {draft.terms.length > 0 && (
              <MoveButtons
                label="Terms position"
                value={draft.termsGap === 0 ? "Highest" : `${draft.termsGap} mm down`}
                upDisabled={draft.termsGap <= 0}
                downDisabled={!hasRoom || draft.termsGap >= TERMS_GAP_MAX_MM}
                onUp={() => set("termsGap", Math.max(0, draft.termsGap - SIGNATURE_LIFT_STEP_MM))}
                onDown={() =>
                  set(
                    "termsGap",
                    Math.min(TERMS_GAP_MAX_MM, draft.termsGap + SIGNATURE_LIFT_STEP_MM),
                  )
                }
              />
            )}
          </section>

          {(showProblems || overflows) && problems.length > 0 && (
            <ul
              ref={alertRef}
              role="alert"
              className="border-danger/40 bg-danger/5 text-small text-danger flex flex-col gap-1 rounded-md border px-4 py-3"
            >
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={saving}>
              <Printer aria-hidden strokeWidth={1.5} className="size-4" />
              Print {title.toLowerCase()}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                // A new invoice keeps the type, signature, terms and salesman choices (ADR-081,
                // ADR-084, ADR-092).
                setDraft((d) => ({
                  ...newDraft(new Date()),
                  kind: d.kind,
                  signatureSide: d.signatureSide,
                  signaturePosition: d.signaturePosition,
                  signatureLift: d.signatureLift,
                  termsGap: d.termsGap,
                  salesman: d.salesman,
                  terms: d.terms,
                }));
                setShowProblems(false);
                formGeneration.current++;
                setSavedId(null);
                setReopened(false);
              }}
            >
              <RotateCcw aria-hidden strokeWidth={1.5} className="size-4" />
              Clear
            </Button>
          </div>
          {reopened && (
            <p className="text-small text-muted -mt-3">
              Reopened from saved invoices. Printing updates the saved copy; Clear starts a new one.
            </p>
          )}
        </form>

        <section aria-label="Preview" className="xl:sticky xl:top-6">
          <p className="text-small text-muted mb-2">Preview: exactly one A4 page (210 × 297 mm)</p>
          <div ref={previewRef} className="border-line bg-sand overflow-auto rounded-md border p-4">
            <InvoiceSheet
              id={INVOICE_PREVIEW_ID}
              draft={draft}
              signature={layout}
              business={business}
              className="mx-auto xl:[zoom:0.72] 2xl:[zoom:0.9]"
            />
          </div>
        </section>

        {/* The print copy: the only thing shown when printing (ADR-128, print-sheets.md). */}
        <PrintPortal id={INVOICE_PRINT_ROOT_ID}>
          <InvoiceSheet draft={draft} business={business} signature={layout} />
        </PrintPortal>
      </div>
    </>
  );
}
