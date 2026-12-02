"use client";
// Reopen a saved invoice (ADR-094, ADR-095): a blank, unlabelled area in the centre of the
// invoice maker's header opens a small box that takes an invoice number and loads that invoice
// straight into the form. No list or preview, so only people who know a number can reopen one.
import { ArrowRight, X } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { invoiceNumberInput, type InvoiceDraft } from "@/lib/invoice";
import { loadInvoiceByNumberAction } from "@/server/actions/invoice.actions";

export function SavedInvoices({ onOpen }: { onOpen: (id: number, draft: InvoiceDraft) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const errorId = useId();
  const [number, setNumber] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function close() {
    dialogRef.current?.close();
  }

  return (
    <>
      {/* Deliberately blank: no icon or text. The accessible name keeps it usable by keyboard and
          screen reader for the people who know about it. */}
      <button
        type="button"
        aria-label="Saved invoices"
        data-saved-invoices
        onClick={() => {
          setNumber("");
          setError("");
          dialogRef.current?.showModal();
        }}
        className="focus-visible:focus-ring size-11 shrink-0 rounded-md"
      />
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        className="bg-surface backdrop:bg-ink/40 shadow-card m-auto w-[min(21rem,calc(100vw-2rem))] rounded-[0.875rem] p-0"
      >
        <form
          className="flex flex-col gap-4 p-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!number) {
              setError("Enter the invoice number.");
              return;
            }
            startTransition(async () => {
              const result = await loadInvoiceByNumberAction(number);
              if (!result.ok || !result.data) {
                setError(result.ok ? "That invoice can't be opened." : result.error);
                return;
              }
              onOpen(result.data.id, result.data.draft);
              close();
            });
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id={titleId} className="text-ink text-[15px] font-semibold tracking-tight">
              Open invoice
            </h2>
            <button
              type="button"
              onClick={close}
              className="text-ink-soft hover:text-ink hover:bg-sand -mr-2 inline-flex size-9 items-center justify-center rounded-md"
            >
              <X aria-hidden strokeWidth={1.5} className="size-4" />
              <span className="sr-only">Close</span>
            </button>
          </div>
          <div className="flex gap-2">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Invoice number</span>
              <Input
                autoFocus
                inputMode="numeric"
                value={number}
                onChange={(e) => {
                  setNumber(invoiceNumberInput(e.target.value));
                  setError("");
                }}
                maxLength={6}
                placeholder="Invoice no."
                autoComplete="off"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                className="text-center tracking-[0.2em] tabular-nums"
              />
            </label>
            <Button type="submit" disabled={pending} aria-label="Open">
              <ArrowRight aria-hidden strokeWidth={1.5} className="size-4" />
            </Button>
          </div>
          {error && (
            <p id={errorId} role="alert" className="text-small text-danger -mt-2">
              {error}
            </p>
          )}
        </form>
      </dialog>
    </>
  );
}
