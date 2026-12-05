"use client";
// The salesmen's lead app (ADR-116; docs/features/showroom-leads.md): one page added to the
// phone's home screen. First use: the salesman types the one-time 6-digit code the owner made in
// the admin; the server answers with this phone's own token and the salesman's name, both kept
// on the phone. After that each customer is the lead status, the one question it asks, and
// Submit; the name is the phone's. Leads are queued on the phone and sent with a UUID, so a lost
// connection only delays them, never loses or doubles them. If the owner removes the phone, the
// next request answers 401 and the app asks for a new code. The QR button opens the Google review
// screen for the customer (ADR-117).
import { Check, CloudOff, UserRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { LEAD_STATUS_TONE } from "@/components/admin/showroom/lead-ui";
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

function Chip({
  pressed,
  onClick,
  children,
  tone,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
  tone?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "focus-visible:focus-ring inline-flex min-h-12 items-center justify-center rounded-full border px-4 text-[15px] font-medium transition-colors duration-150",
        pressed
          ? cn(tone ?? "bg-ink text-bg", "ring-ink border-transparent ring-2")
          : "border-line bg-surface text-ink-soft active:bg-sand",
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
  error?: boolean;
  children: ReactNode;
}) {
  return (
    <fieldset>
      <legend className={cn("mb-3 text-base font-semibold", error ? "text-danger" : "text-ink")}>
        {label}
      </legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function Screen({ children }: { children: ReactNode }) {
  return (
    <main className="bg-bg text-ink mx-auto flex min-h-dvh w-full max-w-lg flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      {children}
    </main>
  );
}

/** First use: the one-time code from the owner. */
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
  const digits = code.replace(/\D/g, "");

  const connect = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/showroom/pair", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: digits }),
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
      <div className="my-auto flex flex-col gap-6">
        <div>
          <p className="text-h2">Artifex leads</p>
          <p className="text-ink-soft mt-2">
            {removed
              ? "This phone was disconnected. Ask the owner for a new code."
              : "Ask the owner for your 6-digit code. You only do this once on this phone."}
          </p>
        </div>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (digits.length === 6 && !busy) void connect();
          }}
        >
          <label htmlFor="code" className="text-ink text-sm font-semibold">
            Code
          </label>
          <input
            id="code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^\d\s]/g, "").slice(0, 7))}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000 000"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "code-error" : undefined}
            className="border-line bg-surface focus-visible:focus-ring text-h3 h-16 rounded-lg border px-4 text-center font-mono tracking-[0.3em] tabular-nums"
          />
          {error && (
            <p id="code-error" role="alert" className="text-danger text-sm">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={digits.length !== 6 || busy}
            className="bg-ink text-bg focus-visible:focus-ring mt-2 h-14 rounded-full text-base font-semibold disabled:opacity-40"
          >
            {busy ? "Connecting…" : "Connect this phone"}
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
  const [queue, setQueue] = useState<Lead[]>([]);
  const [today, setToday] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const [status, setStatus] = useState<LeadStatus | null>(null);
  const [interests, setInterests] = useState<LeadInterest[]>([]);
  const [waitingFor, setWaitingFor] = useState<string | null>(null);
  const [lostReason, setLostReason] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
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

  const submit = () => {
    if (!token) return;
    const need =
      !status ||
      (asks(status, "interests") && interests.length === 0) ||
      (asks(status, "waitingFor") && !waitingFor) ||
      (asks(status, "lostReason") && !lostReason);
    if (need || !status) {
      setMissing(true);
      return;
    }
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
    setSaved(LEAD_STATUSES.find((s) => s.value === status)?.label ?? "");
    setStatus(null);
    setInterests([]);
    setWaitingFor(null);
    setLostReason(null);
    setMissing(false);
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

  return (
    <Screen>
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-h3">Log a customer</p>
          <p className="text-small text-muted">
            {today} today{queue.length > 0 && ` · ${queue.length} waiting to send`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {name && (
            <p className="border-line bg-surface text-ink inline-flex h-10 items-center gap-2 rounded-full border px-3.5 text-sm font-medium">
              <UserRound aria-hidden strokeWidth={1.5} className="size-4" />
              {name}
            </p>
          )}
          <ReviewButton />
        </div>
      </header>

      <div aria-live="polite" className="mt-4 min-h-12">
        {saved !== null && (
          <p className="bg-success/10 text-success flex items-center gap-2 rounded-lg px-4 py-3 text-sm font-medium">
            <Check aria-hidden strokeWidth={2} className="size-4" />
            {saved} customer logged.
          </p>
        )}
        {saved === null && queue.length > 0 && (
          <p className="bg-sand text-ink-soft flex items-center gap-2 rounded-lg px-4 py-3 text-sm">
            <CloudOff aria-hidden strokeWidth={1.5} className="size-4" />
            {queue.length} kept on the phone, sending when online.
          </p>
        )}
        {invalid && (
          <p role="alert" className="text-danger mt-2 text-sm">
            One customer couldn&apos;t be saved. Please log it again.
          </p>
        )}
      </div>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="mt-4 flex flex-1 flex-col gap-8"
      >
        <Question label="Lead status" error={missing && !status}>
          {LEAD_STATUSES.map((o) => (
            <Chip
              key={o.value}
              pressed={status === o.value}
              tone={LEAD_STATUS_TONE[o.value]}
              onClick={() => {
                setStatus(o.value);
                setSaved(null);
              }}
            >
              {o.label}
            </Chip>
          ))}
        </Question>

        {status && asks(status, "lostReason") && (
          <Question label="Why was the sale lost?" error={missing && !lostReason}>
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
          <Question label="What are they waiting for?" error={missing && !waitingFor}>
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
          <Question label="What did they come for?" error={missing && interests.length === 0}>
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

        <div className="bg-bg sticky bottom-0 mt-auto pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {missing && (
            <p role="alert" className="text-danger mb-2 text-center text-sm">
              Answer the questions in red first.
            </p>
          )}
          <button
            type="submit"
            className="bg-ink text-bg focus-visible:focus-ring h-14 w-full rounded-full text-base font-semibold active:opacity-90"
          >
            Submit
          </button>
        </div>
      </form>
    </Screen>
  );
}
