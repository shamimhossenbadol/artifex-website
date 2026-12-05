"use client";
// The Google review screen of the salesmen's app (ADR-117): a full-screen page the salesman turns
// toward the customer, who scans the QR code with their camera and lands on our Google review
// form. The code is a generated SVG path (scripts/make-review-qr.mjs), so it shows offline and
// needs no QR library. While open, the screen is kept awake where the phone allows it.
import Image from "next/image";
import { QrCode, Star, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import logo from "@/assets/brand/artifex-logo.svg";
import { cn } from "@/lib/utils";
import { REVIEW_QR_PATH, REVIEW_QR_SIZE, REVIEW_URL } from "./review-qr";

/** Gold corner brackets around the code, like a camera viewfinder. */
function Corners() {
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

/** The QR button; `className` restyles it for the surface it sits on. */
export function ReviewButton({ className }: { className?: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  // Keep the screen on while the customer scans (Screen Wake Lock; ignored where unsupported).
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
        className="bg-espresso backdrop:bg-espresso m-0 h-dvh max-h-none w-full max-w-none p-0 text-white"
      >
        <div className="relative mx-auto flex min-h-dvh w-full max-w-lg flex-col items-center px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
          {/* Soft gold glow behind the card. */}
          <div
            aria-hidden
            className="bg-gold/15 pointer-events-none absolute top-1/3 left-1/2 size-80 -translate-x-1/2 rounded-full blur-3xl"
          />

          <div className="flex w-full justify-end">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="border-espresso-line text-espresso-muted focus-visible:focus-ring inline-flex size-10 items-center justify-center rounded-full border transition-colors duration-200 hover:text-white"
            >
              <X aria-hidden strokeWidth={1.5} className="size-5" />
              <span className="sr-only">Close</span>
            </button>
          </div>

          <div className="relative flex flex-1 flex-col items-center justify-center py-4">
            <p className="text-eyebrow text-gold">Artifex Furniture</p>
            <h2 id="review-title" className="text-h1 mt-3 text-balance text-white">
              Enjoyed your visit?
            </h2>
            <p className="text-body text-espresso-muted mt-2 max-w-xs">
              Scan with your phone camera and tell others about us on Google.
            </p>

            <div className="relative mt-8 p-3">
              <Corners />
              <div className="rounded-2xl bg-white p-4 shadow-2xl shadow-black/40">
                <svg
                  role="img"
                  aria-label="QR code for our Google review page"
                  viewBox={`0 0 ${REVIEW_QR_SIZE} ${REVIEW_QR_SIZE}`}
                  shapeRendering="crispEdges"
                  className="size-60 sm:size-64"
                >
                  <path d={REVIEW_QR_PATH} fill="var(--color-espresso)" />
                </svg>
                <div className="border-line mt-3 flex items-center justify-center border-t pt-3">
                  <Image src={logo} alt="Artifex Furniture" className="h-9 w-auto" />
                </div>
              </div>
            </div>

            <div className="text-gold mt-8 flex gap-1.5" aria-hidden>
              {[0, 1, 2, 3, 4].map((i) => (
                <Star key={i} strokeWidth={0} className="size-6 fill-current" />
              ))}
            </div>
            <p className="text-small text-espresso-muted mt-3">
              Takes less than a minute. Thank you!
            </p>
          </div>

          <p className="text-espresso-muted relative text-xs break-all">
            {REVIEW_URL.replace("https://", "")}
          </p>
        </div>
      </dialog>
    </>
  );
}
