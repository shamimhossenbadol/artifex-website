"use client";
// The salesmen's lead app (ADR-116; docs/features/showroom-leads.md): one page added to the
// phone's home screen. First use: the salesman types the one-time 6-digit code the owner made in
// the admin; the server answers with this phone's own token and the salesman's name, both kept
// on the phone. After that each customer is the lead status, the one question it asks, and
// Submit; the name is the phone's. Leads are queued on the phone and sent with a UUID, so a lost
// connection only delays them, never loses or doubles them. If the owner removes the phone, the
// next request answers 401 and the app asks for a new code. The QR button opens the Google review
// screen for the customer (ADR-117); the gift button
// the one-time website review link that earns a coupon (ADR-125). ADR-118: mobile-first premium look; Submit appears only once
// every question is answered. ADR-121..123: a fixed status pill on the header card's bottom edge
// rests on "Ready for the next customer", shows "Sending data to server" while a request runs,
// and only a failure gets its own message.
import {
  ArrowRight,
  Banknote,
  Check,
  CloudOff,
  HandCoins,
  LoaderCircle,
  ReceiptText,
  Smartphone,
  UserRound,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { LEAD_STATUS_BAR, LEAD_STATUS_TONE } from "@/components/admin/showroom/lead-ui";
import { WithIcon } from "@/components/ui/WithIcon";
import {
  BD_MOBILE,
  LEAD_INTERESTS,
  LEAD_STATUSES,
  LOST_REASONS,
  MAX_INVOICE_NUMBER,
  MAX_SOLD_PRICE,
  WAITING_FOR,
  asks,
  normalizeMobile,
  type LeadInterest,
  type LeadStatus,
} from "@/lib/showroom-leads";
import { cn } from "@/lib/utils";
import { InviteButton } from "./InviteScreen";
import { ReviewButton } from "./ReviewScreen";

const API = "/api/showroom/leads";
const STORE = {
  token: "artifex-lead:token",
  name: "artifex-lead:salesman",
  queue: "artifex-lead:queue",
  count: "artifex-lead:count",
} as const;
/** How long a failed send stays in the pill (ms). */
const NOTICE_MS = 3000;
const SENDING_TEXT = "Sending data to server";
/** A Sold customer's text field: the hint is its placeholder (no label above, ADR-145). */
const FIELD =
  "border-line bg-surface text-ink placeholder:text-muted focus-visible:focus-ring h-12 w-full min-w-0 rounded-2xl border px-4 text-base";

/**
 * The status pill (ADR-123): ready → "Sending data to server" while a request runs → back to
 * ready on success; only a failure gets its own message, for a few seconds.
 */
type Notice = { id: number; kind: "sending" | "failed" };

type Lead = {
  clientId: string;
  status: LeadStatus;
  interests: LeadInterest[];
  waitingFor: string | null;
  lostReason: string | null;
  /** Sold only (ADR-144). */
  customerName: string | null;
  customerPhone: string | null;
  soldPrice: number | null;
  /** ADR-146. */
  advanceAmount?: number | null;
  invoiceNumber?: string | null;
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}
const write = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));

/** Today in Dhaka, for the "today" counter. */
const dhakaDay = () => new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 10);

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "";
  return ((parts[0]?.[0] ?? "") + last).toUpperCase();
}

/** An answer chip for the follow-up questions. */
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
        "focus-visible:focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-[15px] font-medium transition-all duration-150 active:scale-[0.97]",
        pressed
          ? "border-espresso bg-espresso text-white shadow-md shadow-black/15"
          : "border-line bg-surface text-ink-soft",
      )}
    >
      {pressed && <Check aria-hidden strokeWidth={2.25} className="text-gold -ml-1 size-4" />}
      {children}
    </button>
  );
}

function Question({
  step,
  label,
  hint,
  children,
}: {
  step: number;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="animate-rise">
      <legend className="mb-3 flex w-full items-baseline gap-2">
        <span className="text-gold-dark text-xs font-semibold tabular-nums">0{step}</span>
        <span className="text-ink text-base font-semibold">{label}</span>
        {hint && <span className="text-muted ml-auto text-xs">{hint}</span>}
      </legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function Screen({ children }: { children: ReactNode }) {
  return (
    <main className="bg-bg text-ink min-h-dvh w-full">
      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {children}
      </div>
    </main>
  );
}

/** First use: the one-time code from the owner, typed into six boxes. */
function Connect({
  removed,
  onConnected,
}: {
  removed: boolean;
  onConnected: (token: string, name: string) => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState(false);

  const connect = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/showroom/pair", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        token?: string;
        salesman?: string;
        error?: string;
      };
      if (res.ok && body.token && body.salesman) onConnected(body.token, body.salesman);
      else setError(body.error ?? "Couldn't connect. Try again.");
    } catch {
      setError("No connection. Check the internet and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <div className="my-auto flex flex-col">
        <span
          aria-hidden
          className="border-gold/50 bg-surface text-gold-dark mx-auto inline-flex size-16 items-center justify-center rounded-full border font-serif text-3xl shadow-sm"
        >
          A
        </span>
        <p className="text-eyebrow text-gold-dark mt-6 text-center">Artifex Furniture</p>
        <h1 className="text-h1 text-ink mt-2 text-center">Showroom leads</h1>
        <p className="text-ink-soft mx-auto mt-3 max-w-xs text-center text-[15px] leading-relaxed">
          {removed
            ? "This phone was disconnected. Ask the owner for a new code."
            : "Enter the 6-digit code from the owner. You only do this once on this phone."}
        </p>

        <form
          className="mt-10 flex flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length === 6 && !busy) void connect();
          }}
        >
          <label htmlFor="code" className="sr-only">
            Code
          </label>
          {/* One real input over six display boxes: paste, autofill and the number pad all work. */}
          <div className="relative">
            <div aria-hidden className="grid grid-cols-6 gap-2">
              {Array.from({ length: 6 }, (_, i) => {
                const active = focused && (i === code.length || (i === 5 && code.length === 6));
                return (
                  <span
                    key={i}
                    className={cn(
                      "bg-surface text-ink flex h-16 items-center justify-center rounded-2xl border font-mono text-2xl font-semibold tabular-nums shadow-sm transition-colors duration-150",
                      error
                        ? "border-danger"
                        : active
                          ? "border-ink ring-ink/10 ring-4"
                          : code[i]
                            ? "border-gold"
                            : "border-line",
                    )}
                  >
                    {code[i] ?? (active ? <span className="bg-ink h-7 w-px animate-pulse" /> : "")}
                  </span>
                );
              })}
            </div>
            <input
              id="code"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                setError(null);
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={7}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "code-error" : undefined}
              className="absolute inset-0 h-full w-full cursor-text opacity-0"
            />
          </div>
          <p id="code-error" role="alert" className="text-danger mt-3 min-h-5 text-center text-sm">
            {error}
          </p>
          <button
            type="submit"
            disabled={code.length !== 6 || busy}
            className="bg-espresso focus-visible:focus-ring mt-4 inline-flex h-14 items-center justify-center gap-2 rounded-full text-base font-semibold text-white shadow-xl shadow-black/15 transition-opacity duration-200 active:opacity-90 disabled:opacity-30 disabled:shadow-none"
          >
            {busy ? "Connecting…" : "Connect this phone"}
            {!busy && <ArrowRight aria-hidden strokeWidth={2} className="text-gold size-4" />}
          </button>
        </form>
      </div>
    </Screen>
  );
}

export function LeadApp() {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const [today, setToday] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const [status, setStatus] = useState<LeadStatus | null>(null);
  const [interests, setInterests] = useState<LeadInterest[]>([]);
  const [waitingFor, setWaitingFor] = useState<string | null>(null);
  const [lostReason, setLostReason] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [soldPrice, setSoldPrice] = useState("");
  const [advanceAmount, setAdvanceAmount] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  /** Customers still on the phone, for the status pill. */
  const [waiting, setWaiting] = useState(0);
  const running = useRef<Promise<number> | null>(null);

  /** The owner removed this phone: forget it and ask for a new code. */
  const disconnect = useCallback(() => {
    localStorage.removeItem(STORE.token);
    setToken(null);
    setRemoved(true);
  }, []);

  /**
   * Sends the queued leads in order; stops at the first network or server failure. Answers how
   * many are still waiting on the phone. One run at a time: a second call waits for the running
   * one, which re-reads the queue after every send, so customers added meanwhile go too.
   */
  const flush = useCallback(
    (key: string): Promise<number> => {
      if (running.current) return running.current;
      const run = (async () => {
        let list = read<Lead[]>(STORE.queue, []);
        while (list.length > 0) {
          const lead = list[0]!;
          let res: Response;
          try {
            res = await fetch(API, {
              method: "POST",
              headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
              body: JSON.stringify(lead),
            });
          } catch {
            break; // Offline: the "online" event tries again.
          }
          if (res.status === 401) {
            disconnect();
            break;
          }
          if (res.status >= 500 || res.status === 413) break;
          // Saved (201), already saved (200), or refused for good (400): off the queue.
          if (res.status === 400) setInvalid(true);
          list = read<Lead[]>(STORE.queue, []).filter((l) => l.clientId !== lead.clientId);
          write(STORE.queue, list);
          setWaiting(list.length);
        }
        setWaiting(list.length);
        return list.length;
      })();
      running.current = run;
      void run.finally(() => {
        running.current = null;
      });
      return run;
    },
    [disconnect],
  );

  /** On open: is this phone still connected, and under which name? */
  const check = useCallback(
    async (key: string) => {
      try {
        const res = await fetch(API, { headers: { authorization: `Bearer ${key}` } });
        if (res.status === 401) return disconnect();
        if (!res.ok) return;
        const body = (await res.json()) as { salesman?: unknown };
        if (typeof body.salesman === "string") {
          write(STORE.name, body.salesman);
          setName(body.salesman);
        }
      } catch {
        // Offline: keep going with what the phone knows.
      }
    },
    [disconnect],
  );

  useEffect(() => {
    const key = read<string | null>(STORE.token, null);
    const count = read<{ day: string; n: number } | null>(STORE.count, null);
    /* eslint-disable react-hooks/set-state-in-effect -- reading the phone's saved state once on open */
    setToken(key);
    setName(read<string | null>(STORE.name, null));
    setToday(count?.day === dhakaDay() ? count.n : 0);
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    if (!key) return;
    void check(key);
    const queued = read<Lead[]>(STORE.queue, []).length;
    setWaiting(queued);
    if (queued > 0) {
      const id = Date.now();
      setNotice({ id, kind: "sending" });
      void flush(key).then((left) => setNotice(left === 0 ? null : { id, kind: "failed" }));
    }
    const online = () => void flush(key);
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, [check, flush]);

  // A failure shows for a few seconds, then the pill rests on ready; "sending" stays until done.
  const noticeId = notice?.id;
  const noticeDone = notice !== null && notice.kind !== "sending";
  useEffect(() => {
    if (noticeId === undefined || !noticeDone) return;
    const drop = window.setTimeout(
      () => setNotice((n) => (n?.id === noticeId ? null : n)),
      NOTICE_MS,
    );
    return () => window.clearTimeout(drop);
  }, [noticeId, noticeDone]);

  const phoneDigits = normalizeMobile(customerPhone);
  const phoneOk = BD_MOBILE.test(phoneDigits);
  // Flag the number only once it's long enough to be finished.
  const phoneWrong = !phoneOk && phoneDigits.length >= 11;
  const price = Number(soldPrice);
  // The Sold amount is optional (ADR-148): empty or a valid price.
  const priceValid =
    soldPrice !== "" && Number.isInteger(price) && price >= 1 && price <= MAX_SOLD_PRICE;
  const priceOk = soldPrice === "" || priceValid;
  // The advance: optional on Sold (no more than the amount, if given), required on Advance paid.
  const advance = Number(advanceAmount);
  const advanceValid =
    advanceAmount !== "" && Number.isInteger(advance) && advance >= 1 && advance <= MAX_SOLD_PRICE;
  const advanceTooHigh = advanceValid && priceValid && advance > price;
  const complete =
    status !== null &&
    (!asks(status, "customer") ||
      (customerName.trim() !== "" &&
        phoneOk &&
        priceOk &&
        (advanceAmount === "" || (advanceValid && !advanceTooHigh)))) &&
    (!asks(status, "advance") || advanceValid) &&
    (!asks(status, "interests") || interests.length > 0) &&
    (!asks(status, "waitingFor") || waitingFor !== null) &&
    (!asks(status, "lostReason") || lostReason !== null);

  const submit = () => {
    if (!token || !status || !complete) return;
    const lead: Lead = {
      clientId: crypto.randomUUID(),
      status,
      interests: asks(status, "interests") ? interests : [],
      waitingFor: asks(status, "waitingFor") ? waitingFor : null,
      lostReason: asks(status, "lostReason") ? lostReason : null,
      customerName: asks(status, "customer") ? customerName.trim().replace(/\s+/g, " ") : null,
      customerPhone: asks(status, "customer") ? phoneDigits : null,
      soldPrice: asks(status, "customer") && priceValid ? price : null,
      advanceAmount:
        (asks(status, "customer") || asks(status, "advance")) && advanceValid ? advance : null,
      invoiceNumber: asks(status, "advance") ? invoiceNumber.trim() || null : null,
    };
    const list = [...read<Lead[]>(STORE.queue, []), lead];
    write(STORE.queue, list);
    setWaiting(list.length);
    const n = today + 1;
    write(STORE.count, { day: dhakaDay(), n });
    setToday(n);
    const id = Date.now();
    setNotice({ id, kind: "sending" });
    setStatus(null);
    setInterests([]);
    setWaitingFor(null);
    setLostReason(null);
    setCustomerName("");
    setCustomerPhone("");
    setSoldPrice("");
    setAdvanceAmount("");
    setInvoiceNumber("");
    setInvalid(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    void flush(token).then((left) =>
      // A newer customer's send may be showing; otherwise back to ready, or the failure.
      setNotice((n) =>
        n !== null && n.id !== id ? n : left === 0 ? null : { id, kind: "failed" },
      ),
    );
  };

  if (!ready) return <Screen>{null}</Screen>;

  if (!token) {
    return (
      <Connect
        removed={removed}
        onConnected={(key, salesman) => {
          write(STORE.token, key);
          write(STORE.name, salesman);
          setToken(key);
          setName(salesman);
          setRemoved(false);
          void flush(key);
        }}
      />
    );
  }

  let step = 1;
  return (
    <main className="bg-bg text-ink flex min-h-dvh w-full flex-col">
      {/* Salesman card: full width, flush to the top of the screen. */}
      <header className="bg-espresso relative overflow-hidden rounded-b-[1.75rem] text-white shadow-xl shadow-black/10">
        <div
          aria-hidden
          className="bg-gold/15 pointer-events-none absolute -top-20 -right-12 size-56 rounded-full blur-3xl"
        />
        <div className="relative mx-auto flex w-full max-w-lg items-center justify-between gap-4 px-5 pt-[max(1.75rem,calc(env(safe-area-inset-top)+1rem))] pb-10">
          <div className="flex min-w-0 items-center gap-3.5">
            <span
              aria-hidden
              className="border-gold/30 bg-gold/15 text-gold inline-flex size-14 shrink-0 items-center justify-center rounded-full border font-serif text-xl font-semibold"
            >
              {name ? initials(name) : "A"}
            </span>
            <div className="min-w-0">
              <p className="text-h2 truncate text-white">{name ?? "Showroom leads"}</p>
              <p className="text-espresso-muted mt-1 text-sm">
                <span className="text-gold font-semibold tabular-nums">{today}</span>{" "}
                {today === 1 ? "customer" : "customers"} today
              </p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            {token && (
              <InviteButton
                token={token}
                onDisconnected={disconnect}
                className="bg-gold/15 border-gold/30 size-12 border"
              />
            )}
            <ReviewButton className="bg-gold/15 border-gold/30 size-12 border" />
          </div>
        </div>
      </header>

      {/*
        Status pill (ADR-122, ADR-123): always shown, one fixed size, centred on the card's bottom
        edge, its content centred. Ready → sending (spinner on the right) → ready; a failure shows
        for a few seconds. While customers wait on the phone, ready says how many.
      */}
      <div className="relative z-10 -mt-5 flex justify-center px-5">
        <p
          role="status"
          className="border-line bg-surface flex h-10 w-full max-w-72 items-center justify-center gap-2 rounded-full border px-4 text-[13px] font-medium shadow-lg shadow-black/10"
        >
          {notice?.kind === "sending" ? (
            <span key="sending" className="text-ink-soft animate-settle flex items-center gap-2">
              {SENDING_TEXT}
              <LoaderCircle
                aria-hidden
                strokeWidth={2.25}
                className="text-gold-dark size-4 animate-spin"
              />
            </span>
          ) : notice?.kind === "failed" ? (
            <span key="failed" className="text-danger animate-settle flex items-center gap-2">
              <CloudOff aria-hidden strokeWidth={2} className="size-4" />
              Couldn&apos;t send · saved on the phone
            </span>
          ) : (
            <span key="ready" className="text-ink-soft animate-settle flex items-center gap-2">
              <span
                aria-hidden
                className={cn("size-2 rounded-full", waiting > 0 ? "bg-gold" : "bg-success")}
              />
              {waiting > 0 ? `Ready · ${waiting} not sent yet` : "Ready for the next customer"}
            </span>
          )}
        </p>
      </div>

      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {invalid && (
          <p role="alert" className="bg-danger/10 text-danger mt-4 rounded-xl px-4 py-3 text-sm">
            One customer couldn&apos;t be saved. Please log it again.
          </p>
        )}

        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className={cn("mt-6 flex flex-1 flex-col gap-8", complete ? "pb-28" : "pb-20")}
        >
          <fieldset>
            <legend className="mb-3 flex items-baseline gap-2">
              <span className="text-gold-dark text-xs font-semibold tabular-nums">0{step++}</span>
              <span className="text-ink text-base font-semibold">Lead status</span>
            </legend>
            <div className="grid grid-cols-2 gap-2.5">
              {LEAD_STATUSES.map((o) => {
                const pressed = status === o.value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    aria-pressed={pressed}
                    onClick={() => setStatus(o.value)}
                    className={cn(
                      "focus-visible:focus-ring flex h-14 items-center gap-2.5 rounded-2xl border px-4 text-left text-[15px] font-semibold transition-all duration-150 active:scale-[0.97]",
                      pressed
                        ? cn(
                            LEAD_STATUS_TONE[o.value],
                            "ring-espresso ring-offset-bg border-transparent shadow-md ring-2 ring-offset-2",
                          )
                        : "border-line bg-surface text-ink",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "size-2.5 shrink-0 rounded-full",
                        pressed && o.value === "sold" ? "bg-white" : LEAD_STATUS_BAR[o.value],
                      )}
                    />
                    {o.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {status && asks(status, "customer") && (
            <fieldset className="animate-rise">
              <legend className="mb-3 flex w-full items-baseline gap-2">
                <span className="text-gold-dark text-xs font-semibold tabular-nums">0{step++}</span>
                <span className="text-ink text-base font-semibold">Customer</span>
              </legend>
              {/* Compact: the hint is the placeholder, the label is for screen readers. */}
              <div className="grid grid-cols-2 gap-2.5">
                <WithIcon icon={UserRound} className="col-span-2">
                  <input
                    aria-label="Name"
                    placeholder="Customer name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    maxLength={80}
                    autoComplete="off"
                    autoCapitalize="words"
                    className={cn(FIELD, "pl-11")}
                  />
                </WithIcon>
                <WithIcon icon={Smartphone} className="col-span-2">
                  <input
                    aria-label="Mobile number"
                    placeholder="01XXXXXXXXX"
                    type="tel"
                    inputMode="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    maxLength={20}
                    autoComplete="off"
                    aria-invalid={phoneWrong ? true : undefined}
                    aria-describedby={phoneWrong ? "customer-phone-error" : undefined}
                    className={cn(FIELD, "pl-11 tabular-nums", phoneWrong && "border-danger")}
                  />
                </WithIcon>
                {phoneWrong && (
                  <p id="customer-phone-error" className="text-danger col-span-2 -mt-1 text-xs">
                    Mobile number: 11 digits, starting with 01
                  </p>
                )}
                <WithIcon icon={Banknote}>
                  <input
                    aria-label="Amount (৳)"
                    placeholder="Amount ৳"
                    inputMode="numeric"
                    value={soldPrice}
                    onChange={(e) => setSoldPrice(e.target.value.replace(/[^\d]/g, ""))}
                    maxLength={9}
                    autoComplete="off"
                    className={cn(FIELD, "pl-11 tabular-nums")}
                  />
                </WithIcon>
                <WithIcon icon={HandCoins}>
                  <input
                    aria-label="Advance (৳)"
                    placeholder="Advance ৳"
                    inputMode="numeric"
                    value={advanceAmount}
                    onChange={(e) => setAdvanceAmount(e.target.value.replace(/[^\d]/g, ""))}
                    maxLength={9}
                    autoComplete="off"
                    aria-invalid={advanceTooHigh ? true : undefined}
                    className={cn(FIELD, "pl-11 tabular-nums", advanceTooHigh && "border-danger")}
                  />
                </WithIcon>
                {advanceTooHigh && (
                  <p className="text-danger col-span-2 -mt-1 text-xs">
                    The advance can&apos;t be more than the amount
                  </p>
                )}
              </div>
            </fieldset>
          )}

          {status && asks(status, "advance") && (
            <fieldset className="animate-rise">
              <legend className="mb-3 flex w-full items-baseline gap-2">
                <span className="text-gold-dark text-xs font-semibold tabular-nums">0{step++}</span>
                <span className="text-ink text-base font-semibold">Advance</span>
              </legend>
              <div className="grid grid-cols-2 gap-2.5">
                <WithIcon icon={HandCoins}>
                  <input
                    aria-label="Advance amount (৳)"
                    placeholder="Amount ৳"
                    inputMode="numeric"
                    value={advanceAmount}
                    onChange={(e) => setAdvanceAmount(e.target.value.replace(/[^\d]/g, ""))}
                    maxLength={9}
                    autoComplete="off"
                    className={cn(FIELD, "pl-11 tabular-nums")}
                  />
                </WithIcon>
                <WithIcon icon={ReceiptText}>
                  <input
                    aria-label="Invoice number (optional)"
                    placeholder="Invoice no."
                    value={invoiceNumber}
                    inputMode="numeric"
                    onChange={(e) => setInvoiceNumber(e.target.value.replace(/[^\d]/g, ""))}
                    maxLength={MAX_INVOICE_NUMBER}
                    autoComplete="off"
                    className={cn(FIELD, "pl-11 tabular-nums")}
                  />
                </WithIcon>
              </div>
            </fieldset>
          )}

          {status && asks(status, "lostReason") && (
            <Question step={step++} label="Why was the sale lost?">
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
            <Question step={step++} label="What are they waiting for?">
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
              step={step++}
              label={status === "sold" ? "What did they buy?" : "What did they come for?"}
              hint="Pick one or more"
            >
              {LEAD_INTERESTS.map((o) => (
                <Chip
                  key={o.value}
                  pressed={interests.includes(o.value)}
                  onClick={() =>
                    setInterests((prev) =>
                      prev.includes(o.value)
                        ? prev.filter((i) => i !== o.value)
                        : [...prev, o.value],
                    )
                  }
                >
                  {o.label}
                </Chip>
              ))}
            </Question>
          )}

          {/* Submit appears only when every question is answered. */}
          {complete && (
            <div className="from-bg via-bg/95 animate-rise fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t to-transparent px-5 pt-8 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button
                type="submit"
                className="bg-espresso focus-visible:focus-ring mx-auto flex h-14 w-full max-w-lg items-center justify-center gap-2 rounded-full text-base font-semibold text-white shadow-xl shadow-black/20 active:scale-[0.99]"
              >
                Submit
                <ArrowRight aria-hidden strokeWidth={2} className="text-gold size-4" />
              </button>
            </div>
          )}
        </form>
      </div>
    </main>
  );
}
