"use client";
// The website review screen of the salesmen's app (ADR-125). The salesman opens it only for a
// customer who bought: the server makes a one-time review link for this phone's salesman and
// sends it with its QR code. The customer scans it, reviews us on the website and, while coupons
// are on, gets a coupon for the next purchase. Each opening makes a new link; "New customer"
// makes another without closing. Needs a connection (the link must exist on the server).
import { Gift, LoaderCircle, RefreshCw, X } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { COUPON_MAX_PERCENT } from "@/lib/review-coupons";
import { cn } from "@/lib/utils";
import { Corners, useWakeLock } from "./ReviewScreen";

const API = "/api/showroom/review-invites";

type Invite = { url: string; couponsEnabled: boolean; qr: { size: number; path: string } };
type State =
  { kind: "loading" } | { kind: "ready"; invite: Invite } | { kind: "error"; text: string };

function isInvite(v: unknown): v is Invite {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  const qr = o.qr as Record<string, unknown> | undefined;
  return (
    typeof o.url === "string" &&
    typeof o.couponsEnabled === "boolean" &&
    typeof qr?.size === "number" &&
    typeof qr.path === "string"
  );
}

export function InviteButton({
  token,
  onDisconnected,
  className,
}: {
  token: string;
  onDisconnected: () => void;
  className?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>({ kind: "loading" });
  useWakeLock(open);

  const makeLink = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const res = await fetch(API, {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        dialogRef.current?.close();
        onDisconnected();
        return;
      }
      const body: unknown = await res.json().catch(() => null);
      if (res.ok && isInvite(body)) return setState({ kind: "ready", invite: body });
      const error = (body as { error?: unknown } | null)?.error;
      setState({
        kind: "error",
        text: typeof error === "string" ? error : "The review link couldn't be made. Try again.",
      });
    } catch {
      setState({ kind: "error", text: "No internet. Connect and try again." });
    }
  }, [token, onDisconnected]);

  const invite = state.kind === "ready" ? state.invite : null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          dialogRef.current?.showModal();
          setOpen(true);
          void makeLink();
        }}
        className={cn(
          "bg-espresso text-gold focus-visible:focus-ring inline-flex size-10 shrink-0 items-center justify-center rounded-full transition-transform duration-200 active:scale-95",
          className,
        )}
      >
        <Gift aria-hidden strokeWidth={1.5} className="size-5" />
        <span className="sr-only">Website review with coupon, for a customer who bought</span>
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="invite-title"
        onClose={() => setOpen(false)}
        className="bg-bg backdrop:bg-bg text-ink m-0 h-dvh max-h-none w-full max-w-none overflow-hidden p-0"
      >
        {/* Same frame as the Google review screen: sized from the screen height, never scrolls. */}
        <div className="mx-auto flex h-dvh w-full max-w-lg flex-col items-center px-6 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] text-center">
          <div className="flex w-full shrink-0 justify-end">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="border-line bg-surface text-ink-soft hover:text-ink focus-visible:focus-ring inline-flex size-10 items-center justify-center rounded-full border transition-colors duration-200"
            >
              <X aria-hidden strokeWidth={1.5} className="size-5" />
              <span className="sr-only">Close</span>
            </button>
          </div>

          <div className="flex min-h-0 flex-1 flex-col items-center justify-center">
            <p className="text-eyebrow text-gold-dark">Thank you for your purchase</p>
            <h2 id="invite-title" className="text-h1 text-ink mt-2 text-balance">
              {invite && !invite.couponsEnabled ? "Review us" : "Review & get a coupon"}
            </h2>
            <p className="text-ink-soft mt-2 max-w-xs text-[15px] leading-relaxed">
              {invite && !invite.couponsEnabled
                ? "Scan with your phone camera and tell us about your new furniture."
                : `Scan, write a short review and win up to ${COUPON_MAX_PERCENT}% off your next purchase.`}
            </p>

            <div className="relative mt-[max(1rem,3dvh)] p-3">
              <Corners />
              <div className="bg-surface border-line flex size-[calc(min(62vw,34dvh,17rem)+2rem)] items-center justify-center rounded-2xl border p-4 shadow-xl shadow-black/10">
                {invite ? (
                  <svg
                    role="img"
                    aria-label="QR code for your one-time review link"
                    viewBox={`0 0 ${invite.qr.size} ${invite.qr.size}`}
                    shapeRendering="crispEdges"
                    className="size-full"
                  >
                    <path d={invite.qr.path} fill="var(--color-espresso)" />
                  </svg>
                ) : state.kind === "loading" ? (
                  <LoaderCircle
                    aria-label="Making the link"
                    strokeWidth={1.5}
                    className="text-gold size-8 animate-spin"
                  />
                ) : (
                  <p role="alert" className="text-danger px-2 text-sm font-medium">
                    {state.kind === "error" ? state.text : ""}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void makeLink()}
              disabled={state.kind === "loading"}
              className="border-line bg-surface text-ink focus-visible:focus-ring mt-[max(1rem,3dvh)] inline-flex h-11 items-center gap-2 rounded-full border px-5 text-sm font-medium transition-transform active:scale-95 disabled:opacity-50"
            >
              <RefreshCw aria-hidden strokeWidth={1.75} className="size-4" />
              {state.kind === "error" ? "Try again" : "New customer"}
            </button>
          </div>

          <p className="text-muted shrink-0 pt-2 text-xs">
            For customers who bought today. Each code works for one review.
          </p>
        </div>
      </dialog>
    </>
  );
}
