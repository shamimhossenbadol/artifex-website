# Showroom visitor leads

**Status:** Built 2026-12-05 (ADR-112). This file is the reference for the admin page and the Android app's API.
**Extends:** ADR-105 (showroom visitor counts) and ADR-107/109 (showroom page).

## 1. Goal

Today each salesman only reports **how many** people walked in. The owner wants to know **who** they were, **what** they came for, and **what happened**: sold, coming back, or lost, and if lost, **why**. That turns the showroom page into a sales tool:

- What sells and what doesn't (interest by category).
- Why sales are lost (price? size? fabric not available?) so stock, pricing and ads can change.
- Who to call back today (follow-ups due).
- Which salesman converts best, and where visitors heard of Artifex (to judge the Facebook ads).

It must be **fast on the shop floor**: a salesman logs a visitor in about 10 seconds on the phone app, with taps, not typing.

## 2. One visitor entry ("lead")

A lead is one walk-in **group** (a couple or family counts as one lead with a head count).

| Field | Required | Input | Notes |
|---|---|---|---|
| Salesman | yes | picker (recent names) | who served them |
| Visitors | yes | stepper, default 1 (1–20) | people in the group; feeds the daily visitor totals |
| Customer name | no | text | |
| Phone | no | phone keypad | Bangladeshi mobile, checked; needed for a follow-up |
| Interested in | yes | chips, more than one allowed | Sofa · Bed · Dining · Chair · Wardrobe & storage · Curtain · Chandelier & lighting · Other |
| Product | no | catalogue suggestions or free text | `productId` links a catalogue product; `productName` keeps the name (free text when it isn't in the catalogue). For Sold / Advance paid this is the product sold |
| Lead status | yes | 6 big buttons (§3) | opens the matching extra fields |
| Heard about us | no | chips | Passing by · Facebook · Instagram · Google / Maps · Friend or family · Returning customer · Website · Other |
| Budget | no | chips | Under ৳25k · ৳25–50k · ৳50k–1 lakh · ৳1–2 lakh · Over ৳2 lakh |
| Note | no | text, 500 chars | |

### Extra fields by interest (shown only when that chip is on)

**Furniture** (Sofa, Bed, Dining, Chair, Wardrobe):
- Room: Living · Bedroom · Dining · Kids · Office
- Material: Segun (teak) · Mehogoni · Oak · Engineered wood · Fabric · Leatherette
- Size (one list): Sofa 2 · 3 · 3+2 · 3+2+1 · L-shape; Bed single · semi-double · queen · king; Standard · Custom size

**Curtain:**
- Windows (number)
- Fabric: Blackout · Sheer · Velvet · Linen · Jacquard · Not sure
- Fitting: Track · Rod · Not sure
- **Home measurement visit needed** (yes/no); when yes: preferred date

## 3. Lead statuses and the fields each one opens

| Status | Meaning | Opens |
|---|---|---|
| **Sold** | Bought today | Amount (৳) · Invoice no. (optional) · Delivery date |
| **Advance paid** | Ordered, paid an advance | Advance (৳) · Total (৳) · Delivery date |
| **Hot** | Very likely, will decide within days | Follow-up date (default +2 days) · Contact by: Call / WhatsApp |
| **Follow-up** | Interested, needs time | Follow-up date (default +7 days) · Contact by · What they're waiting for: Family decision · Salary / budget · Comparing shops · Home measurement · Other |
| **Just browsing** | No real intent today | — |
| **Lost** | Won't buy from us | **Reason** (required, one): Price too high · Size didn't fit · Design not found · Colour / fabric not available · Delivery too slow · Quality concern · Bought elsewhere · Just comparing · Custom request we can't do · Other. Plus **Competitor** (optional text) and **What would have won them** (optional text) |

- Hot and Follow-up need a phone number (asked for when picked).
- A lead's status can change later (Follow-up → Sold), from the app or the admin; the history is kept (date, old → new status, who).
- Every list above lives in one file (`src/lib/showroom-leads.ts`) and is **served to the app** (§5), so the owner can add a reason or a fabric without an app update.

## 4. Admin (Showroom page)

- **Day panel**: the day's leads under the salesmen, each with a status pill; **Add lead** opens a drawer with the same form as the app (conditional fields).
- **New "Leads" panel** (follows the explorer's period, salesman and compare settings):
  - Funnel: Visitors → Leads → Hot/Follow-up → Sold, with conversion %.
  - **Follow-ups due** today and overdue, with Call / WhatsApp buttons and "Mark sold / lost".
  - **Lost reasons** bar chart (what to fix), **Interest by category**, **Heard about us** (are the ads bringing people in?), **Budget** spread.
  - Salesman table gains Leads, Sold and Conversion %.
  - Leads list with filters (status, interest, salesman, has phone) and CSV export.
- **Leads count for their salesman.** Adding a lead adds its head count to that salesman's visitor count for the day (same transaction); editing moves the difference, deleting takes it off. A count sent the old way (counts API or Edit day) can't go below the head count of that salesman's leads that day. So an app that logs leads should not also send those people as counts.
- **Built:** Leads panel (day), Add/Edit side sheet, Follow-ups due, Leads & sales analytics with CSV export (`/admin/showroom/leads.csv?from=&to=`). Not built yet: a full leads list with filters (use the CSV) and the 2-year anonymisation in §7.

## 5. API for the app (same key, same rules as ADR-105)

All under `/api/showroom`, `Authorization: Bearer <SHOWROOM_API_KEY>`, JSON, never cached, the server sets the day (today in Dhaka).

| Method & path | Purpose |
|---|---|
| `GET /api/showroom/leads/{id}` | One lead. |
| `GET /api/showroom/lead-options` | Every list (statuses with their fields, reasons, interests, sources, budgets, furniture/curtain options) with stable `value`s and display labels. The app builds its form from this, and caches it with `version`. |
| `POST /api/showroom/leads` | Create a lead. Carries a `clientId` (UUID made by the app): sending the same `clientId` again returns the existing lead instead of a duplicate, so offline queues can retry safely. |
| `PATCH /api/showroom/leads/{id}` | Change status or details (e.g. Follow-up → Sold). Only fields sent change. |
| `GET /api/showroom/leads?date=&status=&salesman=` | One day's leads (default today), newest first. |
| `GET /api/showroom/follow-ups?salesman=` | Hot and Follow-up leads due today or overdue. |
| `DELETE /api/showroom/leads/{id}` | Remove a mistake (today's leads only from the app; the admin can delete any). |

Example `POST` body:

```json
{
  "clientId": "6f1c2b0e-8a3d-4c55-9f7e-1d2a3b4c5d6e",
  "salesman": "Karim",
  "visitors": 2,
  "name": "Mr. Hasan",
  "phone": "01711111111",
  "interests": ["sofa", "curtain"],
  "productId": 42,
  "status": "lost",
  "lost": { "reason": "price_high", "competitor": "Road 5 shop", "wouldWin": "10% discount" },
  "source": "facebook",
  "budget": "50k_1l",
  "furniture": { "room": "living", "material": "segun", "size": "sofa_3_2" },
  "curtain": { "windows": 3, "fabric": "blackout", "fitting": "track", "measureVisit": true, "measureDate": "2026-12-08" },
  "note": "Liked the grey fabric"
}
```

Validation is one Zod schema shared by the API and the admin form (`src/lib/showroom-leads.ts`): unknown values are refused with the same `400 { error, issues: [{ path, message }] }` shape as the counts API; the status-specific block must match the status (`sold.amount`, `advance.advance`, `lost.reason` are required for those statuses; blocks for other statuses are dropped). `hot` and `follow_up` need `phone`; `followUp.date` defaults to today +2 / +7 days. `advance` is `{ advance, total?, deliveryDate? }`; `sold` is `{ amount, invoiceNo?, deliveryDate? }`; `followUp` is `{ date?, contactBy?, waitingFor? }`. Phones are normalised to `01XXXXXXXXX` (`+880…` accepted). Amounts are whole taka.

### Responses

| Request | Success | Errors |
|---|---|---|
| `POST /leads` | `201 { created: true, lead }`; the same `clientId` again: `200 { created: false, lead }` (nothing changes) | `400` invalid (with `issues`), `401` key, `413` body over 8 KB, `500` |
| `GET /leads` | `200 { date, count, visitors, leads[] }` | `400` bad date (future or > 400 days back) or filter |
| `PATCH /leads/{id}` | `200 { lead }`. Send only the fields to change; a top-level block (e.g. `sold`) is replaced whole. Changing `visitors` or `salesman` moves the count. | `400` invalid, `403` not today's and not an open Hot/Follow-up lead, `404` |
| `DELETE /leads/{id}` | `200 { deleted: true }`; the visitors come off the count | `403` not today's, `404` |
| `GET /follow-ups` | `200 { date, count, leads[] }`, oldest due first (max 100) | |

A `lead` is: `id, clientId, day, salesman, salesmanKey, visitors, name, phone, interests[], productId, productName, product { title, slug } | null, status, amount, lostReason, followUpAt, source, budget, note, details { sold?, advance?, followUp?, lost?, furniture?, curtain? }, createdBy, createdAt, updatedAt`.

## 6. Data (MariaDB, one migration)

- `ShowroomLead`: id, `clientId` (unique), day, salesman + salesmanKey, visitors, name, phone, interests (JSON array), productId (nullable, `SET NULL` when the product is deleted), status, `details` (JSON: the status block and the furniture/curtain fields), source, budget, followUpAt (indexed), amount, note, `createdBy` ("app" | "admin"), createdAt, updatedAt. Indexes: (day), (status, followUpAt), (salesmanKey, day).
- `ShowroomLeadEvent`: leadId, from → to status, at, by. For the history and the funnel.
- JSON columns keep the option-specific fields flexible (new curtain fields need no migration); everything we filter or chart on is a real column.

## 7. Privacy

Names and phone numbers are customer data: admin and API key only, never on the public site, excluded from any public JSON. The CSV export is admin-only. Leads older than 2 years can be anonymised (name and phone removed, numbers kept), the same idea as the 60-day invoice cleanup (ADR-095).

## 8. Questions for the owner (built with the defaults; PROGRESS open question 18)

1. **Phone number:** optional on every lead, required for Hot and Follow-up. *(built this way)*
2. **Statuses:** the six in §3. *(built this way; merging Hot and Follow-up later is a data update)*
3. **Totals:** leads add to the salesman's count, and a count sent the old way can't go below the leads. *(built this way)*

## 9. Where it lives

- Options, schema: `src/lib/showroom-leads.ts`; analytics and CSV helpers: `src/lib/showroom-lead-stats.ts`.
- Data: `src/server/repositories/showroom-lead.repo.ts` (count adjustments), `src/server/services/showroom-lead.service.ts`, actions in `src/server/actions/showroom-lead.actions.ts`.
- API: `src/app/api/showroom/{lead-options,leads,leads/[id],follow-ups}/route.ts`.
- Admin: `src/components/admin/showroom/ShowroomLeadsPanel.tsx`, `ShowroomLeadForm.tsx`, `ShowroomLeadStats.tsx`; CSV `src/app/admin/(panel)/showroom/leads.csv/route.ts`.
- Tests: `tests/unit/showroom-leads.test.ts`, e2e "showroom leads" in `tests/e2e/admin-auth.spec.ts`.
