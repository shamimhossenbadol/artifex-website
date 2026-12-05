"use client";
// The salesmen's lead app (ADR-116; docs/features/showroom-leads.md): one page added to the
// phone's home screen. First use: the salesman types the one-time 6-digit code the owner made in
// the admin; the server answers with this phone's own token and the salesman's name, both kept
// on the phone. After that each customer is the lead status, the one question it asks, and
// Submit; the name is the phone's. Leads are queued on the phone and sent with a UUID, so a lost
// connection only delays them, never loses or doubles them. If the owner removes the phone, the
// next request answers 401 and the app asks for a new code. The QR button opens the Google review
// screen for the customer (ADR-117). ADR-118: mobile-first premium look; Submit appears only once
// every question is answered; the "logged" message shows at the bottom for a few seconds.
import { ArrowRight, Check, CloudOff, LockKeyhole } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { LEAD_STATUS_BAR, LEAD_STATUS_TONE } from "@/components/admin/showroom/lead-ui";
import {
  LEAD_INTERESTS,
  LEAD_STATUSES,
  LOST_REASONS,
  WAITING_FOR,
  asks,
  type LeadInterest,
  type LeadStatus,
} from "@/lib/showroom-leads";
import { cn } from "@/lib/utils";
import { ReviewButton } from "./ReviewScreen";

const API = "/api/showroom/leads";
const STORE = {
  token: "artifex-lead:token",
  name: "artifex-lead:salesman",
  queue: "artifex-lead:queue",
  count: "artifex-lead:count",
} as const;
/** How long the "customer logged" message stays (ms). */
const TOAST_MS = 3000;

type Lead = {
  clientId: string;
  status: LeadStatus;
  interests: LeadInterest[];
  waitingFor: string | null;
  lostReason: string | null;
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
  return (
    (parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")
  ).toUpperCase();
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

function Screen({ dark, children }: { dark?: boolean; children: ReactNode }) {
  return (
    <main className={cn("min-h-dvh w-full", dark ? "bg-espresso text-white" : "bg-bg text-ink")}>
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
    <Screen dark>
      {/* Soft gold glow. */}
      <div
        aria-hidden
        className="bg-gold/10 pointer-events-none fixed top-[12%] left-1/2 size-96 -translate-x-1/2 rounded-full blur-3xl"
      />
      <div className="relative my-auto flex flex-col">
        <span
          aria-hidden
          className="border-gold/40 text-gold mx-auto inline-flex size-16 items-center justify-center rounded-full border font-serif text-3xl"
        >
          A
        </span>
        <p className="text-eyebrow text-gold mt-6 text-center">Artifex Furniture</p>
        <h1 className="text-h1 mt-2 text-center text-white">Showroom leads</h1>
        <p className="text-espresso-muted mx-auto mt-3 max-w-xs text-center">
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
                      "bg-espresso-soft flex h-16 items-center justify-center rounded-xl border font-mono text-2xl font-semibold tabular-nums transition-colors duration-150",
                      error
                        ? "border-danger/70"
                        : active
                          ? "border-gold"
                          : code[i]
                            ? "border-gold/40"
                            : "border-espresso-line",
                    )}
                  >
                    {code[i] ?? (active ? <span className="bg-gold h-7 w-px animate-pulse" /> : "")}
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
            className="bg-gold text-espresso focus-visible:focus-ring mt-4 inline-flex h-14 items-center justify-center gap-2 rounded-full text-base font-semibold transition-opacity duration-200 active:opacity-90 disabled:opacity-30"
          >
            {busy ? "Connecting…" : "Connect this phone"}
            {!busy && <ArrowRight aria-hidden strokeWidth={2} className="size-4" />}
          </button>
        </form>
      </div>
      <p className="text-espresso-muted relative mt-8 flex items-center justify-center gap-1.5 text-xs">
        <LockKeyhole aria-hidden strokeWidth={1.75} className="size-3.5" />
        Only phones connected by the owner can log customers.
      </p>
    </Screen>
  );
}

export function LeadApp() {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const [queue, setQueue] = useState<Lead[]>([]);
  const [today, setToday] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const [status, setStatus] = useState<LeadStatus | null>(null);
  const [interests, setInterests] = useState<LeadInterest[]>([]);
  const [waitingFor, setWaitingFor] = useState<string | null>(null);
  const [lostReason, setLostReason] = useState<string | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; leaving: boolean } | null>(null);
  const sending = useRef(false);

  /** The owner removed this phone: forget it and ask for a new code. */
  const disconnect = useCallback(() => {
    localStorage.removeItem(STORE.token);
    setToken(null);
    setRemoved(true);
  }, []);

  /** Sends the queued leads in order; stops at the first network or server failure. */
  const flush = useCallback(
    async (key: string) => {
      if (sending.current) return;
      sending.current = true;
      try {
        let list = read<Lead[]>(STORE.queue, []);
        while (list.length > 0) {
          let res: Response;
          try {
            res = await fetch(API, {
              method: "POST",
              headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
              body: JSON.stringify(list[0]),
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
          list = list.slice(1);
          write(STORE.queue, list);
          setQueue(list);
        }
      } finally {
        sending.current = false;
      }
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
    setQueue(read<Lead[]>(STORE.queue, []));
    setToday(count?.day === dhakaDay() ? count.n : 0);
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    if (!key) return;
    void check(key);
    void flush(key);
    const online = () => void flush(key);
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, [check, flush]);

  // The "logged" message fades after a few seconds.
  const toastId = toast?.id;
  useEffect(() => {
    if (toastId === undefined) return;
    const fade = window.setTimeout(
      () => setToast((t) => (t?.id === toastId ? { ...t, leaving: true } : t)),
      TOAST_MS,
    );
    const drop = window.setTimeout(
      () => setToast((t) => (t?.id === toastId ? null : t)),
      TOAST_MS + 300,
    );
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(drop);
    };
  }, [toastId]);

  const complete =
    status !== null &&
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
    };
    const list = [...read<Lead[]>(STORE.queue, []), lead];
    write(STORE.queue, list);
    setQueue(list);
    const n = today + 1;
    write(STORE.count, { day: dhakaDay(), n });
    setToday(n);
    const label = LEAD_STATUSES.find((s) => s.value === status)?.label ?? "";
    setToast({ id: Date.now(), text: `${label} customer logged.`, leaving: false });
    setStatus(null);
    setInterests([]);
    setWaitingFor(null);
    setLostReason(null);
    setInvalid(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    void flush(token);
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
    <Screen>
      {/* Salesman card. */}
      <header className="bg-espresso relative overflow-hidden rounded-3xl p-5 text-white shadow-xl shadow-black/10">
        <div
          aria-hidden
          className="bg-gold/15 pointer-events-none absolute -top-16 -right-10 size-48 rounded-full blur-2xl"
        />
        <div className="relative flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden
              className="bg-gold/15 text-gold inline-flex size-12 shrink-0 items-center justify-center rounded-full text-base font-semibold"
            >
              {name ? initials(name) : "A"}
            </span>
            <div className="min-w-0">
              <p className="text-eyebrow text-gold">Log a customer</p>
              {name && <p className="truncate font-serif text-2xl leading-tight">{name}</p>}
            </div>
          </div>
          <ReviewButton className="bg-gold/15 border-gold/30 border" />
        </div>
        <div className="relative mt-5 flex items-end justify-between gap-3">
          <p className="text-espresso-muted text-sm">
            <span className="mr-1 font-serif text-4xl leading-none text-white tabular-nums">
              {today}
            </span>{" "}
            today
          </p>
          {queue.length > 0 && (
            <p className="text-espresso-muted inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs">
              <CloudOff aria-hidden strokeWidth={1.75} className="size-3.5" />
              {queue.length} waiting to send
            </p>
          )}
        </div>
      </header>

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
        className={cn("mt-7 flex flex-1 flex-col gap-8", complete ? "pb-28" : "pb-20")}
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
          <Question step={step++} label="What did they come for?" hint="Pick one or more">
            {LEAD_INTERESTS.map((o) => (
              <Chip
                key={o.value}
                pressed={interests.includes(o.value)}
                onClick={() =>
                  setInterests((prev) =>
                    prev.includes(o.value) ? prev.filter((i) => i !== o.value) : [...prev, o.value],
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

      {/* "Logged" message: bottom of the screen, a few seconds. */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        {toast && (
          <p
            key={toast.id}
            className={cn(
              "bg-espresso flex items-center gap-2.5 rounded-full py-2.5 pr-5 pl-2.5 text-sm font-medium text-white shadow-xl shadow-black/25 transition-all duration-300",
              toast.leaving ? "translate-y-3 opacity-0" : "animate-rise",
            )}
          >
            <span className="bg-success inline-flex size-7 items-center justify-center rounded-full">
              <Check aria-hidden strokeWidth={2.5} className="size-4" />
            </span>
            {toast.text}
          </p>
        )}
      </div>
    </Screen>
  );
}
