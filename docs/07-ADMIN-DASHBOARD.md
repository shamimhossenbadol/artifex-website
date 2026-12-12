# 07 — Admin Dashboard

URL: `/admin` (login at `/admin/login`). The dashboard is `noindex`, uncached, and **excluded from the sitemap and blocked in robots.txt**.

## 1. Accounts & authentication

- **One predefined admin** is created by the seed from `ADMIN_EMAIL` + `ADMIN_INITIAL_PASSWORD` with `mustChangePassword = true`. There is **no sign-up page**.
- **First login** redirects to `/admin/account/password` and blocks every other admin route until the password is changed.
- **Change password** (`/admin/account`): current password, new password, and confirmation.
  - Rules: ≥ 10 characters, not equal to the current password, not equal to the email, and not in a small blocklist of common passwords.
  - On success: hash with bcrypt (cost 12), set `mustChangePassword=false`, **increment `sessionVersion`** (logs out other devices), and re-issue the current session.
- The admin can also change their display name and email (email change requires the current password).
- **Forgot password / lockout recovery:** no email flow (shared hosting mail is unreliable, and email-based reset adds attack surface). Instead there's a CLI over cPanel Terminal/SSH:
  `npm run admin:reset-password -- --email admin@…`, run from a developer machine through the SSH DB tunnel (ADR-030; prompts for a new password, sets `mustChangePassword=true`, bumps `sessionVersion`, clears the lockout). This is documented in 10 §8.
- The schema allows more admins later, but v1 has no UI to add them (out of scope; it can be enabled later with the same table).

Session and security mechanics are in `09-SECURITY-GUIDELINES.md` §2.

## 2. Layout

- Left sidebar (collapsible to a drawer on mobile): Dashboard · Products · Categories · Blog · Homepage · Challan · Invoice · Settings · Account · "View site ↗" · Logout.
- Top bar: page title, primary action button (e.g. "New product"). Compact (ADR-093): one line, no gold rule, no intro text on section pages; the sidebar shows the wordmark and links only (no "Admin" badge or "Manage" label).
- It uses the same tokens as the public site, with a denser layout (Inter 14 px, `bg-surface` panels on `bg-bg`).
- Must be usable on a phone (the owner may update products from mobile). Tables become stacked cards below md.

## 3. Screens

### 3.1 Dashboard
- No welcome heading or intro (ADR-093): the page opens on the warnings and visitor numbers (the h1 "Dashboard" is screen-reader only).
- Counts: published/draft products, categories, published posts.
- Quick links: Add product, Write post, Edit homepage.
- "Recently updated products" (5).
- **Visitors & inquiries (ADR-040):** period switch Today / Yesterday / 7 / 30 / 90 days (`?range=today|yesterday|7|30|90`, default 30; Today and Yesterday are Dhaka calendar days, ADR-079); KPI cards with the change vs the previous period (Today: vs the same time yesterday; Yesterday: vs the day before): visitors (unique per day), page views, product views, inquiries, WhatsApp / Messenger / call taps, inquiry rate; lists: most viewed products, most inquired products, top pages. Signed-in admin visits aren't counted.
- Warnings: customer reviews waiting for approval (ADR-104), products without images, the WhatsApp number not set, no hero photos.

### 3.2 Products
- **List:** search by title, filter by category/status/flags, and sort by updated/price, in one compact toolbar above the list; a dropdown applies as soon as it changes and the search applies on Enter (ADR-093). Columns: thumb, title, category, price, status, flags (Popular, New), updated. Row actions: Edit, View, Duplicate, Delete (with confirmation). Paginated at 20.
- **Status switch (ADR-056):** each row has a Draft/Published switch that changes the status straight from the list (optimistic, with a toast; same publish-date rule and cache revalidation as the form).
- **Create/Edit form** (one page with sections; Save in a sticky top bar, top right, ADR-059):
  1. *Basic info*: title, slug (auto, editable), category, full description (Markdown textarea with a toolbar: bold, italic, heading, list, link, and preview tab), search keywords (comma-separated synonyms).
  2. *Pricing*: choose **Fixed price** (price + optional discount), **Price range** (From / To, for when the exact price shouldn’t be shared) or **No price** (custom-quote card), with a live preview ("৳ 38,675 ~~৳ 45,500~~ -15%" or "৳ 40,000 – ৳ 60,000") (ADR-076).
  3. *Images*: drag & drop multi-upload (max 5: 1 main + 4 gallery, ADR-041; originals up to 40 MB each, shrunk in the browser to ≤ 2400 px before upload (ADR-058), JPEG/PNG/WebP), per-file upload progress, move up/down, "Set as main photo" (primary: cards, listings, sharing), alt text per image (required), and delete. Gallery photos show only on the product page.
  4. *Specifications*: repeatable label/value rows, reorderable, added with "Add specification" (no Quick add buttons, ADR-062). SKU, Material and Dimensions are specification rows (ADR-059). **Dining Tables** start with 12 default rows (Product Name, Product Type, Material, Tabletop, Seating Capacity, Number of Chairs, Chair Upholstery, Surface Finish, Color & Design, Style, Room Type, Usage) and **Sofas** with 11 (Product Type, Frame Material, Upholstery, Foam, Legs, Seating Configuration, Seater Dimensions, 1 Seater Dimensions, Sofa Width, Pillow Filling, Pillow Quantity; ADR-075). Five sofa rows come prefilled (ADR-100): Frame Material "Gorjon Wood and Board", Upholstery "Premium Artificial Leather", Foam "Super Soft Foam", Legs "Imported Legs", Pillow Filling "Fiber Cotton Pillow"; edit them when a sofa differs. Rows are removable, but every row that stays needs a value. Switching category still swaps the default rows while every value is empty or a preset value.
  5. *Visibility*: status (Draft/Published), Popular (ranks search and related products), New arrival (badge + homepage New arrivals). Featured and home sort order were removed (ADR-042).
  6. *Search engines*: SEO title (optional, falls back to "{Title} — {Category}") and **SEO description** (required, up to 300, stored as `shortDescription`; ADR-060), with counters and a Google-style preview. Used for Google and Facebook/WhatsApp link previews only, never shown on the product page.
- Validation errors show inline and in a summary at the top. A failed save keeps the form state.
- Unsaved-changes guard (`beforeunload`).
- "Duplicate" copies everything except the slug and images as a Draft.
- **As built (ADR-034):** photos are added on the edit page after the first save ("Save and add photos"), in a Photos panel that saves on its own, outside the details form. Reorder uses move up/down buttons (not drag), upload progress is a per-file status (waiting / uploading / uploaded / failed) rather than a byte percentage, and new photos get the product title as default alt text. Specs reorder with up/down buttons. Colours were removed (ADR-054).
- **After saving (ADR-054):** creating or editing a product returns to the product list with a toast; photos are added by opening the product from the list.

### 3.3 Categories
- List with move up/down buttons (saves `sortOrder`; ADR-033 replaces drag-to-reorder), switches for Active and Show on home, and a product count.
- Form: name, slug (blank = derived from the name), description, image (with "Remove the current image"), Active, Show on home, SEO fields.
- Delete is blocked while products exist: the row shows "View products" (link to the filtered product list) instead of Delete, and the server refuses with a message.
- Renaming a category recomputes `searchText` for its products (04 §4).

### 3.4 Blog
- List: title, status, published date, updated; newest first, no search or filter (only a few posts, ADR-093).
- Form: title, slug, excerpt, cover image + alt, author name (defaults to the admin's name), tags, content (Markdown editor with preview and "Insert image"), status, publish date (editable for back-dating), SEO.
- **As built (ADR-036):** the publish date can be today or earlier, never in the future (no scheduling). "Insert image" uploads one photo to R2 (`blog/` folder) and inserts `![Describe the image](blog/…)`; images removed from the Markdown are deleted from R2 when the post is saved, and all of a post's images when it is deleted. Blank cover description uses the title.

### 3.5 Homepage
- **Hero (ADR-130):** only the page heading (not shown on the page; screen readers and search engines read it). The hero is image-only, so the eyebrow, subheading and button fields and the preview card are gone; their saved values pass through as hidden inputs and only the no-photo fallback hero uses them.
- **Hero photos (ADR-039):** 2400 × 1200 px (2:1); the hero is 2:1 on every screen, so the whole image shows on phones and computers (ADR-133). Up to 5 slides managed like product photos (multi-upload queue, alt text, move up/down, delete; changes save immediately).
- **Promo banners:** list + form (image, image description, optional link, active, date range, order). Image only (ADR-093): no title, subtitle or link text in the form or on the site; the image description is the alt text and is stored as the title.
- ~~Featured content~~: not built (7f skipped); the Featured/Most loved rails were removed (ADR-035) and the Featured flag dropped (ADR-042).
- **Home categories:** shortcut to the category ordering and visibility.

### 3.6 Settings (tabs)
- *Business*: name, tagline, about short, about page content.
- *Contact*: phone, WhatsApp number (validated, with a "Test link" button that opens wa.me), email, default WhatsApp message, product message template (with placeholder help and a preview).
- *Location*: address, city, map embed URL (with paste help: Google Maps → Share → Embed a map → copy the `src`), directions link, lat/lng, opening hours editor (rows: days, open, close, closed).
- *Social*: Facebook (prefilled with the brand page), Instagram, YouTube.
- *SEO*: default title, description, default OG image.
- *Tracking* (ADR-040): Meta (Facebook) Pixel ID, digits only; the site adds the pixel code itself. Empty turns it off.

### 3.7 Account
- Profile (name, email) and change password (see §1). Logout everywhere (bumps `sessionVersion`).

### 3.8 Delivery challan (ADR-046)
> Printing and required fields for the challan and the invoice: `docs/features/print-sheets.md` (ADR-128). Read it before changing either page.

- **Route:** `/admin/challan` ("Challan" in the sidebar). Requires admin like every admin page.
- **Form:** a **Challan | Gate Pass** segmented switch at the top (ADR-098; Challan by default, kept by Clear) that sets the printed title and the Print button; customer name, phone, delivery address; items (product picked from a type-ahead list of all products, or any free text; optional note such as size or finish; quantity above 0 up to 999 with at most two decimals; a unit from the invoice's list, pcs by default; up to 10 rows); date (pre-filled from the request time in Dhaka, editable); salesman name; optional driver details (ADR-066): a "Print driver details under the items" checkbox, off by default, that reveals driver name, driver phone and vehicle number (all optional). No challan number and no general notes section.
- **Preview:** a live sheet of exactly one A4 page (210 × 297 mm) in the letterhead style of the shop's printed paper: logo with tagline left (24 mm tall); address, "Cell: 01757758388, 01716498858" and "Email: artifexdecoryourdreams@gmail.com" right in body-size text (`CHALLAN_LETTERHEAD`); brand-red rule; faint logo watermark; "Delivery Challan" or "Gate Pass" (ADR-098: serif at the h2 size like the invoice title, no red accent bar) with Salesman and Date beside it as labelled blocks split by a hairline; "Delivered to" rows with the label left, the value right and a dotted leader between (Customer Name, Phone Number, Customer Address); items table (item · note, Qty, Unit) with the total quantity and its unit, printed only when every item has the same unit (ADR-098); when driver details are on, a "Driver & vehicle" row under the items with three columns (Driver name, Driver phone, Vehicle number), each value on a dotted line and left blank when empty so it can be written in by hand; customer and salesman signature lines (salesman name under the line); the website on a brand-red band across the foot of the page.
- **One page only:** the form measures the preview; if the content would run past the page (long address, long item notes or many items) it says "Too much for one A4 page…" and printing is blocked. About 9 items with notes fit (7 with driver details on), more without notes.
- **Print:** "Print challan" checks the required fields (name, phone, address, ≥ 1 item, valid quantities, date), showing each error under its field (ADR-128), and calls `window.print()`. Only the sheet prints (one print copy under `<body>`, added only while the page is on screen, ADR-128; print CSS hides everything else and keeps background colours; the copy stays in the normal flow at the full page width and just under one A4 page tall; `PrintPageStyle` asks for A4 with no margins, ADR-113/ADR-114; the band's shadow covers the last half millimetre and the invoice re-renders nothing while printing, ADR-115). Always exactly one page; the red band spans the full width at the bottom.
- **Nothing is stored:** no server action, no table, no browser storage. Printing keeps the form (reprint or adjust freely); only "Clear" empties it (ADR-073).

### 3.9 Invoice (ADR-067)
- **Route:** `/admin/invoice` ("Invoice" in the sidebar). Requires admin. Built and printed in the browser; the form stays filled until "Clear" (ADR-073). **Saved invoices (ADR-094, replaces "nothing stored"):** every Print opens the print dialog straight from the tap and, once the dialog has closed, saves the form (invoices and quotations) to the `Invoice` table (ADR-111, ADR-115; saving first could print a blank page); a save that finishes after Clear or a reopen doesn't attach to the new form; printing again updates the same record until "Clear" starts a new one. A failed save shows a toast but doesn't block printing. Header (ADR-095, ADR-096): title on the left, a row of **seven dots growing towards the centre** (4, 6, 8, 10, 8, 6, 4 px, ADR-097) where only the **4th, largest dot is a button** (accessible name "Saved invoices"), and a one-line counts pill at the end (invoices this month and last month; Dhaka months; quotations not counted; on phones the pill takes its own line). The 4th dot opens a wide, rounded search bar with no heading (search icon, field, Find button; dialog name "Find a saved invoice"; no focus border or glow, ADR-097): type an invoice number, customer name or phone. Up to 6 digits is tried as an invoice number first, otherwise (or when no number matches) the name or phone; the most recently printed match loads straight into the form (no list or preview), e.g. to add a re-advance and reprint. A miss shows "No saved invoice found." Saved records not printed or changed for **60 days** are deleted automatically (on the next save or reopen). Hidden by design, not secured beyond the admin login. A segmented **Invoice | Quotation** switch at the top of the form (ADR-092; Invoice by default, kept by Clear) sets the sheet title, the "Invoice no." / "Quotation no." label and the Print button; everything else is the same.
- **Form:** customer name (required), phone and address (optional); any number of items (ADR-085; the one-page check warns): description (product type-ahead or any text), quantity (up to two decimals), unit (picked from pcs, set, feet, inch, yds, meter, sft, rft, kg, pleat; ADR-082, ADR-124), unit price (৳, up to two decimals), line total shown; discount and advance paid (optional) with a live Subtotal / Amount due summary; date (pre-filled, Dhaka) and optional invoice number.
- **Sheet:** the same letterhead, watermark and red website band as the challan (`components/admin/print/Letterhead.tsx`); a large "Invoice" title with invoice no. and date inline on the same line (no red accent, 9 mm top padding); customer name and phone on one line and the address below (no "Bill to" label, no rule before the table); table SL · Description · Qty · Unit · Unit price · Total; right-aligned Subtotal, Discount and Advance paid (only when set) and a bold Amount due; the authorised signature only, on the left (ADR-078): at the bottom of the page while there is room, moved up beside the totals when the items fill the page (measured automatically, ADR-080). Exactly one A4 page: rows are compact and name and phone share a line, so 15 one-line items with discount and advance fit (ADR-077); the form warns when it would overflow (e.g. long descriptions that wrap).
- **Signature & terms (ADR-081):** advance paid by Cash, Card or Bank (optional, printed as "Advance paid (Cash)"); signature side Left/Right and position Auto / Bottom of page / After the totals (Auto applies to a left signature; a left signature after the totals sits beside them, a right one under them); optional terms & conditions, one checkbox per standard term (Advance Payment, Product Collection, No Return or Exchange, Remaining Payment, Delivery & Labor), printed numbered under the totals. Clear keeps the signature and terms choices. Right-aligned values end on the right margin; the red band reads "Visit our website: …" (ADR-081; at the paper edge since ADR-083).
- **ADR-082:** when the signature is at the bottom, Move up / Move down buttons add or remove space below it in 2 mm steps ("Up" stops when no empty space is left above it). Invoice no. is digits only and shown/printed as 6 digits (88 → 000088). Unit is a select: pcs (default), set, feet, inch, yds, meter, sft, rft, kg, pleat (ADR-124). No help texts on the page.
- **ADR-083:** with terms ticked, Terms position Move down / Move up adds or removes space above them in 2 mm steps (stops when the page is full). The red band runs to the bottom edge of the paper (12 mm high); this replaces the 6 mm lift of ADR-081.
- **ADR-084:** customer details print as "Name: …", "Phone: …", "Address: …" (value right after the label, left-aligned). Optional Salesman field (Details) prints under "Authorised signature" instead of the business name; Clear keeps it.
- **ADR-085:** no item limit (the one-page check decides). Table header and Amount due on the soft sand fill, figures on the margin with the fill bleeding ~2.5 mm past it. Phone starts at the centre of the customer line.
- **ADR-086:** "Add re-advance" (Payment) adds later payments: amount, date (today by default) and optional Paid by (Cash, Card, Bank). Each prints under "Advance paid" as "Re-advance (Bank, 25 Nov 2026)" and is deducted from the amount due; Print needs a valid amount and a date for each. Clear removes them.
- **ADR-087:** the signature side defaults to Right (Auto then keeps it at the bottom; pick Left for the Auto move beside the totals).
- **ADR-088:** customer line Name (left) · Phone (centre) · Date (right); invoice no. beside the title. Form order Customer → Details → Items → Payment → Signature & terms; the re-advance date is "Paid on".
- **Print:** "Print invoice" checks the name, ≥ 1 item with quantity > 0 and a unit price, valid discount/advance (discount ≤ subtotal) and the date, and measures the sheet at that moment (an overfull sheet shows the warning instead of printing, ADR-077), then prints only the sheet (`#invoice-print-root`). Use "Save as PDF" to keep a copy.

### 3.11 Reviews (ADR-104)
- **Header (ADR-110):** one row: "Reviews", a segmented control Pending / Approved / Rejected / All with count badges (Pending in gold when waiting), then **View on website** (/reviews, new tab; icon only on phones), a round link to the customer review page (/review) and **Add review**. On phones the tabs drop below and scroll sideways.
- **List** `/admin/reviews`: tabs with counts (`?status=`), newest first, 20 per page. Each review is a card (two per row from xl, ADR-109): walnut monogram, name, a tinted status pill and Featured, product or "General review" · date · source, then gold stars and the message (4 lines) on a soft panel, then round pill actions: Approve (filled green), Reject, Feature/Featured (gold) on the left; Edit and Delete as round icon buttons on the right (Reject and Delete turn red only on hover). Actions: Approve, Reject, a star toggle to feature on the homepage (approved only, max 12), Delete (with confirmation), Edit.
- **Add** `/admin/reviews/new` (reviews received in person or on WhatsApp) and **Edit** `/admin/reviews/[id]`: customer name, product (any status, optional), rating, message, date shown (blank = today), status (default Approved), Featured. After **Add review** the admin returns to the list (ADR-109). A link opens the public `/review` page to share with customers.
- **Coupons** `/admin/reviews/coupons` (ADR-125, docs/features/review-coupons.md): header with the on/off switch, counters (Earned, Ready, Used), a dark "Check a coupon" card whose result is a ticket with **Reveal discount** (confirm; shows the percent once and uses the coupon), and the latest 20 coupons (ADR-126 layout). Reviews from a salesman's one-time link show "Verified buyer" in the list.
- Product form (3.2) also has a **Sales activity** section (ADR-129): a "Show the sales card on this product" checkbox and "Homes that chose this piece" (ADR-134; whole number, 0–99,999; required above 0 while the box is on; the number is kept while it's off; Duplicate copies both). Daily bump (ADR-132): the first time the panel opens each Dhaka day, 5 random published products with the card on get +1 (once a day, however often the panel is opened); the typed number can be changed any time. It also has a **Video** section (YouTube link, ADR-102) and an **Options** price type with an option editor (name, price, sale price; sofa-set suggestions; ADR-103). Price type is four one-line choices with no descriptions; the form carries no explanatory helper texts and has no Made to order checkbox (ADR-106).

### 3.10 Showroom (ADR-105)

> **ADR-116 (2026-12-05) replaces the lead form, day editor and lead analytics described below.** The page now has: **Day** (date, **Log customer** side sheet: salesman chips or a new name → lead status → its one question → Submit; customers per salesman with how many bought; the day's customers with edit/delete), **Explore visitors** (unchanged), **Customer insights** (cards, outcome bar, what customers come for, why we lose sales with fixable reasons marked, came-for × lost-reason matrix, day × hour heatmap, what follow-ups wait for, salesmen scorecard, CSV) and **Salesmen & phones** (compact cards since ADR-117; add or remove salesmen; one-time 6-digit codes to connect a phone to the app at /lead; remove any phone). Each customer counts one visitor for its salesman; counts can't be edited by hand any more. Full reference: docs/features/showroom-leads.md. ADR-117: no written findings, Show all instead of inner scroll areas, and a Google review QR screen in the lead app.
- **Route:** `/admin/showroom` ("Showroom" in the sidebar). Requires admin. Data comes from the Android app (`POST /api/showroom/visits`, which always records **today in Dhaka**: the server sets the day; see `docs/features/showroom-visitors-api.md`) or from "Edit day" here.
- **Header:** none visible (ADR-109): the page opens on the KPI cards; the h1 "Showroom" is screen-reader only.
- **KPIs:** Today (vs yesterday), Yesterday (vs the day before), This month to date (vs the same days of last month, clamped to its length), Last month (vs the month before), This year to date (vs the same days last year) (ADR-106; the Last year card was dropped from the page in ADR-107, the API still returns it): total with a ▲/▼ % change (sign in text; "–" when the previous period is 0).
- **Order (ADR-107, ADR-112):** KPIs, Day (date picker and Edit/Add in its header, ADR-109), Leads, Follow-ups due, Explore visitors, Leads & sales, then Salesmen and Breakdown side by side.
- **Explore visitors (ADR-107):** Period (Last 7/30/90 days, This/Last month, Last 6/12 months, This/Last year, Custom dates up to ~5 years), From/To (choosing a date switches to Custom and applies at once; no Apply button, ADR-109), Group (Automatic, day, week Sat–Fri, month, year; coarsened past 400 bars), Salesman (all or one) and "Compare with the previous period of the same length". Shows visitors with % change, days recorded, average per recorded day and the best day/week/month/year, then the bar chart. All settings are URL parameters (`range, from, to, group, compare, salesman, day`).
- **Salesmen / Breakdown (ADR-107):** for the explored period: each salesman's visitors, share %, days, per-day average (and change when comparing); and a newest-first table per bar (with previous and change when comparing).
- **Chart:** inline SVG with a fixed drawing width, so a few bars stay slim instead of filling the panel (ADR-109) (gold bars, the selected day in espresso, pale previous-period bars when comparing, dashed average line). A day bar opens that day in the Day panel; a week/month/year bar zooms into it.
- **Day:** the header holds a date picker (choosing a date loads it at once; no Show button) and **Edit** (**Add** on an empty day; a round icon button on phones), ADR-109. The body is the day's total and salesmen (built from that day's data), each with a share-of-day bar and %. Edit/Add opens salesman · visitors rows; Save replaces the day's list (an empty list clears the day). Any past day within 400 days; no future days. A salesman's count can't be saved below the head count of their leads that day (ADR-112).
- **Leads (ADR-112):** the chosen day's leads as cards (status pill, name or "Walk-in", people, salesman, the outcome line: sale amount, advance, call-back date (overdue in red-brown) or lost reason; product; interests; Call and WhatsApp when there is a phone; note), Edit and Delete (confirm; the visitors come off the salesman's count). **Add lead** (round + on phones) opens a side sheet: salesman (suggestions), visitors stepper (1–20), six status buttons with a one-line meaning; the chosen status opens its fields (Sold: amount, invoice no., delivery date; Advance paid: advance, order total, delivery date; Hot/Follow-up: call-back date pre-filled +2/+7 days, Call/WhatsApp, and for Follow-up what they're waiting for; Lost: reason chips (required), competitor, what would have won them); interest chips (furniture interests open room/material/size, curtain opens windows/fabric/fitting/measurement visit); product (catalogue suggestions or free text); name, phone (required for Hot/Follow-up), heard about us, budget, note. Server errors show under each field. Saving adds the visitors to that salesman's count for the day.
- **Follow-ups due (ADR-112):** Hot and Follow-up leads whose call-back date is today or past (any day), oldest first, with Call / WhatsApp and Edit (e.g. mark Sold or Lost).
- **Leads & sales (ADR-112):** follows the explorer's period and salesman: Leads (people, % of visitors), Won (Sold + Advance) and Sales value vs the previous period, Conversion (won ÷ leads); bars for Outcome, Why sales were lost, What they came for, Heard about us; Products sold (top 10 with count and value); Salesmen table (leads, won, lost, conversion, sales). **CSV** downloads the period's leads (`/admin/showroom/leads.csv?from=&to=`, up to two years, admin only).

## 4. Behaviour rules

- Every mutation is a **Server Action** that runs `requireAdmin()` → Zod validation → service → **revalidate tags** → returns `{ ok, error?, fieldErrors? }`.
- Toast feedback on success or error (a small custom component, no library).
- **In-place updates (ADR-109):** a successful action re-renders the current page in its own response (it revalidates), so the client never calls `router.refresh()` after a success (only after a failure, to undo optimistic state). Filter forms, tabs and chart bars navigate in place (`SoftNav` / `SoftGetForm` in `src/components/admin/SoftNav.tsx`): the page stays on screen, dimmed while loading, and the scroll position is kept, instead of a full browser reload.
- Destructive actions use a confirm dialog naming the item.
- Image uploads go one file per request (keeps memory low on shared hosting); the client queues them with a concurrency of 2. Each photo is resized and re-encoded in the browser first and retried up to twice if the request fails (ADR-058).
- All lists are server-paginated.

## 5. Cache revalidation map

| Action | Tags revalidated |
|---|---|
| Product create/update/delete/publish | `products`, `product:<slug>` (old + new slug), `home`, `categories` (counts) |
| Product image change | `product:<slug>`, `products`, `home` |
| Category change | `categories`, `products`, `home` |
| Blog change | `blog`, `post:<slug>`, `home` |
| Hero / promo change | `home` |
| Settings change | `settings` (layout, footer, contact, about, WhatsApp links everywhere) |
| Review add/edit/approve/reject/feature/delete | `reviews`, `home`, `product:<slug>` (old + new product) |
The sitemap is dynamic and reads from the cached services, so it updates automatically.
