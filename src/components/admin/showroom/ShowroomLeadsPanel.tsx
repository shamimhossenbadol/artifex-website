"use client";
// Showroom leads in the admin (ADR-112): the chosen day's leads (who, what for, what happened)
// with Add / Edit in a side sheet, and the follow-ups that are due (Hot and Follow-up leads whose
// call-back date has come), with Call and WhatsApp. Adding a lead adds its visitors to that
// salesman's count for the day; the page updates in place (ADR-109).
import { CalendarClock, MessageCircle, Pencil, Phone, Plus, Trash2, Users } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import {
  LEAD_INTERESTS,
  LEAD_STATUSES,
  LOST_REASONS,
  optionLabel,
  type LeadStatus,
} from "@/lib/showroom-leads";
import { cn } from "@/lib/utils";
import { deleteLeadAction } from "@/server/actions/showroom-lead.actions";
import { AdminPanel } from "../AdminPageHeader";
import { ConfirmButton } from "../ConfirmButton";
import { useToast } from "../Toaster";
import { LEAD_STATUS_TONE, formatTaka, intlPhone, shortDay } from "./lead-ui";
import { ShowroomLeadForm, type LeadFormValue } from "./ShowroomLeadForm";

export type LeadItem = LeadFormValue & { day: string };

const PILL =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors duration-200 focus-visible:focus-ring disabled:pointer-events-none disabled:opacity-50";
const OUTLINE = "border-line bg-surface text-ink-soft hover:border-ink hover:text-ink border";
const ROUND = "size-10 px-0";

function StatusPill({ status }: { status: LeadStatus }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold",
        LEAD_STATUS_TONE[status],
      )}
    >
      {optionLabel(LEAD_STATUSES, status)}
    </span>
  );
}

/** The one line that matters most for each status. */
function outcome(lead: LeadItem, today: string): string | null {
  const d = lead.details;
  switch (lead.status) {
    case "sold":
      return lead.amount !== null ? `${formatTaka(lead.amount)} sale` : null;
    case "advance":
      return d.advance
        ? `${formatTaka(d.advance.advance)} advance${d.advance.total ? ` of ${formatTaka(d.advance.total)}` : ""}`
        : null;
    case "hot":
    case "follow_up":
      return lead.followUpAt ? `Call back ${shortDay(lead.followUpAt, today)}` : null;
    case "lost":
      return lead.lostReason ? `Lost: ${optionLabel(LOST_REASONS, lead.lostReason)}` : null;
    default:
      return null;
  }
}

function LeadCard({
  lead,
  today,
  onEdit,
  showDay,
}: {
  lead: LeadItem;
  today: string;
  onEdit: () => void;
  showDay?: boolean;
}) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const who = lead.name ?? "Walk-in";
  const product = lead.product?.title ?? lead.productName;
  const line = outcome(lead, today);
  const overdue = lead.followUpAt !== null && lead.followUpAt < today;

  return (
    <li className={cn("admin-card admin-lift flex flex-col gap-3 p-4", pending && "opacity-60")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status={lead.status} />
            <p className="text-ink truncate font-semibold">{who}</p>
          </div>
          <p className="text-small text-muted mt-1 flex flex-wrap items-center gap-x-2">
            <span className="inline-flex items-center gap-1">
              <Users aria-hidden strokeWidth={1.5} className="size-3.5" />
              {lead.visitors} {lead.visitors === 1 ? "person" : "people"}
            </span>
            <span aria-hidden>·</span>
            <span>{lead.salesman}</span>
            {showDay && (
              <>
                <span aria-hidden>·</span>
                <span>visited {shortDay(lead.day, today)}</span>
              </>
            )}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={onEdit} className={cn(PILL, OUTLINE, ROUND)}>
            <Pencil aria-hidden strokeWidth={1.5} className="size-4" />
            <span className="sr-only">Edit lead {who}</span>
          </button>
          <ConfirmButton
            variant="secondary"
            className={cn(PILL, OUTLINE, ROUND, "hover:border-danger/40 hover:text-danger")}
            title="Delete this lead?"
            description={
              <>
                The lead for <strong>{who}</strong> is removed and its {lead.visitors}{" "}
                {lead.visitors === 1 ? "visitor comes" : "visitors come"} off {lead.salesman}
                &apos;s count for that day.
              </>
            }
            disabled={pending}
            onConfirm={() =>
              startTransition(async () => {
                const result = await deleteLeadAction(lead.id);
                if (result.ok) toast.success("Lead deleted.");
                else toast.error(result.error);
              })
            }
          >
            <Trash2 aria-hidden strokeWidth={1.5} className="size-4" />
            <span className="sr-only">Delete lead {who}</span>
          </ConfirmButton>
        </div>
      </div>

      {(line || product || lead.interests.length > 0) && (
        <div className="bg-bg flex flex-col gap-1.5 rounded-md px-3 py-2.5">
          {line && (
            <p
              className={cn(
                "text-sm font-medium",
                lead.status === "lost"
                  ? "text-danger"
                  : (lead.status === "hot" || lead.status === "follow_up") && overdue
                    ? "text-sale"
                    : "text-ink",
              )}
            >
              {line}
              {overdue && (lead.status === "hot" || lead.status === "follow_up") && " (overdue)"}
            </p>
          )}
          {product && <p className="text-small text-ink-soft truncate">Product: {product}</p>}
          {lead.interests.length > 0 && (
            <p className="text-small text-muted">
              {lead.interests.map((i) => optionLabel(LEAD_INTERESTS, i)).join(" · ")}
            </p>
          )}
        </div>
      )}

      {(lead.phone || lead.note) && (
        <div className="flex flex-wrap items-center gap-2">
          {lead.phone && (
            <>
              <a href={`tel:${intlPhone(lead.phone)}`} className={cn(PILL, OUTLINE, "h-9 px-3")}>
                <Phone aria-hidden strokeWidth={1.5} className="size-4" />
                {lead.phone}
              </a>
              <a
                href={`https://wa.me/${intlPhone(lead.phone).slice(1)}`}
                target="_blank"
                rel="noreferrer"
                className={cn(PILL, "bg-whatsapp-dark hover:bg-ink h-9 px-3 text-white")}
              >
                <MessageCircle aria-hidden strokeWidth={1.5} className="size-4" />
                WhatsApp<span className="sr-only"> {who}</span>
              </a>
            </>
          )}
          {lead.note && (
            <p className="text-small text-muted min-w-0 flex-1 italic">“{lead.note}”</p>
          )}
        </div>
      )}
    </li>
  );
}

export function ShowroomLeadsPanel({
  date,
  today,
  dayLabel,
  leads,
  followUps,
  products,
  salesmen,
}: {
  date: string;
  today: string;
  dayLabel: string;
  leads: LeadItem[];
  followUps: LeadItem[];
  products: { id: number; label: string }[];
  salesmen: string[];
}) {
  const sheetRef = useRef<HTMLDialogElement>(null);
  // null: closed; "new": adding; a lead: editing it. The key remounts the form per opening.
  const [editing, setEditing] = useState<{ lead: LeadItem | null; n: number } | null>(null);
  const open = (lead: LeadItem | null) => {
    setEditing((prev) => ({ lead, n: (prev?.n ?? 0) + 1 }));
    sheetRef.current?.showModal();
  };
  const close = () => {
    sheetRef.current?.close();
  };
  const people = leads.reduce((n, l) => n + l.visitors, 0);
  const won = leads.filter((l) => l.status === "sold" || l.status === "advance").length;

  return (
    <>
      <AdminPanel
        title="Leads"
        hint={
          leads.length === 0
            ? dayLabel
            : `${dayLabel} · ${leads.length} ${leads.length === 1 ? "lead" : "leads"}, ${people} ${people === 1 ? "person" : "people"}, ${won} won`
        }
        action={
          <button
            type="button"
            onClick={() => open(null)}
            className={cn(PILL, "bg-ink text-bg hover:bg-ink-soft max-sm:size-10 max-sm:px-0")}
          >
            <Plus aria-hidden strokeWidth={1.75} className="size-4" />
            <span className="max-sm:sr-only">Add lead</span>
            <span className="sr-only"> for {dayLabel}</span>
          </button>
        }
      >
        {leads.length === 0 ? (
          <div className="bg-bg flex flex-col items-center gap-2 rounded-lg px-4 py-8 text-center">
            <p className="text-ink font-medium">No leads logged for this day.</p>
            <p className="text-small text-muted max-w-md">
              Log who walked in, what they came for and what happened. Each lead adds its visitors
              to the salesman&apos;s count.
            </p>
          </div>
        ) : (
          <ul className="grid gap-3 xl:grid-cols-2" aria-label={`Leads on ${dayLabel}`}>
            {leads.map((lead) => (
              <LeadCard key={lead.id} lead={lead} today={today} onEdit={() => open(lead)} />
            ))}
          </ul>
        )}
      </AdminPanel>

      <AdminPanel
        title="Follow-ups due"
        hint={
          followUps.length === 0
            ? "Hot and Follow-up leads show here on their call-back date"
            : `${followUps.length} to call back today or overdue`
        }
        action={
          <CalendarClock aria-hidden strokeWidth={1.5} className="text-gold-dark mt-1 size-5" />
        }
      >
        {followUps.length === 0 ? (
          <p className="text-muted">Nobody to call back today.</p>
        ) : (
          <ul className="grid gap-3 xl:grid-cols-2" aria-label="Follow-ups due">
            {followUps.map((lead) => (
              <LeadCard key={lead.id} lead={lead} today={today} showDay onEdit={() => open(lead)} />
            ))}
          </ul>
        )}
      </AdminPanel>

      <dialog
        ref={sheetRef}
        aria-label={editing?.lead ? "Edit lead" : "Add a lead"}
        onClose={() => setEditing(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        className="sheet bg-surface backdrop:bg-ink/40 shadow-float m-0 ml-auto h-dvh max-h-none w-[min(42rem,100vw)] max-w-none p-0"
      >
        {editing && (
          <ShowroomLeadForm
            key={editing.n}
            date={editing.lead?.day ?? date}
            today={today}
            dayLabel={
              editing.lead ? `Visited ${shortDay(editing.lead.day, today)}` : `For ${dayLabel}`
            }
            lead={editing.lead}
            products={products}
            salesmen={salesmen}
            onDone={close}
          />
        )}
      </dialog>
    </>
  );
}
