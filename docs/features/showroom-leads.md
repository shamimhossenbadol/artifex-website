# Showroom visitor leads — plan (proposed, not built)

**Status:** Proposed 2026-12-05, waiting for the owner's go-ahead (would become ADR-112).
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
| Product | no | search from the catalogue | links to a real product when they pointed at one |
| Lead status | yes | 6 big buttons (§3) | opens the matching extra fields |
| Heard about us | no | chips | Passing by · Facebook · Instagram · Google / Maps · Friend or family · Returning customer · Website · Other |
| Budget | no | chips | Under ৳25k · ৳25–50k · ৳50k–1 lakh · ৳1–2 lakh · Over ৳2 lakh |
| Note | no | text, 500 chars | |

### Extra fields by interest (shown only when that chip is on)

**Furniture** (Sofa, Bed, Dining, Chair, Wardrobe):
- Room: Living · Bedroom · Dining · Kids · Office
- Material: Segun (teak) · Mehogoni · Oak · Engineered wood · Fabric · Leatherette
- Size: Sofa seats (2 · 3 · 3+2 · L-shape · 3+2+1) or Bed size (Single · Semi-double · Queen · King); other items "Standard · Custom size"

**Curtain:**
- Windows (number) and Rooms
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
- **Visitor totals stay as they are.** A salesman's count for a day becomes the larger of the count sent the old way and the sum of their leads' head counts, so the old counts API keeps working and nothing is counted twice.

## 5. API for the app (same key, same rules as ADR-105)

All under `/api/showroom`, `Authorization: Bearer <SHOWROOM_API_KEY>`, JSON, never cached, the server sets the day (today in Dhaka).

| Method & path | Purpose |
|---|---|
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
  "furniture": { "room": "living", "material": "segun", "sofaSeats": "3+2" },
  "curtain": { "windows": 3, "fabric": "blackout", "fitting": "track", "measureVisit": true, "measureDate": "2026-12-08" },
  "note": "Liked the grey fabric"
}
```

Validation is one Zod schema shared by the API and the admin form: unknown values are refused with the same `400 { error, issues[] }` shape as today; the status-specific block must match the status (a `lost` lead needs `lost.reason`, a `sold` lead needs `sold.amount`).

## 6. Data (MariaDB, one migration)

- `ShowroomLead`: id, `clientId` (unique), day, salesman + salesmanKey, visitors, name, phone, interests (JSON array), productId (nullable, `SET NULL` when the product is deleted), status, `details` (JSON: the status block and the furniture/curtain fields), source, budget, followUpAt (indexed), amount, note, `createdBy` ("app" | "admin"), createdAt, updatedAt. Indexes: (day), (status, followUpAt), (salesmanKey, day).
- `ShowroomLeadEvent`: leadId, from → to status, at, by. For the history and the funnel.
- JSON columns keep the option-specific fields flexible (new curtain fields need no migration); everything we filter or chart on is a real column.

## 7. Privacy

Names and phone numbers are customer data: admin and API key only, never on the public site, excluded from any public JSON. The CSV export is admin-only. Leads older than 2 years can be anonymised (name and phone removed, numbers kept), the same idea as the 60-day invoice cleanup (ADR-095).

## 8. Questions for the owner

1. **Phone number:** optional on every lead, required for Hot and Follow-up (recommended)?
2. **Statuses:** are the six in §3 right, or should "Hot" and "Follow-up" be one?
3. **Totals:** OK that visitor totals take the larger of the old count and the leads' head counts (so both apps can run during the switch)?

## 9. Build order (one deploy each)

1. Schema, option lists, Zod, service and the API with tests, plus this doc as the API reference for the app developer.
2. Admin: leads in the Day panel, the Add/Edit drawer, follow-ups due.
3. Admin: Leads panel analytics (funnel, lost reasons, interests, sources) and CSV export.
