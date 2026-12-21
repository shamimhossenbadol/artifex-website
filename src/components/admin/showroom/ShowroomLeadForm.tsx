"use client";
// Log or edit one customer (ADR-116): pick the salesman (or type a new name), pick the lead
// status, answer the one question that status asks, save. Taps only, except a new name and a
// Sold customer's details.
//   Sold → customer (name, mobile, price, any advance) and products bought (ADR-144..146)
//   Advance paid → amount, and an optional invoice number (free text, ADR-146)
//   Hot, Just browsing → came for · Follow-up → waiting for · Lost → why, and came for.
// The server validates with the same schema as the app API; its messages show under each question.
import { Banknote, HandCoins, ReceiptText, Smartphone, UserRound, X } from "lucide-react";
import { useId, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { WithIcon } from "@/components/ui/WithIcon";
import { normalizeSalesman } from "@/lib/showroom";
import {
  LEAD_INTERESTS,
  LEAD_STATUSES,
  LOST_REASONS,
  WAITING_FOR,
  asks,
  type LeadData,
  type LeadInterest,
  type LeadStatus,
  MAX_INVOICE_NUMBER,
} from "@/lib/showroom-leads";
import { cn } from "@/lib/utils";
import { saveLeadAction } from "@/server/actions/showroom-lead.actions";
import { useToast } from "../Toaster";
import { LEAD_STATUS_TONE } from "./lead-ui";

/** A stored lead, for editing. */
export type LeadFormValue = LeadData & { id: number };

const sameName = (a: string, b: string) =>
  normalizeSalesman(a).key !== "" && normalizeSalesman(a).key === normalizeSalesman(b).key;

function Chip({
  pressed,
  onClick,
  children,
  tone,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
  /** Status colours when pressed. */
  tone?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "focus-visible:focus-ring inline-flex min-h-11 items-center justify-center rounded-full border px-4 text-sm font-medium transition-colors duration-200",
        pressed
          ? (tone ?? "border-ink bg-ink text-bg") + " ring-ink border-transparent ring-1"
          : "border-line bg-surface text-ink-soft hover:border-ink hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function Question({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-2.5">
      <p id={id} className="text-ink text-sm font-semibold">
        {label}
      </p>
      <div className="flex flex-wrap gap-2">{children}</div>
      {error && (
        <p role="alert" className="text-small text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function ShowroomLeadForm({
  date,
  dayLabel,
  lead,
  salesmen,
  onDone,
}: {
  date: string;
  dayLabel: string;
  lead: LeadFormValue | null;
  salesmen: string[];
  onDone: () => void;
}) {
  const toast = useToast();
  const newNameId = useId();
  const [pending, startTransition] = useTransition();
  const [salesman, setSalesman] = useState(lead?.salesman ?? "");
  const [status, setStatus] = useState<LeadStatus | null>(lead?.status ?? null);
  const [interests, setInterests] = useState<LeadInterest[]>(lead?.interests ?? []);
  const [waitingFor, setWaitingFor] = useState(lead?.waitingFor ?? "");
  const [lostReason, setLostReason] = useState(lead?.lostReason ?? "");
  const [customerName, setCustomerName] = useState(lead?.customerName ?? "");
  const [customerPhone, setCustomerPhone] = useState(lead?.customerPhone ?? "");
  const [soldPrice, setSoldPrice] = useState(lead?.soldPrice ? String(lead.soldPrice) : "");
  const [advanceAmount, setAdvanceAmount] = useState(
    lead?.advanceAmount ? String(lead.advanceAmount) : "",
  );
  const [invoiceNumber, setInvoiceNumber] = useState(lead?.invoiceNumber ?? "");
  const customerId = useId();
  const advanceId = useId();
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const err = (key: string) => errors[key]?.[0];

  const known = salesmen.find((n) => sameName(n, salesman));
  // The typed box holds only a name that isn't one of the chips.
  const typed = known ? "" : salesman;
  const toggleInterest = (value: LeadInterest) =>
    setInterests((prev) =>
      prev.includes(value) ? prev.filter((i) => i !== value) : [...prev, value],
    );

  const submit = () => {
    setFormError(null);
    startTransition(async () => {
      const result = await saveLeadAction({
        id: lead?.id,
        date,
        lead: {
          salesman,
          status,
          interests,
          waitingFor,
          lostReason,
          customerName,
          customerPhone,
          soldPrice,
          advanceAmount,
          invoiceNumber,
        },
      });
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setFormError(result.error);
        return;
      }
      toast.success(lead ? "Customer updated." : `Customer logged for ${salesman.trim()}.`);
      onDone();
    });
  };

  return (
    <form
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
            {lead ? "Edit customer" : "Log a customer"}
          </h2>
          <p className="text-small text-muted">{dayLabel}</p>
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

      <div className="flex min-h-0 flex-1 flex-col gap-7 overflow-y-auto px-5 py-6 sm:px-6">
        <div className="flex flex-col gap-2.5">
          <Question label="Salesman" error={err("salesman")}>
            {salesmen.map((name) => (
              <Chip key={name} pressed={known === name} onClick={() => setSalesman(name)}>
                {name}
              </Chip>
            ))}
          </Question>
          <label htmlFor={newNameId} className="text-small text-muted mt-1">
            {salesmen.length > 0 ? "Not in the list? Type the name" : "Type the salesman's name"}
          </label>
          <Input
            id={newNameId}
            value={typed}
            onChange={(e) => setSalesman(e.target.value)}
            maxLength={60}
            autoComplete="off"
            placeholder="New salesman"
            className="max-w-xs"
          />
        </div>

        <Question label="Lead status" error={err("status")}>
          {LEAD_STATUSES.map((o) => (
            <Chip
              key={o.value}
              pressed={status === o.value}
              tone={LEAD_STATUS_TONE[o.value]}
              onClick={() => setStatus(o.value)}
            >
              {o.label}
            </Chip>
          ))}
        </Question>

        {status && asks(status, "customer") && (
          // Compact: the hint is each field's placeholder; the label is for screen readers.
          <div role="group" aria-labelledby={customerId} className="flex flex-col gap-2.5">
            <p id={customerId} className="text-ink text-sm font-semibold">
              Customer
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <WithIcon icon={UserRound} className="col-span-2">
                <Input
                  aria-label="Customer name"
                  placeholder="Customer name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  maxLength={80}
                  autoComplete="off"
                  aria-invalid={err("customerName") ? true : undefined}
                  className="pl-10"
                />
              </WithIcon>
              <WithIcon icon={Smartphone} className="col-span-2">
                <Input
                  aria-label="Mobile number"
                  placeholder="01XXXXXXXXX"
                  type="tel"
                  inputMode="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  maxLength={20}
                  autoComplete="off"
                  aria-invalid={err("customerPhone") ? true : undefined}
                  className="pl-10 tabular-nums"
                />
              </WithIcon>
              <WithIcon icon={Banknote}>
                <Input
                  aria-label="Amount (৳)"
                  placeholder="Amount ৳"
                  inputMode="numeric"
                  value={soldPrice}
                  onChange={(e) => setSoldPrice(e.target.value.replace(/[^\d]/g, ""))}
                  maxLength={9}
                  autoComplete="off"
                  aria-invalid={err("soldPrice") ? true : undefined}
                  className="pl-10 tabular-nums"
                />
              </WithIcon>
              <WithIcon icon={HandCoins}>
                <Input
                  aria-label="Advance (৳)"
                  placeholder="Advance ৳"
                  inputMode="numeric"
                  value={advanceAmount}
                  onChange={(e) => setAdvanceAmount(e.target.value.replace(/[^\d]/g, ""))}
                  maxLength={9}
                  autoComplete="off"
                  aria-invalid={err("advanceAmount") ? true : undefined}
                  className="pl-10 tabular-nums"
                />
              </WithIcon>
            </div>
            {(["customerName", "customerPhone", "soldPrice", "advanceAmount"] as const).map(
              (key) =>
                err(key) && (
                  <p key={key} role="alert" className="text-small text-danger">
                    {err(key)}
                  </p>
                ),
            )}
          </div>
        )}

        {status && asks(status, "advance") && (
          <div role="group" aria-labelledby={advanceId} className="flex flex-col gap-2.5">
            <p id={advanceId} className="text-ink text-sm font-semibold">
              Advance
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <WithIcon icon={HandCoins}>
                <Input
                  aria-label="Advance amount (৳)"
                  placeholder="Amount ৳"
                  inputMode="numeric"
                  value={advanceAmount}
                  onChange={(e) => setAdvanceAmount(e.target.value.replace(/[^\d]/g, ""))}
                  maxLength={9}
                  autoComplete="off"
                  aria-invalid={err("advanceAmount") ? true : undefined}
                  className="pl-10 tabular-nums"
                />
              </WithIcon>
              <WithIcon icon={ReceiptText}>
                <Input
                  aria-label="Invoice number (optional)"
                  placeholder="Invoice no."
                  value={invoiceNumber}
                  inputMode="numeric"
                  onChange={(e) => setInvoiceNumber(e.target.value.replace(/[^\d]/g, ""))}
                  maxLength={MAX_INVOICE_NUMBER}
                  autoComplete="off"
                  aria-invalid={err("invoiceNumber") ? true : undefined}
                  className="pl-10 tabular-nums"
                />
              </WithIcon>
            </div>
            {(["advanceAmount", "invoiceNumber"] as const).map(
              (key) =>
                err(key) && (
                  <p key={key} role="alert" className="text-small text-danger">
                    {err(key)}
                  </p>
                ),
            )}
          </div>
        )}

        {status && asks(status, "lostReason") && (
          <Question label="Why was the sale lost?" error={err("lostReason")}>
            {LOST_REASONS.map((o) => (
              <Chip
                key={o.value}
                pressed={lostReason === o.value}
                onClick={() => setLostReason(o.value)}
              >
                {o.label}
              </Chip>
            ))}
          </Question>
        )}

        {status && asks(status, "waitingFor") && (
          <Question label="What are they waiting for?" error={err("waitingFor")}>
            {WAITING_FOR.map((o) => (
              <Chip
                key={o.value}
                pressed={waitingFor === o.value}
                onClick={() => setWaitingFor(o.value)}
              >
                {o.label}
              </Chip>
            ))}
          </Question>
        )}

        {status && asks(status, "interests") && (
          <Question
            label={status === "sold" ? "What did they buy?" : "What did they come for?"}
            error={err("interests")}
          >
            {LEAD_INTERESTS.map((o) => (
              <Chip
                key={o.value}
                pressed={interests.includes(o.value)}
                onClick={() => toggleInterest(o.value)}
              >
                {o.label}
              </Chip>
            ))}
          </Question>
        )}
      </div>

      <footer className="border-line bg-surface flex flex-wrap items-center justify-end gap-3 border-t px-5 py-4 sm:px-6">
        {formError && (
          <p role="alert" className="text-small text-danger mr-auto">
            {formError}
          </p>
        )}
        <Button type="submit" disabled={pending} className="max-sm:w-full">
          {pending ? "Saving…" : "Submit"}
        </Button>
      </footer>
    </form>
  );
}
