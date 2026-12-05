"use client";
// Salesmen and their phones (ADR-116). Add a salesman, then "Connect a phone": a one-time 6-digit
// code (15 minutes) the salesman types in the lead app at /lead. Each connected phone is listed
// and can be removed on its own (it stops working at once); removing a salesman disconnects all
// their phones and keeps their leads. ADR-117: a compact grid of salesman cards, phones as chips. ADR-119: the add form sits in the
// panel header.
import { Plus, Smartphone, Trash2, UserRound, X } from "lucide-react";
import { useState, useTransition } from "react";
import { cn } from "@/lib/utils";
import {
  addSalesmanAction,
  connectPhoneAction,
  removePhoneAction,
  removeSalesmanAction,
} from "@/server/actions/showroom-device.actions";
import { AdminPanel } from "../AdminPageHeader";
import { ConfirmButton } from "../ConfirmButton";
import { useToast } from "../Toaster";

export type PhoneSalesman = {
  id: number;
  name: string;
  phones: { id: number; label: string; connected: string; lastUsed: string | null }[];
};

const ICON_BUTTON =
  "border-line bg-surface text-ink-soft hover:border-danger/40 hover:text-danger focus-visible:focus-ring inline-flex size-8 shrink-0 items-center justify-center rounded-full border px-0 transition-colors duration-200";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return (
    (parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")
  ).toUpperCase();
}

function Code({ code, expires, onClose }: { code: string; expires: string; onClose: () => void }) {
  return (
    <div className="bg-bg border-gold/40 relative mt-3 rounded-md border px-3 py-2.5" role="status">
      <button
        type="button"
        onClick={onClose}
        className="text-muted hover:text-ink focus-visible:focus-ring absolute top-1.5 right-1.5 inline-flex size-7 items-center justify-center rounded-full"
      >
        <X aria-hidden strokeWidth={1.5} className="size-4" />
        <span className="sr-only">Hide the code</span>
      </button>
      <p className="text-ink text-h3 font-mono font-semibold tracking-[0.25em] tabular-nums">
        {code.slice(0, 3)} {code.slice(3)}
      </p>
      <p className="text-small text-ink-soft mt-1 pr-6">
        Type it at <strong>artifexfurniturebd.com/lead</strong>. Works once, until {expires}.
      </p>
    </div>
  );
}

function SalesmanCard({ salesman }: { salesman: PhoneSalesman }) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [code, setCode] = useState<{ code: string; expires: string } | null>(null);
  const count = salesman.phones.length;

  const connect = () =>
    startTransition(async () => {
      const result = await connectPhoneAction(salesman.id);
      if (!result.ok || !result.data) {
        toast.error(result.ok ? "Couldn't make a code." : result.error);
        return;
      }
      setCode({
        code: result.data.code,
        expires: new Date(result.data.expiresAt).toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          timeZone: "Asia/Dhaka",
        }),
      });
    });

  return (
    <li
      className={cn(
        "border-line bg-surface rounded-lg border p-3 transition-opacity duration-200",
        pending && "opacity-70",
      )}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="bg-gold/15 text-gold-dark inline-flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
        >
          {initials(salesman.name) || <UserRound strokeWidth={1.5} className="size-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-ink truncate text-sm font-semibold">{salesman.name}</p>
          <p className="text-small text-muted flex items-center gap-1.5">
            <span
              aria-hidden
              className={cn("size-1.5 rounded-full", count > 0 ? "bg-success" : "bg-line")}
            />
            {count === 0 ? "No phone" : `${count} ${count === 1 ? "phone" : "phones"}`}
          </p>
        </div>
        <button
          type="button"
          onClick={connect}
          aria-label={`Connect a phone for ${salesman.name}`}
          disabled={pending}
          className="border-line text-ink hover:border-gold hover:bg-bg focus-visible:focus-ring inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors duration-200 disabled:opacity-60"
        >
          <Plus aria-hidden strokeWidth={1.75} className="size-3.5" />
          Phone
        </button>
        <ConfirmButton
          variant="secondary"
          className={ICON_BUTTON}
          title={`Remove ${salesman.name}?`}
          description={
            <>
              {salesman.name} leaves the list and their phones stop working. The customers they
              logged stay in the reports.
            </>
          }
          confirmLabel="Remove"
          disabled={pending}
          onConfirm={() =>
            startTransition(async () => {
              const result = await removeSalesmanAction(salesman.id);
              if (result.ok) toast.success(`${salesman.name} removed.`);
              else toast.error(result.error);
            })
          }
        >
          <Trash2 aria-hidden strokeWidth={1.5} className="size-3.5" />
          <span className="sr-only">Remove {salesman.name}</span>
        </ConfirmButton>
      </div>

      {code && <Code code={code.code} expires={code.expires} onClose={() => setCode(null)} />}

      {count > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={`${salesman.name}'s phones`}>
          {salesman.phones.map((p) => (
            <li
              key={p.id}
              title={`Connected ${p.connected}${p.lastUsed ? ` · last used ${p.lastUsed}` : ""}`}
              className="bg-bg text-ink-soft inline-flex h-7 items-center gap-1.5 rounded-full pr-1 pl-2.5 text-xs"
            >
              <Smartphone aria-hidden strokeWidth={1.5} className="text-muted size-3.5" />
              <span className="text-ink font-medium">{p.label}</span>
              <span className="text-muted">{p.lastUsed ? `used ${p.lastUsed}` : p.connected}</span>
              <ConfirmButton
                variant="secondary"
                className="text-muted hover:text-danger focus-visible:focus-ring inline-flex size-5 shrink-0 items-center justify-center rounded-full border-0 bg-transparent px-0 transition-colors duration-200"
                title="Remove this phone?"
                description={
                  <>
                    {salesman.name}&apos;s {p.label.toLowerCase()} stops working at once. Connect it
                    again with a new code.
                  </>
                }
                confirmLabel="Remove"
                onConfirm={() =>
                  startTransition(async () => {
                    const result = await removePhoneAction(p.id);
                    if (result.ok) toast.success("Phone removed.");
                    else toast.error(result.error);
                  })
                }
              >
                <X aria-hidden strokeWidth={1.75} className="size-3" />
                <span className="sr-only">
                  Remove {salesman.name}&apos;s {p.label}
                </span>
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function ShowroomPhonesPanel({ salesmen }: { salesmen: PhoneSalesman[] }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const add = () =>
    startTransition(async () => {
      const result = await addSalesmanAction(name);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(null);
      setName("");
      toast.success(`${result.data?.name ?? "Salesman"} added. Connect their phone next.`);
    });

  return (
    <AdminPanel
      title="Salesmen & phones"
      hint="Only connected phones can log customers from the app"
      action={
        <form
          className="w-full sm:w-72"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          {/* One pill: the name field with its add button inside (ADR-119). */}
          <div
            className={cn(
              "bg-surface focus-within:border-ink flex h-10 items-center rounded-full border pr-1 pl-4 transition-colors duration-200",
              error ? "border-danger" : "border-line",
            )}
          >
            <label htmlFor="new-salesman" className="sr-only">
              New salesman&apos;s name
            </label>
            <input
              id="new-salesman"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder="New salesman's name"
              maxLength={60}
              autoComplete="off"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "new-salesman-error" : undefined}
              className="text-ink placeholder:text-muted min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
            <button
              type="submit"
              disabled={pending || name.trim() === ""}
              aria-label="Add salesman"
              className="bg-ink text-bg focus-visible:focus-ring inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-medium transition-opacity duration-200 disabled:opacity-35"
            >
              <Plus aria-hidden strokeWidth={2} className="size-4" />
              Add
            </button>
          </div>
          {error && (
            <p id="new-salesman-error" role="alert" className="text-small text-danger mt-1 pl-4">
              {error}
            </p>
          )}
        </form>
      }
    >
      {salesmen.length === 0 ? (
        <p className="text-muted">
          No salesmen yet. Add one, then connect their phone with a code.
        </p>
      ) : (
        <ul className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {salesmen.map((s) => (
            <SalesmanCard key={s.id} salesman={s} />
          ))}
        </ul>
      )}
    </AdminPanel>
  );
}
