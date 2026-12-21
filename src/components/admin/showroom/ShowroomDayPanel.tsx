"use client";
// One showroom day (ADR-105, ADR-116): the date picker and "Log customer" in the header; the
// day's customers per salesman (each lead is one customer for its salesman), then the customers
// themselves, newest first, with edit and delete. Logging opens the short form in a side sheet.
import { CalendarDays, Pencil, Plus, Trash2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import {
  LEAD_INTERESTS,
  LEAD_STATUSES,
  LOST_REASONS,
  WAITING_FOR,
  optionLabel,
} from "@/lib/showroom-leads";
import { cn } from "@/lib/utils";
import { deleteLeadAction } from "@/server/actions/showroom-lead.actions";
import { AdminPanel } from "../AdminPageHeader";
import { ConfirmButton } from "../ConfirmButton";
import { ShowMoreButton } from "../ShowMore";
import { useSoftNavigate } from "../SoftNav";
import { useToast } from "../Toaster";
import { LEAD_STATUS_TONE } from "./lead-ui";
import { ShowroomLeadForm, type LeadFormValue } from "./ShowroomLeadForm";

export type LeadItem = LeadFormValue & { day: string; time: string };

const number = new Intl.NumberFormat("en-US");
/** Customers listed before "Show all" (ADR-117: no inner scroll area). */
const CUSTOMERS_SHOWN = 6;
const CONTROL =
  "border-line bg-surface text-ink hover:border-ink focus-visible:focus-ring inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-200";
const ICON_BUTTON =
  "border-line bg-surface text-ink-soft hover:border-ink hover:text-ink focus-visible:focus-ring inline-flex size-9 shrink-0 items-center justify-center rounded-full border px-0 transition-colors duration-200 disabled:opacity-50";

/** The answer that matters for the status, in a few words. */
function answer(lead: LeadItem): string | null {
  const came = lead.interests.map((i) => optionLabel(LEAD_INTERESTS, i)).join(", ");
  switch (lead.status) {
    case "sold":
      return (
        [
          lead.customerName,
          lead.customerPhone,
          lead.soldPrice !== null && `৳ ${number.format(lead.soldPrice)}`,
          lead.advanceAmount !== null && `advance ৳ ${number.format(lead.advanceAmount)}`,
          came,
        ]
          .filter(Boolean)
          .join(" · ") || null
      );
    case "advance":
      return (
        [
          lead.advanceAmount !== null && `৳ ${number.format(lead.advanceAmount)} paid`,
          lead.invoiceNumber && `Invoice ${lead.invoiceNumber}`,
        ]
          .filter(Boolean)
          .join(" · ") || null
      );
    case "lost":
      return [
        lead.lostReason && optionLabel(LOST_REASONS, lead.lostReason),
        came && `came for ${came}`,
      ]
        .filter(Boolean)
        .join(" · ");
    case "follow_up":
      return lead.waitingFor
        ? `Waiting for ${optionLabel(WAITING_FOR, lead.waitingFor).toLowerCase()}`
        : null;
    case "hot":
    case "browsing":
      return came ? `Came for ${came}` : null;
    default:
      return null;
  }
}

function CustomerRow({ lead, onEdit }: { lead: LeadItem; onEdit: () => void }) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const detail = answer(lead);
  const status = optionLabel(LEAD_STATUSES, lead.status);
  return (
    <li
      className={cn(
        "border-line grid grid-cols-[auto_1fr_auto] items-center gap-3 border-b py-3 last:border-0",
        pending && "opacity-60",
      )}
    >
      <span
        className={cn(
          "inline-flex h-6 min-w-[6.5rem] items-center justify-center rounded-full px-2.5 text-xs font-semibold",
          LEAD_STATUS_TONE[lead.status],
        )}
      >
        {status}
      </span>
      <div className="min-w-0">
        <p className="text-ink truncate text-sm font-medium">
          {lead.salesman}
          <span className="text-muted ml-2 font-normal tabular-nums">{lead.time}</span>
        </p>
        {detail && <p className="text-small text-muted line-clamp-2">{detail}</p>}
      </div>
      <div className="flex items-center gap-1.5">
        <button type="button" onClick={onEdit} className={ICON_BUTTON}>
          <Pencil aria-hidden strokeWidth={1.5} className="size-4" />
          <span className="sr-only">
            Edit {status} customer of {lead.salesman} at {lead.time}
          </span>
        </button>
        <ConfirmButton
          variant="secondary"
          className={cn(ICON_BUTTON, "hover:border-danger/40 hover:text-danger")}
          title="Delete this customer?"
          description={
            <>
              The {status.toLowerCase()} customer at {lead.time} is removed and comes off{" "}
              <strong>{lead.salesman}</strong>&apos;s count for the day.
            </>
          }
          disabled={pending}
          onConfirm={() =>
            startTransition(async () => {
              const result = await deleteLeadAction(lead.id);
              if (result.ok) toast.success("Customer deleted.");
              else toast.error(result.error);
            })
          }
        >
          <Trash2 aria-hidden strokeWidth={1.5} className="size-4" />
          <span className="sr-only">
            Delete {status} customer of {lead.salesman} at {lead.time}
          </span>
        </ConfirmButton>
      </div>
    </li>
  );
}

export function ShowroomDayPanel({
  date,
  today,
  label,
  total,
  entries,
  leads,
  salesmen,
  baseQuery,
}: {
  date: string;
  today: string;
  label: string;
  /** The day's visitors (leads; days before ADR-116 may hold counts without leads). */
  total: number;
  entries: { salesman: string; visitors: number }[];
  leads: LeadItem[];
  /** Names for the form's salesman picker. */
  salesmen: string[];
  /** The explorer's current settings, kept when another day is picked. */
  baseQuery: string;
}) {
  const navigate = useSoftNavigate();
  const sheetRef = useRef<HTMLDialogElement>(null);
  // null: closed; otherwise the lead being edited (or null for a new one). The key remounts it.
  const [editing, setEditing] = useState<{ lead: LeadItem | null; n: number } | null>(null);
  const open = (lead: LeadItem | null) => {
    setEditing((prev) => ({ lead, n: (prev?.n ?? 0) + 1 }));
    sheetRef.current?.showModal();
  };
  const close = () => sheetRef.current?.close();
  const [showAll, setShowAll] = useState(false);
  const top = entries[0]?.visitors ?? 0;
  // Only Sold counts as a sale; Advance paid is listed but not counted (ADR-144).
  const won = leads.filter((l) => l.status === "sold").length;
  // The day's sales in Taka (ADR-145; Sold leads logged before it have no price).
  const soldTotal = leads.reduce(
    (sum, l) => sum + (l.status === "sold" ? (l.soldPrice ?? 0) : 0),
    0,
  );
  // Each salesman's sales that day, beside their customer count.
  const wonBy = new Map<string, number>();
  for (const l of leads) {
    if (l.status === "sold") {
      const key = l.salesman.toLowerCase();
      wonBy.set(key, (wonBy.get(key) ?? 0) + 1);
    }
  }

  const pick = (day: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today) return;
    const params = new URLSearchParams(baseQuery);
    if (day === today) params.delete("day");
    else params.set("day", day);
    const qs = params.toString();
    navigate(`/admin/showroom${qs ? `?${qs}` : ""}`);
  };

  return (
    <>
      <AdminPanel
        title="Day"
        hint={label}
        action={
          <div className="flex shrink-0 items-center gap-2">
            <label className={cn(CONTROL, "relative cursor-pointer px-3 sm:px-4")}>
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
            <button
              type="button"
              onClick={() => open(null)}
              className={cn(
                CONTROL,
                "bg-ink border-ink text-bg hover:bg-ink-soft max-sm:size-10 max-sm:justify-center max-sm:px-0",
              )}
            >
              <Plus aria-hidden strokeWidth={1.75} className="size-4" />
              <span className="max-sm:sr-only">Log customer</span>
              <span className="sr-only"> for {label}</span>
            </button>
          </div>
        }
      >
        <div id="day" className="grid scroll-mt-6 gap-8 lg:grid-cols-[minmax(0,20rem)_1fr]">
          <div>
            <p className="text-h2 lining-nums tabular-nums">
              {number.format(total)}
              <span className="text-small text-muted ml-2 font-normal">
                {total === 1 ? "customer" : "customers"}
                {won > 0 && ` · ${won} sold`}
                {soldTotal > 0 && ` · ৳ ${number.format(soldTotal)}`}
              </span>
            </p>
            {entries.length === 0 ? (
              <p className="text-muted mt-4">Nobody logged for this day.</p>
            ) : (
              <ol className="mt-4 flex flex-col gap-3" aria-label={`Salesmen on ${label}`}>
                {entries.map((e) => {
                  const sold = wonBy.get(e.salesman.toLowerCase()) ?? 0;
                  return (
                    <li key={e.salesman} className="grid grid-cols-[1fr_auto] items-center gap-3">
                      <div className="min-w-0">
                        <p className="text-ink truncate text-sm font-medium">{e.salesman}</p>
                        <div
                          className="bg-line mt-1.5 h-1.5 overflow-hidden rounded-full"
                          aria-hidden
                        >
                          <div
                            className="bg-gold h-full rounded-full"
                            style={{ width: `${top > 0 ? (e.visitors / top) * 100 : 0}%` }}
                          />
                        </div>
                      </div>
                      <p className="text-right text-sm tabular-nums">
                        <span className="text-ink font-semibold">{number.format(e.visitors)}</span>
                        {sold > 0 && <span className="text-success ml-1.5">{sold} sold</span>}
                      </p>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          <div className="min-w-0">
            <h3 className="text-small text-muted mb-1 font-medium">Customers</h3>
            {leads.length === 0 ? (
              <p className="text-muted py-3">
                No customers logged. Use Log customer, or the salesmen&apos;s app.
              </p>
            ) : (
              <>
                <ul aria-label={`Customers on ${label}`}>
                  {(showAll ? leads : leads.slice(0, CUSTOMERS_SHOWN)).map((lead) => (
                    <CustomerRow key={lead.id} lead={lead} onEdit={() => open(lead)} />
                  ))}
                </ul>
                {leads.length > CUSTOMERS_SHOWN && (
                  <ShowMoreButton
                    open={showAll}
                    total={leads.length}
                    noun="customers"
                    onToggle={() => setShowAll((v) => !v)}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </AdminPanel>

      <dialog
        ref={sheetRef}
        aria-label={editing?.lead ? "Edit customer" : "Log a customer"}
        onClose={() => setEditing(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        className="sheet bg-surface backdrop:bg-ink/40 shadow-float m-0 ml-auto h-dvh max-h-none w-[min(36rem,100vw)] max-w-none p-0"
      >
        {editing && (
          <ShowroomLeadForm
            key={editing.n}
            date={editing.lead?.day ?? date}
            dayLabel={editing.lead ? `${label} · ${editing.lead.time}` : label}
            lead={editing.lead}
            salesmen={salesmen}
            onDone={close}
          />
        )}
      </dialog>
    </>
  );
}
