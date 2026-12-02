"use client";
// Reopen a saved invoice (ADR-094 to ADR-096). The centre of the invoice maker's header is a row
// of seven small dots; only the 4th is a button. It opens a wide search bar with no heading: type
// an invoice number, customer name or phone, press Find, and the latest match loads straight into
// the form (no list or preview), so only people who know about it can reopen invoices.
import { Search } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import type { InvoiceDraft } from "@/lib/invoice";
import { cn } from "@/lib/utils";
import { findSavedInvoiceAction } from "@/server/actions/invoice.actions";

/** Seven dots growing towards the centre, 2-3-4-5-4-3-2 (4 to 10 px; ADR-097). */
const DOT_SIZES = ["size-1", "size-1.5", "size-2", "size-2.5", "size-2", "size-1.5", "size-1"];
/** The dot that opens the search (1-based): the largest, in the centre. */
const SECRET_DOT = 4;

export function SavedInvoices({ onOpen }: { onOpen: (id: number, draft: InvoiceDraft) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const close = () => dialogRef.current?.close();

  return (
    <>
      {/* Seven dots; the 4th is the button. All look the same, and its hit area is padded with a
          pseudo-element so it stays easy to tap. */}
      <div className="flex items-center gap-2.5">
        {DOT_SIZES.map((size, i) =>
          i + 1 === SECRET_DOT ? (
            <button
              key={i}
              type="button"
              aria-label="Saved invoices"
              data-saved-invoices
              onClick={() => {
                setQuery("");
                setError("");
                dialogRef.current?.showModal();
                inputRef.current?.focus();
              }}
              className={cn(
                "bg-line focus-visible:focus-ring relative shrink-0 rounded-full before:absolute before:-inset-2.5 before:content-['']",
                size,
              )}
            />
          ) : (
            <span key={i} aria-hidden className={cn("bg-line shrink-0 rounded-full", size)} />
          ),
        )}
      </div>

      {/* No heading: just the search bar. Esc or a click outside closes it. */}
      <dialog
        ref={dialogRef}
        aria-label="Find a saved invoice"
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        className="backdrop:bg-ink/40 mx-auto mt-[18vh] w-[min(40rem,calc(100vw-2rem))] bg-transparent p-0 backdrop:backdrop-blur-[2px]"
      >
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            const term = query.trim();
            if (!term) {
              setError("Type an invoice number, name or phone.");
              inputRef.current?.focus();
              return;
            }
            startTransition(async () => {
              const result = await findSavedInvoiceAction(term);
              if (!result.ok || !result.data) {
                setError(result.ok ? "That invoice can't be opened." : result.error);
                return;
              }
              onOpen(result.data.id, result.data.draft);
              close();
            });
          }}
        >
          <div
            className={cn(
              "bg-surface shadow-card flex items-center gap-2 rounded-full border p-1.5 pl-5 transition-colors duration-200",
              // No focus border or glow on the bar (ADR-097): the caret shows where to type.
              error ? "border-danger" : "border-line",
            )}
          >
            <Search aria-hidden strokeWidth={1.5} className="text-muted size-5 shrink-0" />
            <label className="min-w-0 flex-1">
              <span className="sr-only">Invoice number, customer name or phone</span>
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setError("");
                }}
                maxLength={80}
                placeholder="Invoice no., name or phone"
                autoComplete="off"
                enterKeyHint="search"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                data-bare-field
                className="text-body text-ink placeholder:text-muted h-11 w-full bg-transparent outline-none focus-visible:outline-none"
              />
            </label>
            <Button type="submit" disabled={pending} className="shrink-0 rounded-full px-6">
              {pending ? "Finding…" : "Find"}
            </Button>
          </div>
          <div id={errorId} role="alert" className="mt-3 flex min-h-8 justify-center">
            {error && (
              <p className="bg-surface text-small text-danger shadow-card rounded-full px-4 py-1.5 font-medium">
                {error}
              </p>
            )}
          </div>
        </form>
      </dialog>
    </>
  );
}
