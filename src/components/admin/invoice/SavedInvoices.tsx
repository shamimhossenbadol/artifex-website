"use client";
// Saved invoices (ADR-094): opened from a blank, unlabelled area in the corner of the invoice
// maker's header, so only people who know it's there find it. It lists the latest saved invoices
// and quotations (search by name, phone or number) and reopens one in the form.
import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Input } from "@/components/ui/Input";
import { formatAmount, type InvoiceDraft } from "@/lib/invoice";
import { cn } from "@/lib/utils";
import { listSavedInvoicesAction, loadInvoiceAction } from "@/server/actions/invoice.actions";
import type { SavedInvoiceRow } from "@/server/services/invoice.service";
import { useToast } from "../Toaster";

export function SavedInvoices({ onOpen }: { onOpen: (id: number, draft: InvoiceDraft) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<SavedInvoiceRow[] | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  // Search as the admin types (a short pause first), only while the dialog is open.
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      startTransition(async () => {
        const result = await listSavedInvoicesAction(search);
        if (result.ok) setRows(result.data ?? []);
        else toast.error(result.error);
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [open, search, toast]);

  function reopen(id: number) {
    startTransition(async () => {
      const result = await loadInvoiceAction(id);
      if (!result.ok || !result.data) {
        toast.error(result.ok ? "That invoice can't be opened." : result.error);
        return;
      }
      onOpen(id, result.data);
      dialogRef.current?.close();
    });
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
          dialogRef.current?.showModal();
          setOpen(true);
        }}
        className="focus-visible:focus-ring size-11 shrink-0 rounded-md"
      />
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialogRef.current?.close();
        }}
        className="bg-surface backdrop:bg-ink/40 m-auto hidden max-h-[min(40rem,calc(100dvh-2rem))] w-[min(40rem,calc(100vw-2rem))] flex-col rounded-[0.875rem] p-0 open:flex"
      >
        <div className="border-line flex items-center justify-between gap-3 border-b px-5 py-4">
          <h2 id={titleId} className="text-ink text-[15px] font-semibold tracking-tight">
            Saved invoices
          </h2>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="text-ink-soft hover:text-ink hover:bg-sand inline-flex size-11 items-center justify-center rounded-md"
          >
            <X aria-hidden strokeWidth={1.5} className="size-5" />
            <span className="sr-only">Close</span>
          </button>
        </div>
        <div className="px-5 pt-4">
          <label>
            <span className="sr-only">Search by name, phone or number</span>
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, phone or number"
              maxLength={60}
              autoComplete="off"
            />
          </label>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3" aria-busy={pending}>
          {rows === null ? (
            <p className="text-small text-muted px-2 py-6 text-center">Loading…</p>
          ) : rows.length === 0 ? (
            <p className="text-small text-muted px-2 py-6 text-center">
              {search.trim() ? "Nothing matches that search." : "No saved invoices yet."}
            </p>
          ) : (
            <ul className="divide-line flex flex-col divide-y">
              {rows.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => reopen(row.id)}
                    className="hover:bg-bg focus-visible:focus-ring flex w-full items-center gap-4 rounded-lg px-2 py-3 text-left transition-colors duration-200 disabled:cursor-wait"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="text-ink block truncate font-semibold tracking-tight">
                        {row.customerName}
                      </span>
                      <span className="text-small text-muted block truncate tabular-nums">
                        {[
                          row.kind === "quotation" ? "Quotation" : "Invoice",
                          row.number && `No. ${row.number}`,
                          row.date,
                          row.customerPhone,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "text-small shrink-0 text-right font-medium tabular-nums",
                        row.due > 0 ? "text-ink" : "text-muted",
                      )}
                    >
                      Due ৳ {formatAmount(row.due)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </dialog>
    </>
  );
}
