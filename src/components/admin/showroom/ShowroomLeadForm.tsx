"use client";
// Add or edit a showroom lead (ADR-112): the same fields as the app, in a side sheet. Taps first
// (chips, the six status buttons), typing only where it has to be. Picking a status opens its own
// fields (Sold → amount; Lost → reason…); furniture and curtain fields open with those interests.
// The server validates with the same schema as the API; its field errors show under each field.
import { Minus, Plus, X } from "lucide-react";
import { useId, useRef, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { addDays } from "@/lib/showroom";
import {
  CONTACT_BY,
  CURTAIN_FABRICS,
  CURTAIN_FITTINGS,
  FOLLOW_UP_DEFAULT_DAYS,
  FURNITURE_INTERESTS,
  FURNITURE_MATERIALS,
  FURNITURE_ROOMS,
  FURNITURE_SIZES,
  LEAD_BUDGETS,
  LEAD_INTERESTS,
  LEAD_SOURCES,
  LEAD_STATUS_HINTS,
  LEAD_STATUSES,
  LOST_REASONS,
  MAX_LEAD_NOTE,
  MAX_LEAD_VISITORS,
  WAITING_FOR,
  type LeadData,
  type LeadInterest,
  type LeadStatus,
} from "@/lib/showroom-leads";
import { cn } from "@/lib/utils";
import { saveLeadAction } from "@/server/actions/showroom-lead.actions";
import { useToast } from "../Toaster";
import { LEAD_STATUS_TONE } from "./lead-ui";

/** A lead as the form receives it (a stored lead, for editing). */
export type LeadFormValue = LeadData & { id: number; product: { title: string } | null };

type State = {
  salesman: string;
  visitors: number;
  name: string;
  phone: string;
  interests: LeadInterest[];
  product: string;
  status: LeadStatus | "";
  soldAmount: string;
  invoiceNo: string;
  deliveryDate: string;
  advance: string;
  total: string;
  followDate: string;
  contactBy: string;
  waitingFor: string;
  lostReason: string;
  competitor: string;
  wouldWin: string;
  source: string;
  budget: string;
  room: string;
  material: string;
  size: string;
  windows: string;
  fabric: string;
  fitting: string;
  measureVisit: boolean;
  measureDate: string;
  note: string;
};

const str = (v: number | string | null | undefined) =>
  v === null || v === undefined ? "" : String(v);

function initial(lead: LeadFormValue | null, salesman: string): State {
  const d = lead?.details ?? {};
  return {
    salesman: lead?.salesman ?? salesman,
    visitors: lead?.visitors ?? 1,
    name: lead?.name ?? "",
    phone: lead?.phone ?? "",
    interests: lead?.interests ?? [],
    product: lead?.product?.title ?? lead?.productName ?? "",
    status: lead?.status ?? "",
    soldAmount: str(d.sold?.amount),
    invoiceNo: d.sold?.invoiceNo ?? "",
    deliveryDate: d.sold?.deliveryDate ?? d.advance?.deliveryDate ?? "",
    advance: str(d.advance?.advance),
    total: str(d.advance?.total),
    followDate: d.followUp?.date ?? "",
    contactBy: d.followUp?.contactBy ?? "",
    waitingFor: d.followUp?.waitingFor ?? "",
    lostReason: d.lost?.reason ?? "",
    competitor: d.lost?.competitor ?? "",
    wouldWin: d.lost?.wouldWin ?? "",
    source: lead?.source ?? "",
    budget: lead?.budget ?? "",
    room: d.furniture?.room ?? "",
    material: d.furniture?.material ?? "",
    size: d.furniture?.size ?? "",
    windows: str(d.curtain?.windows),
    fabric: d.curtain?.fabric ?? "",
    fitting: d.curtain?.fitting ?? "",
    measureVisit: d.curtain?.measureVisit ?? false,
    measureDate: d.curtain?.measureDate ?? "",
    note: lead?.note ?? "",
  };
}

/** "1,25,000" → 125000; empty → undefined; anything else is passed on for the server to refuse. */
function num(value: string): number | string | undefined {
  const v = value.replace(/[,\s৳]/g, "");
  if (v === "") return undefined;
  return /^\d{1,12}$/.test(v) ? Number(v) : value;
}
const opt = (v: string) => (v.trim() === "" ? undefined : v);

/** The form → the lead object the schema validates. */
function toLead(s: State, products: { id: number; label: string }[]) {
  const match = products.find((p) => p.label.toLowerCase() === s.product.trim().toLowerCase());
  return {
    salesman: s.salesman,
    visitors: s.visitors,
    name: opt(s.name),
    phone: opt(s.phone),
    interests: s.interests,
    productId: match?.id,
    productName: match ? match.label : opt(s.product),
    status: s.status || undefined,
    sold:
      s.status === "sold"
        ? {
            amount: num(s.soldAmount),
            invoiceNo: opt(s.invoiceNo),
            deliveryDate: opt(s.deliveryDate),
          }
        : undefined,
    advance:
      s.status === "advance"
        ? { advance: num(s.advance), total: num(s.total), deliveryDate: opt(s.deliveryDate) }
        : undefined,
    followUp:
      s.status === "hot" || s.status === "follow_up"
        ? {
            date: opt(s.followDate),
            contactBy: opt(s.contactBy),
            waitingFor: s.status === "follow_up" ? opt(s.waitingFor) : undefined,
          }
        : undefined,
    lost:
      s.status === "lost"
        ? { reason: opt(s.lostReason), competitor: opt(s.competitor), wouldWin: opt(s.wouldWin) }
        : undefined,
    source: opt(s.source),
    budget: opt(s.budget),
    furniture: { room: opt(s.room), material: opt(s.material), size: opt(s.size) },
    curtain: {
      windows: num(s.windows),
      fabric: opt(s.fabric),
      fitting: opt(s.fitting),
      measureVisit: s.measureVisit,
      measureDate: s.measureVisit ? opt(s.measureDate) : undefined,
    },
    note: opt(s.note),
  };
}

function Chip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "focus-visible:focus-ring inline-flex min-h-10 items-center rounded-full border px-3.5 text-sm transition-colors duration-200",
        pressed
          ? "border-ink bg-ink text-bg"
          : "border-line bg-surface text-ink-soft hover:border-ink hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function Group({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-2">
      <p id={id} className="text-small text-ink-soft font-medium">
        {label}
      </p>
      {children}
      {error && (
        <p role="alert" className="text-small text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="border-line flex flex-col gap-4 rounded-lg border p-4">
      <legend className="text-eyebrow text-muted px-1">{title}</legend>
      {children}
    </fieldset>
  );
}

function Options({ list }: { list: readonly { value: string; label: string }[] }) {
  return (
    <>
      <option value="">—</option>
      {list.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </>
  );
}

export function ShowroomLeadForm({
  date,
  today,
  dayLabel,
  lead,
  products,
  salesmen,
  onDone,
}: {
  date: string;
  today: string;
  dayLabel: string;
  lead: LeadFormValue | null;
  products: { id: number; label: string }[];
  salesmen: string[];
  onDone: () => void;
}) {
  const toast = useToast();
  const listId = useId();
  const productListId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [s, setS] = useState<State>(() => initial(lead, salesmen.length === 1 ? salesmen[0]! : ""));
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const set = (patch: Partial<State>) => setS((prev) => ({ ...prev, ...patch }));
  const err = (...keys: string[]) => keys.map((k) => errors[k]?.[0]).find(Boolean);

  const furniture = s.interests.some((i) => FURNITURE_INTERESTS.includes(i));
  const curtain = s.interests.includes("curtain");
  const followsUp = s.status === "hot" || s.status === "follow_up";

  // Functional updates: two quick taps in a row both count.
  const pickStatus = (status: LeadStatus) =>
    setS((prev) => ({
      ...prev,
      status,
      // A sensible default follow-up date (Hot +2 days, Follow-up +7), still editable.
      followDate:
        (status === "hot" || status === "follow_up") && !prev.followDate
          ? addDays(today, FOLLOW_UP_DEFAULT_DAYS[status])
          : prev.followDate,
    }));
  const toggleInterest = (value: LeadInterest) =>
    setS((prev) => ({
      ...prev,
      interests: prev.interests.includes(value)
        ? prev.interests.filter((i) => i !== value)
        : [...prev.interests, value],
    }));

  const submit = () => {
    setFormError(null);
    startTransition(async () => {
      const result = await saveLeadAction({
        id: lead?.id,
        date,
        lead: toLead(s, products),
      });
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setFormError(result.error);
        // Bring the first problem into view.
        requestAnimationFrame(() =>
          formRef.current?.querySelector('[aria-invalid="true"], [role="alert"]')?.scrollIntoView({
            block: "center",
            behavior: "smooth",
          }),
        );
        return;
      }
      toast.success(
        lead ? "Lead updated." : "Lead added. Visitors counted for " + s.salesman + ".",
      );
      onDone();
    });
  };

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex h-full min-h-0 flex-col"
    >
      <header className="border-line flex items-start justify-between gap-3 border-b px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-ink text-lg font-semibold tracking-tight">
            {lead ? "Edit lead" : "Add a lead"}
          </h2>
          <p className="text-small text-muted">
            {dayLabel}
            {!lead && " · the visitors are added to the salesman's count"}
          </p>
        </div>
        <button
          type="button"
          onClick={onDone}
          className="text-muted hover:text-ink focus-visible:focus-ring -mr-2 inline-flex size-10 items-center justify-center rounded-full"
        >
          <X aria-hidden strokeWidth={1.5} className="size-5" />
          <span className="sr-only">Close</span>
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5 sm:px-6">
        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <Field label="Salesman" error={err("salesman")}>
            <Input
              value={s.salesman}
              onChange={(e) => set({ salesman: e.target.value })}
              list={listId}
              maxLength={60}
              autoComplete="off"
              required
            />
          </Field>
          <datalist id={listId}>
            {salesmen.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <Group label="Visitors" error={err("visitors")}>
            <div className="border-line bg-surface flex h-11 items-center rounded-md border">
              <button
                type="button"
                onClick={() => set({ visitors: Math.max(1, s.visitors - 1) })}
                disabled={s.visitors <= 1}
                className="text-ink focus-visible:focus-ring inline-flex size-11 items-center justify-center rounded-md disabled:opacity-40"
              >
                <Minus aria-hidden strokeWidth={1.5} className="size-4" />
                <span className="sr-only">One fewer visitor</span>
              </button>
              <output
                aria-live="polite"
                className="text-ink w-10 text-center font-semibold tabular-nums"
              >
                {s.visitors}
              </output>
              <button
                type="button"
                onClick={() => set({ visitors: Math.min(MAX_LEAD_VISITORS, s.visitors + 1) })}
                disabled={s.visitors >= MAX_LEAD_VISITORS}
                className="text-ink focus-visible:focus-ring inline-flex size-11 items-center justify-center rounded-md disabled:opacity-40"
              >
                <Plus aria-hidden strokeWidth={1.5} className="size-4" />
                <span className="sr-only">One more visitor</span>
              </button>
            </div>
          </Group>
        </div>

        <Group label="Lead status" error={err("status")}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {LEAD_STATUSES.map((o) => {
              const on = s.status === o.value;
              return (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => pickStatus(o.value)}
                  className={cn(
                    "focus-visible:focus-ring flex min-h-14 flex-col items-start justify-center rounded-lg border px-3 py-2 text-left transition-colors duration-200",
                    on ? "border-ink ring-ink ring-1" : "border-line hover:border-ink",
                  )}
                >
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-semibold",
                      LEAD_STATUS_TONE[o.value],
                    )}
                  >
                    {o.label}
                  </span>
                  <span className="text-muted mt-1 text-xs leading-snug">
                    {LEAD_STATUS_HINTS[o.value]}
                  </span>
                </button>
              );
            })}
          </div>
        </Group>

        {s.status === "sold" && (
          <Section title="Sale">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Amount (৳)" error={err("sold", "sold.amount")}>
                <Input
                  value={s.soldAmount}
                  onChange={(e) => set({ soldAmount: e.target.value })}
                  inputMode="numeric"
                  required
                />
              </Field>
              <Field label="Invoice no. (optional)" error={err("sold.invoiceNo")}>
                <Input
                  value={s.invoiceNo}
                  onChange={(e) => set({ invoiceNo: e.target.value })}
                  maxLength={30}
                />
              </Field>
            </div>
            <Field label="Delivery date (optional)" error={err("sold.deliveryDate")}>
              <Input
                type="date"
                value={s.deliveryDate}
                min={date}
                onChange={(e) => set({ deliveryDate: e.target.value })}
              />
            </Field>
          </Section>
        )}

        {s.status === "advance" && (
          <Section title="Advance order">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Advance paid (৳)" error={err("advance", "advance.advance")}>
                <Input
                  value={s.advance}
                  onChange={(e) => set({ advance: e.target.value })}
                  inputMode="numeric"
                  required
                />
              </Field>
              <Field label="Order total (৳)" error={err("advance.total")}>
                <Input
                  value={s.total}
                  onChange={(e) => set({ total: e.target.value })}
                  inputMode="numeric"
                />
              </Field>
            </div>
            <Field label="Delivery date (optional)" error={err("advance.deliveryDate")}>
              <Input
                type="date"
                value={s.deliveryDate}
                min={date}
                onChange={(e) => set({ deliveryDate: e.target.value })}
              />
            </Field>
          </Section>
        )}

        {followsUp && (
          <Section title="Follow-up">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Call back on" error={err("followUp.date")}>
                <Input
                  type="date"
                  value={s.followDate}
                  min={today}
                  onChange={(e) => set({ followDate: e.target.value })}
                />
              </Field>
              <Group label="Contact by" error={err("followUp.contactBy")}>
                <div className="flex flex-wrap gap-2">
                  {CONTACT_BY.map((o) => (
                    <Chip
                      key={o.value}
                      pressed={s.contactBy === o.value}
                      onClick={() => set({ contactBy: s.contactBy === o.value ? "" : o.value })}
                    >
                      {o.label}
                    </Chip>
                  ))}
                </div>
              </Group>
            </div>
            {s.status === "follow_up" && (
              <Group label="Waiting for" error={err("followUp.waitingFor")}>
                <div className="flex flex-wrap gap-2">
                  {WAITING_FOR.map((o) => (
                    <Chip
                      key={o.value}
                      pressed={s.waitingFor === o.value}
                      onClick={() => set({ waitingFor: s.waitingFor === o.value ? "" : o.value })}
                    >
                      {o.label}
                    </Chip>
                  ))}
                </div>
              </Group>
            )}
          </Section>
        )}

        {s.status === "lost" && (
          <Section title="Why was it lost?">
            <Group label="Reason" error={err("lost", "lost.reason")}>
              <div className="flex flex-wrap gap-2">
                {LOST_REASONS.map((o) => (
                  <Chip
                    key={o.value}
                    pressed={s.lostReason === o.value}
                    onClick={() => set({ lostReason: o.value })}
                  >
                    {o.label}
                  </Chip>
                ))}
              </div>
            </Group>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Competitor (optional)" error={err("lost.competitor")}>
                <Input
                  value={s.competitor}
                  onChange={(e) => set({ competitor: e.target.value })}
                  maxLength={80}
                />
              </Field>
              <Field label="What would have won them?" error={err("lost.wouldWin")}>
                <Input
                  value={s.wouldWin}
                  onChange={(e) => set({ wouldWin: e.target.value })}
                  maxLength={200}
                />
              </Field>
            </div>
          </Section>
        )}

        <Group label="Came for" error={err("interests")}>
          <div className="flex flex-wrap gap-2">
            {LEAD_INTERESTS.map((o) => (
              <Chip
                key={o.value}
                pressed={s.interests.includes(o.value)}
                onClick={() => toggleInterest(o.value)}
              >
                {o.label}
              </Chip>
            ))}
          </div>
        </Group>

        <Field
          label={s.status === "sold" || s.status === "advance" ? "Product sold" : "Product"}
          hint="Pick from the catalogue or type a name"
          error={err("productName", "productId")}
        >
          <Input
            value={s.product}
            onChange={(e) => set({ product: e.target.value })}
            list={productListId}
            maxLength={150}
            autoComplete="off"
          />
        </Field>
        <datalist id={productListId}>
          {products.map((p) => (
            <option key={p.id} value={p.label} />
          ))}
        </datalist>

        {furniture && (
          <Section title="Furniture">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Room" error={err("furniture.room")}>
                <Select value={s.room} onChange={(e) => set({ room: e.target.value })}>
                  <Options list={FURNITURE_ROOMS} />
                </Select>
              </Field>
              <Field label="Material" error={err("furniture.material")}>
                <Select value={s.material} onChange={(e) => set({ material: e.target.value })}>
                  <Options list={FURNITURE_MATERIALS} />
                </Select>
              </Field>
              <Field label="Size" error={err("furniture.size")}>
                <Select value={s.size} onChange={(e) => set({ size: e.target.value })}>
                  <Options list={FURNITURE_SIZES} />
                </Select>
              </Field>
            </div>
          </Section>
        )}

        {curtain && (
          <Section title="Curtain">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Windows" error={err("curtain.windows")}>
                <Input
                  value={s.windows}
                  onChange={(e) => set({ windows: e.target.value })}
                  inputMode="numeric"
                  maxLength={2}
                />
              </Field>
              <Field label="Fabric" error={err("curtain.fabric")}>
                <Select value={s.fabric} onChange={(e) => set({ fabric: e.target.value })}>
                  <Options list={CURTAIN_FABRICS} />
                </Select>
              </Field>
              <Field label="Fitting" error={err("curtain.fitting")}>
                <Select value={s.fitting} onChange={(e) => set({ fitting: e.target.value })}>
                  <Options list={CURTAIN_FITTINGS} />
                </Select>
              </Field>
            </div>
            <label className="text-ink flex min-h-10 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={s.measureVisit}
                onChange={(e) => set({ measureVisit: e.target.checked })}
                className="accent-ink size-4"
              />
              Home measurement visit needed
            </label>
            {s.measureVisit && (
              <Field label="Measurement date" error={err("curtain.measureDate")}>
                <Input
                  type="date"
                  value={s.measureDate}
                  min={today}
                  onChange={(e) => set({ measureDate: e.target.value })}
                />
              </Field>
            )}
          </Section>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Customer name" error={err("name")}>
            <Input
              value={s.name}
              onChange={(e) => set({ name: e.target.value })}
              maxLength={80}
              autoComplete="off"
            />
          </Field>
          <Field label={followsUp ? "Phone (needed to follow up)" : "Phone"} error={err("phone")}>
            <Input
              type="tel"
              value={s.phone}
              onChange={(e) => set({ phone: e.target.value })}
              inputMode="tel"
              placeholder="01711111111"
              maxLength={20}
              autoComplete="off"
            />
          </Field>
          <Field label="Heard about us" error={err("source")}>
            <Select value={s.source} onChange={(e) => set({ source: e.target.value })}>
              <Options list={LEAD_SOURCES} />
            </Select>
          </Field>
          <Field label="Budget" error={err("budget")}>
            <Select value={s.budget} onChange={(e) => set({ budget: e.target.value })}>
              <Options list={LEAD_BUDGETS} />
            </Select>
          </Field>
        </div>

        <Field label="Note" error={err("note")}>
          <Textarea
            value={s.note}
            onChange={(e) => set({ note: e.target.value })}
            maxLength={MAX_LEAD_NOTE}
            rows={3}
          />
        </Field>
      </div>

      <footer className="border-line bg-surface flex flex-wrap items-center justify-end gap-3 border-t px-5 py-4 sm:px-6">
        {formError && (
          <p role="alert" className="text-small text-danger mr-auto">
            {formError}
          </p>
        )}
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : lead ? "Save lead" : "Add lead"}
        </Button>
      </footer>
    </form>
  );
}
