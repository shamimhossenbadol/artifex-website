# Print sheets: challan, gate pass, invoice, quotation (ADR-128)

The admin's **Challan** (`/admin/challan`) and **Invoice** (`/admin/invoice`) pages each print one A4 sheet. Printing has broken several times after unrelated changes (ADR-111, 113, 114, 115, 128), so this page is the rule book. **Read it before changing anything listed under "Files".**

## How printing works

1. Each maker renders its sheet twice: the on-screen preview, and a **print copy** inside `<PrintPortal id="challan-print-root | invoice-print-root">` (`components/admin/print/PrintPortal.tsx`).
2. `PrintPortal` adds a `<div class="print-root">` to `<body>` in a layout effect and removes it in the cleanup. Effects only run while the page is the one on screen, so **there is never more than one print root**.
3. `src/styles/print-sheets.css` hides `.print-root` on screen. In print it hides every other child of `<body>` and shows the print root. The sheet stays in the normal flow at the full page width, 296.5 mm tall, keeps its background colours, and the red band's shadow reaches the paper edge.
4. `PrintPageStyle` (inside the print root) sets `@page { size: A4; margin: 0 }`.
5. Before `window.print()`, both makers check `printRootReady(id)`: the print copy is in `<body>`, it is the only one, and it holds a `.challan-sheet`. If not, nothing prints and the page explains why ("The print copy isn't ready… Reload the page"). It never prints a blank page.
6. The invoice re-renders nothing while the print dialog is open (ADR-115). Its preview measurement pauses between `beforeprint` and `afterprint`, and the save waits until the dialog closes.

## Rules (each one fixed a blank or broken print)

- **One print root, picked by class.** Never select a sheet's print root by a page id in CSS, and never portal straight into `document.body`. Next keeps a page you leave alive but hidden (`cacheComponents` → React `<Activity>`), so its portal would stay in `<body>`. That is how the invoice's copy hid the challan's and printed a blank challan (ADR-128).
- **Stay in the normal flow.** No `position: fixed` or `absolute` on the print root or the sheet: real print previews show an empty page when nothing is in the flow (ADR-114).
- **No `height: 100%` chains.** The sheet height is fixed at 296.5 mm (ADR-113, ADR-114).
- **Nothing may set state while printing.** Anything that measures the page must stand still between `beforeprint` and `afterprint` (ADR-115).
- **Printer palette.** Inside `.challan-sheet` the lighter colours are one shade darker, so cheap printers don't wash them out: `muted` becomes ink-soft, `ink-soft` becomes ink, and `line` becomes #b3a998. On the sheets use only `text-ink`, `text-ink-soft`, `text-muted` and `border-line`: no opacity on text, no new greys. The watermark is the one deliberately faint element.
- **A Chromium PDF is not proof of the print preview** (ADR-114). After any change, check the real print preview in Chrome on both the challan **and** the invoice, after moving between the two pages.

## Required fields and errors

Each error shows **under its field** (ADR-128). Errors appear after the first Print press and update as you type. Print moves the cursor to the first field to fix. The message beside the Print button says how many fields need fixing, and shows the one-page warning if the sheet is too full.

| Form | Required | Checked |
|---|---|---|
| Challan / gate pass | customer name, phone, delivery address, at least 1 item, date | quantity above 0, up to 999, at most 2 decimals |
| Invoice / quotation | customer name, at least 1 item, a unit price for each item, date | quantity above 0; discount, advance and re-advance amounts valid; discount not above the subtotal; each re-advance has a date |

The rules live in `src/lib/challan.ts` (`challanFieldErrors`) and `src/lib/invoice.ts` (`invoiceFieldErrors`). Beside them are `challanProblems` and `invoiceProblems`, which give the same checks as sentences and are used by the server's save check. Unit tests check that the two always agree.

## Files

- `src/components/admin/print/PrintPortal.tsx`, `Letterhead.tsx`
- `src/styles/print-sheets.css` (imported by `globals.css`; nothing else may style `.print-root` or `.challan-sheet`)
- `src/components/admin/challan/ChallanMaker.tsx`, `ChallanSheet.tsx`
- `src/components/admin/invoice/InvoiceMaker.tsx`, `InvoiceSheet.tsx`
- `src/lib/challan.ts`, `src/lib/invoice.ts`

## Tests that guard it

- `tests/e2e/admin-auth.spec.ts` runs the challan and invoice flows, checking that print shows only the sheet and that errors appear under the fields. It also has **"print sheets: one print copy after moving between invoice and challan"**.
- `tests/unit/challan.test.ts` and `tests/unit/invoice.test.ts` cover the field errors and the problem lists.
