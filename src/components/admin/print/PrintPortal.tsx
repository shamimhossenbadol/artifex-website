"use client";
// The print copy of a sheet (challan, gate pass, invoice), ADR-128. Read
// docs/features/print-sheets.md before changing anything here or in print-sheets.css.
//
// Next keeps a page you leave alive but hidden (cacheComponents → React <Activity>), so after
// visiting the invoice and then the challan, a portal rendered straight into <body> left BOTH
// print copies there and the print CSS hid both: a blank page. Here the print root is a plain
// <div> this component adds to <body> in an effect and removes in the cleanup. Effects only run
// while the page is the one on screen (Activity cleans them up when it hides the page), so there
// is never more than one print root, and it always belongs to the page you are printing.
import { useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { PrintPageStyle } from "./Letterhead";

/** Class of the print root: the only thing print-sheets.css shows when printing. */
export const PRINT_ROOT_CLASS = "print-root";

export function PrintPortal({ id, children }: { id: string; children: ReactNode }) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const element = document.createElement("div");
    element.id = id;
    element.className = PRINT_ROOT_CLASS;
    document.body.append(element);
    // The portal target only exists in the browser, after mount; it has to go through state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHost(element);
    return () => {
      element.remove();
      setHost(null);
    };
  }, [id]);

  return host
    ? createPortal(
        <>
          <PrintPageStyle />
          {children}
        </>,
        host,
      )
    : null;
}

/** Shown instead of printing a blank page when the check below fails. */
export const PRINT_NOT_READY =
  "The print copy isn't ready, so nothing was printed. Reload the page and try again.";

/** True when the print copy is in the page and holds a sheet: checked before window.print(). */
export function printRootReady(id: string): boolean {
  const root = document.getElementById(id);
  return (
    root !== null &&
    root.parentElement === document.body &&
    document.querySelectorAll(`body > .${PRINT_ROOT_CLASS}`).length === 1 &&
    root.querySelector(".challan-sheet") !== null
  );
}
