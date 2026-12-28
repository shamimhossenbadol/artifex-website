# Showroom customers, insights and the salesmen's app

**Status:** Built. ADR-112 introduced leads; **ADR-116 made them short records, added the customer insights and the salesmen's web app with phone codes**, and retired the counts API. ADR-117 polished the admin lists, dropped the written findings and added the Google review QR screen to the app. This file is the reference for the admin page, the app and its API.

> **ADR-143 (2026-12-13):** the admin report (`/admin/showroom`, CSV, admin save actions) needs the 6-digit Showroom PIN on top of the admin login; see 09 §2. The salesmen's app and `/api/showroom/*` are unchanged.

> **ADR-144, ADR-145 (2026-12-18):** Sold asks for the customer's name, mobile number and sold price (৳); **only Sold counts as a sale** (Advance paid is listed but not counted).

> **ADR-146 (2026-12-21):** fuller product list; Sold also asks the products bought and an optional advance; Advance paid asks the amount paid and an optional invoice number (free text, not linked to the invoice maker).

> **ADR-150 (2026-12-26):** only three statuses: **Sold, Follow-up, Lost**. Advance paid, Hot and Just browsing are gone, with the invoice number. This supersedes what the notes above say about Advance paid.

> **ADR-151 (2026-12-26):** Sold no longer asks the amount or the advance: only the name, mobile number and products. All ৳ totals are gone, and ADR-153 deleted the saved values from the database.

> **ADR-154 (2026-12-28):** optional Amount (৳) and Advance (৳) are back on Sold leads, stored in dedicated nullable `ShowroomLead.amount` and `ShowroomLead.advance` columns, shown in the day list/totals, Customer insights (Sold card and Salesmen table), and CSV report. Advance cannot exceed Amount when Amount is given.

## 1. The record

One lead is **one customer who walked in**, counted for the salesman who served them on that day (Dhaka). Only a Sold lead holds customer details (ADR-144). A lead is:

| Lead status | Asks |
|---|---|
| Sold | the customer: name (required, ≤ 80), mobile (required, `01XXXXXXXXX`; `+880`/`880`, spaces and dashes are cleaned up), optional **Amount (৳)** and **Advance (৳)** (whole Taka, `1–50,000,000`; advance ≤ amount when amount is entered; ADR-154). **What they bought** (one or more products; ADR-146). Stored in `name` / `phone` / `amount` / `advance` / `interests` |
| Follow-up | what they're waiting for (one) |
| Lost | why the sale was lost (one), and what they came for (one or more) |

- **Products** (what a Sold customer bought, or what others came for; ADR-146), in this order so they fill 5 lines on a phone (ADR-147): Curtain, Fabric, Sofa, Bed, Cushion, Mattress, Wardrobe, Dining, Chair, Dressing table, Almira, Side table, Chandelier, Center table, Other. Stored values never change (Chandelier is stored as `lighting`).
- **Waiting for:** Family decision, Salary / budget, Comparing shops, Home measurement, Other.
- **Lost reasons:** Price too high, Size didn't fit, Design not found, Colour / fabric not available, Delivery too slow, Quality concern, Bought elsewhere, Just comparing, Custom request we can't do, Other. The first seven, plus "custom", are **fixable** (range, price, stock, service: ours to solve). "Bought elsewhere", "Just comparing" and "Other" are the market.

Answers a status doesn't ask for are dropped. Lists and rules live in `src/lib/showroom-leads.ts` (one Zod schema for the admin and the API).

**Counting:** saving a lead adds 1 to its salesman's `ShowroomVisit` row for the day (same transaction); deleting takes it off; changing the salesman moves it. Every visitor KPI and chart reads those rows, so visitors = customers logged. Nothing else writes the counts any more (the admin "Edit day" editor and `POST /api/showroom/visits` are gone; days before ADR-116 keep their counts).

## 2. Admin (`/admin/showroom`)

- **Day:** date picker and **Log customer** (side sheet: salesman chips or a typed new name, status, the status's question, Submit). The day's customers per salesman (with how many sold; day header includes ৳ amount and advance totals; a Sold row shows name · mobile · ৳ amount · advance ৳ · products) and the list of customers, newest first, each with edit and delete; the first 6 show, then **Show all N customers** (no inner scroll area, ADR-117).
- **Explore visitors:** unchanged (period, grouping, salesman, compare); the Breakdown table shows the newest 10 rows, then **Show all** (ADR-117).
- **Customer insights** (follows the explorer's period and salesman):
  - Cards: customers logged (vs previous), sold % (Sold only, ADR-144; vs previous in points; plus ৳ amount and advance totals), lost % (and the fixable share), still to win (follow-up).
  - Outcome bar of the three statuses.
  - What customers come for; why we lose sales (fixable reasons marked).
  - **Where we lose:** a matrix of what they came for × why they left (lost customers), darker = more, plus lost/asked per product.
  - **When customers come:** weekday (Saturday first) × hour heatmap in Dhaka time, from when each customer was logged.
  - What follow-ups wait for; salesmen scorecard (customers, sold with ৳ amount and advance, conversion, lost with fixable, still to win).
  - CSV report: `/admin/showroom/leads.csv?from=&to=` (ADR-152, ADR-154): title, period, when it was made, a summary (customers, each status with its %, Total Amount (Tk), Total Advance (Tk)), then the table (no., date, time, salesman, status, customer, mobile, amount (Tk), advance (Tk), products (bought / came for), waiting for, lost reason, logged by).
- **Salesmen & phones:** a grid of compact salesman cards (initials, phone count, **+ Phone**, remove; connected phones as chips with their own remove, connected/last-used on hover). Add a salesman from the pill-shaped field in the panel header (right side; its own row on phones, ADR-119); **+ Phone** shows a one-time 6-digit code (15 minutes); each connected phone is listed (type, connected, last used) and can be removed on its own; removing a salesman disconnects their phones and keeps their customers.

## 3. The salesmen's app (`/lead`)

A web app on the site, added to the phone's home screen (`public/lead.webmanifest`, standalone). Not indexed, no site header.

Look (ADR-118, ADR-120, mobile first): the connect screen is light, the code typed into six boxes (one real input underneath, so paste and SMS autofill work). The lead screen opens with a full-width dark header flush to the top: the salesman's initials in a gold circle, their name in the serif font, "N customers today" under it, the review QR button on the right; statuses are three coloured tiles in one row (ADR-150); each follow-up question appears numbered under it. **Submit only appears once every question is answered** (sliding up at the bottom), A **status pill** (ADR-122, ADR-123) sits centred on the header card's bottom edge, always shown, one fixed size (40 px high, up to 288 px wide), its content centred. It rests on **"Ready for the next customer"** (green dot); while a request runs it shows **"Sending data to server"** with a spinner on the right; on success it goes straight back to ready (no "logged" message); only a failure shows **"Couldn't send · saved on the phone"** (3 seconds). While customers still wait on the phone, ready reads "Ready · N not sent yet" (gold dot). Opening the app with a queue shows the same sending → ready / failure. No bottom toast.

1. **First use:** the salesman types the 6-digit code from the admin. The phone gets its own token and the salesman's name, kept in the browser's storage. Nothing else to remember.
2. **Every customer:** lead status → its question → **Submit**. The name is the phone's; it can't be changed in the app.
3. **Offline-safe:** each lead gets a UUID and goes into a queue on the phone; the queue is sent at once, on opening, and when the connection returns. One send runs at a time and re-reads the queue after every customer, so customers logged while a send is running are never lost (ADR-121). A retry never doubles a lead (the server returns the saved one).
4. If the owner removes the phone (or the salesman), the next request answers 401 and the app asks for a new code.
5. **Google review QR (ADR-117, ADR-120):** the QR button in the app's header opens a light full-screen page, sized to the screen so it never scrolls, to show the customer: "Enjoyed your visit?", the QR code for `https://g.page/r/CUifrqHWUSCvEAE/review` on a white card with the logo, five gold stars. The code is a pre-built SVG path (`src/components/lead-app/review-qr.ts`, made by `node scripts/make-review-qr.mjs`, which checks its own output), so it works offline and needs no QR library; the screen is kept awake while open where the phone allows it. To change the link, edit the script and rerun it.

## 4. API

Never cached; JSON only; no cookies.

| Request | Auth | Body | Answers |
|---|---|---|---|
| `POST /api/showroom/pair` | none | `{ "code": "123456" }` | `200 { token, salesman }`; `400` wrong or expired code; `429` too many wrong codes |
| `GET /api/showroom/leads` | `Bearer <token>` | | `200 { version, salesman, statuses[{value,label,asks[]}], interests[], waitingFor[], lostReasons[] }`; `401` |
| `POST /api/showroom/leads` | `Bearer <token>` | `{ clientId (UUID), status, interests?, waitingFor?, lostReason?, customerName?, customerPhone?, soldPrice?, advanceAmount? }` | `201 { created: true, lead }`; same clientId again `200 { created: false, lead }`; `400 { error, issues[{path,message}] }`; `401`; `413` over 8 KB |

- The salesman is always the phone's (a `salesman` in the body is ignored). The day is always today in Dhaka (a `date` in the body is refused).
- **Codes:** 6 digits from `crypto.randomInt`, stored as SHA-256, valid 15 minutes, single use (one conditional update), a new code for the same salesman cancels the unused one. **Attempt limit:** 10 wrong codes in 15 minutes pause connecting for everyone (table `ShowroomPairFailure`, rows older than a day cleared).
- **Tokens:** 32 random bytes (base64url, 43 characters), stored as SHA-256 only; last use written at most hourly.

## 5. Where it lives

- Rules and lists: `src/lib/showroom-leads.ts`; insights: `src/lib/showroom-lead-stats.ts`.
- Data: `src/server/repositories/showroom-lead.repo.ts` (counting), `showroom-device.repo.ts` (salesmen, phones, codes); services `showroom-lead.service.ts`, `showroom-device.service.ts`; actions `showroom-lead.actions.ts`, `showroom-device.actions.ts`; API plumbing `src/server/showroom-api.ts`.
- Routes: `src/app/api/showroom/{leads,pair}/route.ts`, `src/app/lead/page.tsx`, CSV `src/app/admin/(panel)/showroom/leads.csv/route.ts`.
- Admin UI: `src/components/admin/showroom/{ShowroomDayPanel,ShowroomLeadForm,ShowroomInsights,ShowroomPhonesPanel}.tsx`; app: `src/components/lead-app/{LeadApp,ReviewScreen}.tsx`, review QR `review-qr.ts` (generated by `scripts/make-review-qr.mjs`).
- Tests: `tests/unit/showroom-leads.test.ts`; e2e "showroom: log a customer in the admin, then from a connected phone" in `tests/e2e/admin-auth.spec.ts`.

## 6. Not built

- Columns from ADR-112 (product, follow-up date, source, budget, note) stay in `ShowroomLead`, unused and cleared on edit; dropping them is a later migration.
- No per-salesman PIN: the phone is the credential. Lost phone → remove it in the admin.
