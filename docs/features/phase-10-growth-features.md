# Phase 10: Product video, price options, customer reviews, showroom visitors

**Status:** Planned 2026-12-03 · **ADRs:** 102 (video), 103 (price options), 104 (reviews), 105 (showroom visitors)
**Owner's answers (2026-12-03):** price options as selectable chips; video in its own section; reviews collected on a dedicated page, shown in a homepage carousel with "View all reviews", and on product pages; showroom visitors as one record per salesman per day, sent from an Android app as a JSON list.

The project rules in `AGENTS.md` still hold: one Node process on shared hosting, no new runtime dependencies, Zod on every input, `requireAdmin()` in every admin action and page, revalidation after every mutation, phones first, and no autoplay carousels (the reviews carousel is manual). All four features need **additive migrations only** (new tables or nullable columns), so existing data and the current site keep working while they ship.

Build and ship order (one deploy each, smallest risk first): **10a Video → 10b Price options → 10c Showroom visitors → 10d Reviews.**

---

## 10a: Product video (ADR-102)

**Goal:** when a product has a YouTube video, the product page shows a "Watch it" section that plays it on demand.

**Data:** `Product.youtubeVideoId CHAR(11) NULL`. Only the 11-character video ID is stored, never a URL or embed code.

**Admin (product form, Media section):** a "YouTube video" URL field. It accepts the `watch?v=`, `youtu.be/`, `shorts/`, `embed/` and `live/` forms, and `parseYoutubeId()` in `src/lib/youtube.ts` extracts the ID. Any other host or a malformed ID gives a field error. A small thumbnail preview confirms the right video. Clearing the field removes it.

**Public (product page):**
- A section `h2` "Watch it", placed after the description and before "You may also like", only when an ID is set.
- **Lite embed:** the server renders a 16:9 button with the YouTube thumbnail (`https://i.ytimg.com/vi/<id>/hqdefault.jpg`, a lazy plain `<img>`), a play icon and the accessible name "Play video: <product title>".
  - On click, a tiny client component swaps in `<iframe src="https://www.youtube-nocookie.com/embed/<id>?autoplay=1&rel=0&modestbranding=1">` with a title, `allow="autoplay; encrypted-media; picture-in-picture"` and `allowfullscreen`.
  - Nothing from YouTube loads until the visitor taps, so page speed and privacy are unchanged.
- **Phones:** full-bleed like the gallery. **Desktop:** max width 960 px, centred.
- **JSON-LD:** a `VideoObject` (name, description, thumbnailUrl, embedUrl, uploadDate = the product's publishedAt) added to the product graph.

**Security:** the CSP gains `frame-src https://www.youtube-nocookie.com` and `img-src https://i.ytimg.com`. Nothing else changes.

**Tests:**
- Unit: `parseYoutubeId` covers every URL shape, plus bad hosts and IDs.
- E2E: the admin sets a URL on a product; the public page shows the button; clicking it inserts the iframe.

---

## 10b: Price options (ADR-103)

**Goal:** one product with several priced configurations, for example sofa sets 3+2+1, 3+2+2, 2+2+1 and 3+3, each with its own price and optional discount.

**Data:** a new table.
```prisma
model ProductPriceOption {
  id            Int     @id @default(autoincrement())
  productId     Int
  product       Product @relation(fields: [productId], references: [id], onDelete: Cascade)
  label         String  @db.VarChar(40)    // "3+2+1"
  price         Int                        // whole Taka
  discountPrice Int?                       // < price
  sortOrder     Int     @default(0)
  @@index([productId, sortOrder])
}
```
- A fourth price type, **"options"**, sits beside fixed / range / quote (ADR-076).
- When a product uses options, the service denormalises `regularPrice` and `discountPrice` from the **cheapest effective option**, and `effectivePrice` = that lowest effective price. Price sorting and the "On sale" filter keep working without query changes; a product counts as on sale if any option is discounted.
- `maxPrice` stays null.

**Admin (product form, Price section):**
- A segmented control: Fixed · Range · Options · On request.
- **Options:** a rows editor (label · price · sale price · reorder · remove), at most 12 rows and at least 2.
- Label suggestions for Sofas come from a datalist (3+2+1, 3+2+2, 3+3, 2+2+1, 3+1+1, 2+1+1, L-shape). Other categories use free text.
- **Validation:** labels unique per product (case-insensitive); a sale price must be below its option's price.

**Public:**
- **Cards and listings:** "From ৳X" (the cheapest effective price). A sale badge shows the best percentage off among the options.
- **Product page:** a `role="radiogroup"` of chips (44 px tall, labelled "Choose a set"), with the first option preselected.
  - Selecting a chip updates the price block (with strike-through on sale) and the WhatsApp/Messenger message ("… I'm interested in <title> (3+2+1, ৳X). <url>").
  - Small client island. Works without JS: the first option's price shows, and the chips are buttons that need JS, so a no-JS user still sees a price table under the chips via `<noscript>`.
- **JSON-LD:** an `AggregateOffer` with lowPrice, highPrice and offerCount.
- **Invoice maker:** unchanged. Product type-ahead entries stay free text; option labels can be typed into the item note. Wiring options into the invoice is out of scope here.

**Tests:**
- Unit:
  - Option schema rules: min/max rows, unique labels, discount below price.
  - Denormalisation: lowest effective price and the on-sale flag.
  - `getPriceInfo` "from" kind.
- E2E: create a product with 3 options; the card shows "From"; choosing a chip changes the price and the WhatsApp link text.

---

## 10c: Showroom visitors (ADR-105)

**Goal:** record each day's showroom walk-ins per salesman from the Android app, and analyse them in the admin.

> Superseded by ADR-116: counts now come from customers logged one by one in the salesmen's web app at /lead; the counts API below is retired. See docs/features/showroom-leads.md.

**Data:**
```prisma
model ShowroomVisit {
  id           Int      @id @default(autoincrement())
  day          DateTime @db.Date              // Dhaka calendar day
  salesman     String   @db.VarChar(60)       // display name as last sent
  salesmanKey  String   @db.VarChar(60)       // lower-cased, single-spaced: the match key
  visitors     Int                            // 0–10 000
  source       String   @db.VarChar(10)       // "app" | "admin"
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  @@unique([day, salesmanKey])
  @@index([day])
}
```
There is one row per salesman per day. Re-sending a salesman for the same day **updates** that row: this is the "update if requested" rule.

**API for the Android app** (route handlers under `src/app/api/showroom/`):

| Method & path | Purpose |
|---|---|
| `POST /api/showroom/visits` | Create or update a day's salesman counts |
| `GET /api/showroom/visits?date=YYYY-MM-DD` | The day's list and total (default: today, Dhaka) |
| `GET /api/showroom/summary` | Today / yesterday / this month / last month with % change |

- **Auth:** `Authorization: Bearer <SHOWROOM_API_KEY>`.
  - The key is a new optional env var (≥ 32 chars, validated in `src/lib/env.ts`) and is compared in constant time.
  - Without the variable the API answers 503, so the site still runs.
  - Wrong or missing key: 401. No cookies; JSON only; `Cache-Control: no-store`.
- **POST body** (Zod, ≤ 16 KB):
  ```json
  { "mode": "merge",
    "entries": [ { "salesman": "Karim", "visitors": 12 }, { "salesman": "Rahim", "visitors": 7 } ] }
  ```
  - **No `date` (owner, 2026-12-03):** the server always records today in Dhaka, so a wrong phone clock or a tampered request can't write to another day. A body with `date` gets 400. Past days are corrected by the admin only.
  - `entries`: 1–50 entries. Salesman names are 1–60 chars and are trimmed and single-spaced. Each `visitors` value is an integer 0–10 000. Duplicate names in one request are rejected.
  - `mode`:
    - `"merge"` (default): upserts the given salesmen and keeps the others.
    - `"replace"`: makes this list the day's complete list, deleting salesmen not in it.
  - Written in one transaction.
  - Response `200 { date, total, entries:[{salesman, visitors}] }`.
  - Errors: `400 { error, issues }`, `401`, `413`, `503`.
- **Abuse:** the key is the gate. The body size is checked before parsing. Failed auth is logged without the key.
- **Doc for the app developer:** `docs/features/showroom-visitors-api.md` with curl examples.

**Admin (`/admin/showroom`, sidebar "Showroom", desktop-first like other admin pages):**
- **KPI strip:**

  | Card | Compared with |
  |---|---|
  | Today | yesterday |
  | Yesterday | the day before |
  | This month (to date) | the same number of days of last month |
  | Last month | the month before |

  Each card shows the total and a ▲/▼ % change (green or red, with the sign in text so colour is never the only signal). It shows "—" when the previous period is 0.
- **Month chart:** a premium daily bar chart (inline SVG, no chart library) for the selected month, with the month's daily average as a hairline, hover/focus tooltips, and a month picker (‹ Dec 2026 ›).
- **Day panel:** a date picker plus the list of salesmen for that day, built dynamically from the data and sorted by visitors, each with a share-of-day bar and %, and the day's total.
- **Month leaderboard:** the salesmen ranked by total for the month, with their average per day worked.
- **Manual corrections:** "Edit day" opens the same salesman/visitors rows (the merge/replace logic is shared with the API, with `source = "admin"`).
- **Dashboard home:** a small "Showroom today" card linking to the page.

**Metrics service:**
- `showroom.service.ts` reuses `percentChange` and the Dhaka day helpers from the analytics code.
- Month windows use Dhaka month starts (`dhakaMonthStarts`, already used by invoices).

**Tests:**
- Unit: entry schema and name normalising; merge vs replace planning; the four KPI windows and % change, including month-to-date alignment at month ends (31 → 30, February).
- Route tests: 401 / 503 / 413 / 400 / 200, and idempotent re-POST.
- E2E: an admin page with seeded data shows the totals.

---

## 10d: Customer reviews (ADR-104, lifts the "reviews" exclusion in AGENTS.md §5)

**Goal:** collect reviews from customers, moderate them, and show the good ones to build trust.

**Data:**
```prisma
enum ReviewStatus { PENDING APPROVED REJECTED }

model Review {
  id          Int          @id @default(autoincrement())
  name        String       @db.VarChar(60)
  productId   Int?                                  // optional: the product the customer picked
  product     Product?     @relation(fields: [productId], references: [id], onDelete: SetNull)
  rating      Int          @db.TinyInt              // 1–5
  message     String       @db.VarChar(1000)        // plain text, rendered escaped
  status      ReviewStatus @default(PENDING)
  isFeatured  Boolean      @default(false)           // shown in the homepage carousel
  source      String       @db.VarChar(10)           // "customer" | "admin"
  ipHash      String?      @db.Char(16)              // HMAC(day + IP), rate limiting only
  approvedAt  DateTime?
  createdAt   DateTime     @default(now())
  updatedAt   DateTime     @updatedAt
  @@index([status, approvedAt])
  @@index([productId, status])
  @@index([ipHash, createdAt])
}
```

**Collect page `/review`** (also `/review?product=<slug>` to preselect a product). It is fast, warm and encouraging:
- **Look and feel:** a Server Component page with one small client island (the star picker and form state). It is `noindex` (it's a form, not content) and is linked from product pages, the reviews page, the footer and a showroom QR code.
- **Headline and stars:** "How was your Artifex experience?", with a short thank-you line. Five large stars (48 px) carry live labels: 1 "Not great" … 4 "Loved it" … 5 "Absolutely perfect". The stars are a keyboard radio group.
- **Fields:**
  - Name.
  - "Which piece did you buy? (optional)": a native `<select>` grouped by category (fast, accessible).
  - Message (10–1000 chars), with tap-to-add prompt chips ("Quality", "Comfort", "Delivery", "Service") that append a starter phrase.
- **Submit:** one "Share my review" button.
- **Success state:** "Thank you! Thank you for sharing your experience with Artifex. It means a lot to a small workshop like ours." (ADR-108: the message never mentions approval), with links back to the shop.
- **Spam defence (no CAPTCHA, no new dependency):**
  - A hidden honeypot field.
  - A signed timestamp from page render: submissions faster than 3 s or older than 2 h are rejected silently.
  - At most 3 reviews per IP hash per day.
  - Zod limits on every field. Links in the message are allowed as text but never rendered as links.
- **Action:** a public Server Action `submitReviewAction`. This is the one public mutation, so it does not call `requireAdmin`. It stores the review as **PENDING** and revalidates nothing public.

**Public display (approved reviews only):**
- **Homepage section "What our customers say"** (after the category rails):
  - **Carousel:** a manual scroll-snap carousel (no autoplay, swipe on phones, ‹ › buttons from md). Premium cards: stars, quote in the serif face, name, and the product name linked when set.
  - **Which reviews:** the reviews the admin marks **Featured** (max 12); if none are featured, the latest 8 approved reviews with 4–5 stars.
  - **Header:** the average rating and count, plus "View all reviews" → `/reviews`.
  - The section is hidden when there are no approved reviews.
- **`/reviews` page:** the average, the count and the 5→1 distribution bars; a "Write a review" button; a paginated grid of 12 per page, newest first (filter chips by stars are a later option).
- **Product page:** when the product has approved reviews:
  - a "★ 4.8 · 12 reviews" link under the title, jumping to a "Reviews" section (latest 6, "See all" → `/reviews?product=<slug>`);
  - a "Write a review" link → `/review?product=<slug>`;
  - JSON-LD `aggregateRating` plus up to 5 `review` items on the Product.

  Reviews not tied to a product never go into Product JSON-LD, per Google's self-serving review policy.
- **Caching:** tags `reviews` and `product:<slug>`. Approving, editing, featuring or deleting a review revalidates them and `home`.

**Admin (`/admin/reviews`, sidebar "Reviews" with a pending-count badge):**
- **Tabs:** Pending (default when any) · Approved · Rejected · All.
- **Row:** stars, name, product, message preview, date, and source (Customer/Admin).
- **Actions:** approve, reject, ★ Feature toggle (approved only, at most 12), edit (fix typos, change product or rating), delete with confirmation.
- **"Add review":** the admin enters a review received offline (name, product, rating, message, date). It is saved as APPROVED with `source = "admin"`.
- **Dashboard home:** "N reviews waiting" card.

**Tests:**
- Unit: review schema; spam rules (honeypot, timing, daily limit); the featured fallback query; average and distribution maths.
- E2E:
  - Submit on `/review`: the success state shows, and the public page does not show it.
  - The admin approves it: it shows on `/reviews` and on the product page.
  - Feature toggle: it shows on the homepage.

---

## Cross-cutting

- **Docs to update per feature:** 04 (schema), 06 (public feature), 07 (admin), 08 (caching, JSON-LD), 09 (CSP, API key, public form), 10 (new env var `SHOWROOM_API_KEY` in hosting and GitHub secrets), 02 (routes), AGENTS.md §5 (reviews now in scope).
- **Performance:** the client additions are the lite-embed button (< 1 KB), the option chips, the star picker/form and the carousel buttons (scroll-snap does the work). There is no new dependency.
- **Accessibility:** star and option pickers are radio groups; the carousel is a region with labelled previous/next buttons and is fully keyboard scrollable; % changes show their sign in text.
- **Risk notes:**
  - Reviews add the first public write path (spam). It is mitigated above, and every review waits for approval.
  - The Android API is reachable from the internet, protected only by its key. The key can be rotated by changing the env var.

**What we need from the owner:** the Android app developer must receive `SHOWROOM_API_KEY` and `showroom-visitors-api.md`. A printed QR code to `/review` for the showroom counter is optional.

## Implementation notes (2026-12-03)
- 10b: "on sale" for an options product means its cheapest option has a sale price (the product's own price fields mirror the cheapest option).
- 10d: no signed time token; the form sends the time spent on it (`elapsed`) and a hidden honeypot, which is enough at this traffic. Bots get the same thank-you and nothing is stored.
- 10d: an admin-added review for a product refreshes that product's page cache.
