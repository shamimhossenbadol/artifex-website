"use client";
// The Google review screen of the salesmen's app (ADR-117): a full-screen page the salesman turns
// toward the customer, who scans the QR code with their camera and lands on our Google review
// form. The code is a generated SVG path (scripts/make-review-qr.mjs), so it shows offline and
// needs no QR library. While open, the screen is kept awake where the phone allows it. ADR-120:
// light, and sized from the screen height so it never scrolls.
import Image from "next/image";
import { QrCode, Star, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import logo from "@/assets/brand/artifex-logo.svg";
import { cn } from "@/lib/utils";
import { REVIEW_QR_PATH, REVIEW_QR_SIZE, REVIEW_URL } from "./review-qr";

/** Gold corner brackets around the code, like a camera viewfinder. */
export function Corners() {
  const corner = "border-gold absolute size-7";
  return (
    <span aria-hidden>
      <span className={`${corner} top-0 left-0 rounded-tl-xl border-t-2 border-l-2`} />
      <span className={`${corner} top-0 right-0 rounded-tr-xl border-t-2 border-r-2`} />
      <span className={`${corner} bottom-0 left-0 rounded-bl-xl border-b-2 border-l-2`} />
      <span className={`${corner} right-0 bottom-0 rounded-br-xl border-r-2 border-b-2`} />
    </span>
  );
}

/** Keeps the screen on while `open` (Screen Wake Lock; ignored where unsupported). */
export function useWakeLock(open: boolean): void {
  useEffect(() => {
    if (!open || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    navigator.wakeLock
      .request("screen")
      .then((l) => {
        if (cancelled) void l.release();
        else lock = l;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      void lock?.release();
    };
  }, [open]);
}

/** The QR button; `className` restyles it for the surface it sits on. */
export function ReviewButton({ className }: { className?: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useWakeLock(open);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          dialogRef.current?.showModal();
          setOpen(true);
        }}
        className={cn(
          "bg-espresso text-gold focus-visible:focus-ring inline-flex size-10 shrink-0 items-center justify-center rounded-full transition-transform duration-200 active:scale-95",
          className,
        )}
      >
        <QrCode aria-hidden strokeWidth={1.5} className="size-5" />
        <span className="sr-only">Show the Google review QR code</span>
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="review-title"
        onClose={() => setOpen(false)}
        className="bg-bg backdrop:bg-bg text-ink m-0 h-dvh max-h-none w-full max-w-none overflow-hidden p-0"
      >
        {/* Sized from the screen height, so it always fits without scrolling (ADR-120). */}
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
            <p className="text-eyebrow text-gold-dark">Artifex Furniture</p>
            <h2 id="review-title" className="text-h1 text-ink mt-2 text-balance">
              Enjoyed your visit?
            </h2>
            <p className="text-ink-soft mt-2 max-w-xs text-[15px] leading-relaxed">
              Scan with your phone camera and tell others about us on Google.
            </p>

            <div className="relative mt-[max(1rem,3dvh)] p-3">
              <Corners />
              <div className="bg-surface border-line rounded-2xl border p-4 shadow-xl shadow-black/10">
                <svg
                  role="img"
                  aria-label="QR code for our Google review page"
                  viewBox={`0 0 ${REVIEW_QR_SIZE} ${REVIEW_QR_SIZE}`}
                  shapeRendering="crispEdges"
                  className="size-[min(62vw,34dvh,17rem)]"
                >
                  <path d={REVIEW_QR_PATH} fill="var(--color-espresso)" />
                </svg>
                <div className="border-line mt-3 flex items-center justify-center border-t pt-3">
                  <Image
                    src={logo}
                    alt="Artifex Furniture"
                    className="h-[min(2.25rem,4.5dvh)] w-auto"
                  />
                </div>
              </div>
            </div>

            <div className="text-gold mt-[max(1rem,3dvh)] flex gap-1.5" aria-hidden>
              {[0, 1, 2, 3, 4].map((i) => (
                <Star key={i} strokeWidth={0} className="size-6 fill-current" />
              ))}
            </div>
            <p className="text-small text-ink-soft mt-2">Takes less than a minute. Thank you!</p>
          </div>

          <p className="text-muted shrink-0 pt-2 text-xs break-all">
            {REVIEW_URL.replace("https://", "")}
          </p>
        </div>
      </dialog>
    </>
  );
}
