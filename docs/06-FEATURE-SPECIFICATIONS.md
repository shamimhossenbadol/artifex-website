# 06 — Feature Specifications

Each feature lists its **behaviour**, **data source**, and **acceptance criteria (AC)**. Layout details are in `05-UI-UX-GUIDELINES.md`.

---

## F1. Product catalogue

### F1.1 Product listing (all products & category)
- Source: `catalog.service.listProducts({ categorySlug?, page, sort, onSale })`. It returns cards plus `total` and `pageCount`.
- Only `PUBLISHED` products in **active** categories are listed.
- Sort: `newest` (default, `publishedAt desc`), `price_asc`, `price_desc`. Price sort uses the effective price (`discountPrice ?? regularPrice`). Products with "Price on request" go last.
- `onSale=1` means `discountPrice IS NOT NULL`.
- Page size is 24. An invalid `page` returns 404, and `page=1` canonicalises to no param.
- **AC:** an unknown category slug renders the not-found page with `noindex` (HTTP status 200 under Cache Components, ADR-025), pagination links are crawlable `<a href>`, and the result is correct with 0, 1, 24, and 25 items.

### F1.2 Product detail
- Source: `catalog.service.getProductBySlug(slug)` (published only; drafts are visible to a logged-in admin via `?preview=1`).
- Shows: gallery (primary image first, then by `sortOrder`), title, category (in the breadcrumbs), price (see F1.3), WhatsApp CTA (F3), full description (Markdown), specs table, and related products. The short description is the SEO description and isn't shown on the page (ADR-060).
- **AC:** a missing or unpublished slug renders the not-found page with `noindex` (ADR-025), the gallery works with 1–5 images (1 main + up to 4 gallery photos, ADR-041), and the page has Product JSON-LD (see 08).
- **Video (ADR-102):** an optional YouTube video in its own "Watch it" section under the description/specs. A poster (i.ytimg.com thumbnail) with a play button; the youtube-nocookie iframe loads only on tap, as a clean player with no control bar (tap to pause) that loops the video (ADR-107). VideoObject JSON-LD.
- **Price options (ADR-103):** a product can be priced per option (e.g. sofa sets 3+2+1, 3+2, 2+2+1; 2–12 options). The detail page shows selectable chips ("Choose a set" for sofas); the price and the WhatsApp/Messenger message follow the chosen option. Cards, search and the admin list show "From ৳ <cheapest>". The product's own price fields hold the cheapest option, so sorting and filtering keep working; "on sale" means the cheapest option is discounted.
- **Sales activity (ADR-129):** (numbers also grow by +1 on 5 random products once a day, ADR-132, unless the admin switches that off in Settings → Business, ADR-137) an optional small sand card under the order buttons and the "Or call us" link (after the option chips' buttons too): a house icon, "**Chosen by 30 homes** and counting" (ADR-134: an all-time count with no time window; "1 home" for one; exact below 100, rounded down to the ten with a plus from 100, e.g. "120+ homes", "1,230+ homes"). Per product, the admin switches it on and types the number; it shows only when on and the number is above 0. It is not computed. Server-rendered, no client JS; product saves already revalidate `products` and `product:<slug>`.
- **Reviews (ADR-104):** when approved reviews link to the product, a "★ 4.8 · N reviews" link under the title jumps to a Reviews section (summary with distribution, latest 6, "See all" → `/reviews?product=<slug>`, "Write a review" → `/review?product=<slug>`). Product JSON-LD gains aggregateRating and review[].
- `?preview=1`: a signed-in admin sees drafts (and products in hidden categories), uncached, with a "Preview" banner and `noindex`; anyone else gets the normal page (ADR-037). Blog posts work the same way.

### F1.3 Pricing display rules
| Data | Display |
|---|---|
| `regularPrice` only | `৳ 45,500` |
| `regularPrice` + `discountPrice` | **`৳ 38,675`** (sale colour), then `৳ 45,500` struck through, then badge `-15%` |
| `regularPrice` + `maxPrice` (price range, ADR-076) | `৳ 40,000 – ৳ 60,000` everywhere (cards, search, product page, phone sticky bar, WhatsApp `{price}`). No discount on a range. Price sort uses the lowest price. |
| `regularPrice = null` | Product page: the compact **custom-quote card** ("Priced to your design", one line, three short points) with "Ask for price on WhatsApp/Messenger" buttons (ADR-063, ADR-069). Cards and search: "Price on request". |
Format: `Intl.NumberFormat('en-IN')` grouping with the `৳` prefix (BD uses lakh grouping, e.g. `৳ 1,25,000`).

### F1.4 Colours
- **Removed (ADR-054).** Products have no colour variations: no swatches, no colour in the WhatsApp message.

### F1.5 Image gallery
- Implemented without a carousel library: CSS scroll-snap on mobile (swipe), thumbnail click on desktop, keyboard arrows, and a native `<dialog>` fullscreen viewer with a 1600 px variant.
- The first image uses `priority` (LCP); the rest are lazy.

### F1.6 Related products
- Up to 4 published products from the same category, ordered by `isPopular desc, publishedAt desc`, excluding the current one. If there are fewer than 4, it fills with popular products from any category.

---

## F2. Global search

- **Instant search:** `GET /api/search?q=` (Zod: 2–60 chars, trimmed). Returns `{ products: [{title, slug, price, discountPrice, image}], categories: [{name, slug}] }` with max 6 products and 3 categories. Response `Cache-Control: public, max-age=60`.
- **Results page:** `/search?q=&page=`, using the same card grid, 24 per page, `noindex`.
- **Matching:** the query is normalised (lowercase, collapsed whitespace) and split into terms, up to 5. A product matches if **every** term is found in `searchText` (`AND` of `LIKE %term%`). `searchText` contains the title, category name, keywords, and specification values (ADR-059).
- **Ranking:** title starts with the query > title contains the query > other matches; ties go by `isPopular`, then newest. Done in the service after fetching ≤ 200 candidates (fine at catalogue scale).
- The client debounces 250 ms and aborts previous requests (`AbortController`). Keyboard: ↑/↓ to move, Enter to open, Esc to close.
- **AC:** "sofa" finds all sofas, "walnut bed" finds beds with walnut material, SQL wildcard characters (`%`, `_`) in the input are escaped, and an empty or 1-character query shows no request.

---

## F3. WhatsApp inquiry

- Helper: `lib/whatsapp.ts → buildWhatsAppUrl({ number, message })` returns `https://wa.me/<digits>?text=<encodeURIComponent(message)>`.
- The number comes from `SiteSetting.whatsappNumber` (digits only, international format, e.g. `8801XXXXXXXXX`; validated by `^8801[3-9]\d{8}$` or a general E.164 digits pattern).
- **Product message** from `whatsappProductTemplate`, with placeholders `{business}`, `{product}`, `{price}`, `{url}` (`{color}` removed, ADR-054). Default:
  > Hello Artifex Furniture, I'm interested in **{product}**. Could you share more details?\n{url}
  `{url}` is the absolute canonical product URL.
- **General message** (`whatsappDefaultMessage`), used by the floating button, home CTA, and contact page: "Hello Artifex Furniture, I'd like to know more about your furniture."
- Links open with `target="_blank" rel="noopener noreferrer"`. On mobile `wa.me` opens the app, and on desktop it opens WhatsApp Web.
- **As built (ADR-040):** every WhatsApp, Messenger and phone link is counted by one delegated click listener (`SiteTracker`) that sends `navigator.sendBeacon('/api/track', {type, path})`; page views are sent the same way. Anonymous, no cookies; the dashboard shows the totals and the most inquired products. With a Pixel ID set, the same taps are sent to Meta as `Contact` events.
- **AC:** the message includes the product name and a full URL; special characters (`&`, `#`, Bangla text) are encoded correctly; and the link works on Android, iOS, and desktop.

---

## F4. Blog (Journal)

- List `/blog` (9 per page) and detail `/blog/[slug]`. Published only, ordered by `publishedAt desc`.
- Content is Markdown rendered with `react-markdown` + `remark-gfm` (tables, lists). **No raw HTML.** Images inside posts come from uploaded media (the admin inserts them via an "Insert image" helper that uploads and inserts `![alt](url)`).
- Reading time = words / 200, rounded up.
- Related: up to 3 posts sharing a tag, falling back to the latest.
- Article JSON-LD and Open Graph `article` (see 08).
- Suggested launch topics: "How to choose the right sofa size for a Dhaka flat", "Caring for solid wood furniture in humid weather", "Dining tables: 4, 6 or 8 seater?", "Choosing curtains that keep rooms cool", "How to size a chandelier for your living or dining room".

---

## F5. Contact & Location

- Data comes from `SiteSetting` (cached, tag `settings`).
- Google Map: an `<iframe>` with `src = mapEmbedUrl` (admin-entered and validated to begin with `https://www.google.com/maps/embed`). It shows a "Tap to load the map" placeholder **on every device** and only loads the iframe on click (saves ~500 KB; ADR-028). Without an embed URL, an "Open in Google Maps" card is shown.
- "Get directions" uses `mapLinkUrl` (default: Google Maps directions to the Artifex Furniture place, `https://www.google.com/maps/dir//Artifex+Furniture,+House+02+Road-05,+Dhaka+1230`), or falls back to `https://www.google.com/maps/search/?api=1&query=<lat>,<lng>`.
- Opening hours come from JSON and render as a table. The "Open now / Closed now" indicator is computed on the client in the `Asia/Dhaka` timezone (avoids caching issues).
- "Message us on Facebook": `facebookUrl` mapped to a Messenger link (`https://m.me/<page>`, `src/lib/messenger.ts`); URLs that can't be mapped link to the page itself. Hidden when no Facebook URL is set. On product pages the m.me link carries `?ref=product-<slug>` so the Page inbox shows which product a chat started from (ADR-074).
- LocalBusiness (`FurnitureStore`) JSON-LD.

---

## F6. Homepage content

- Hero (up to 6 slide photos in an autoplaying slider, ADR-039/ADR-048/ADR-141; **image-only since ADR-130**: no text, buttons or scrim over the photos, the heading is a screen-reader-only h1; banner shape 2:1 on every screen (ADR-133); with no photos, a text hero from the singleton's fields), promo banners (active and within `startsAt`–`endsAt`, max 2 shown; under the slider, under the categories or near the bottom, `HomeHero.promoPosition`, ADR-141), categories with `showOnHome`, the New arrivals rail, then one rail per active category with published products (admin order, up to 8, Popular first; ADR-072) (flagged, or newest if none are flagged; max 8), plus the latest 3 posts. The Featured and Most loved rails were removed (ADR-035, ADR-042).
- All of it is managed in admin (07). The whole home page is cached under tags `home`, `products`, `categories`, `blog`, and `settings`.

---

## F6a. Customer reviews (ADR-104)

- **Collect page `/review`** (`noindex`, shared after delivery; `?product=<slug>` preselects the piece): a large 1–5 star picker centred in a sand panel with warm labels (ADR-106); until touched, a slow 1 → 5 light wave invites a full rating, and a tap pops the chosen stars with a ring for 4–5★ (ADR-107), name, an optional product (grouped by category, "General review" by default), the message (10–1000 chars) with "Need a start?" on its own line and the starter chips wrapping below it (ADR-107), and "Share my review" (full width on phones). No outer card on phones. Success (ADR-108, no mention of moderation): "Thank you! Thank you for sharing your experience with Artifex. It means a lot to a small workshop like ours."
- **Spam protection without CAPTCHA:** a hidden honeypot field and the time spent on the form (< 3 s = bot); bots get the same thank-you but nothing is stored. Limits: 3 reviews per visitor per Dhaka day (HMAC of IP + day, IP never stored) and 100 pending per day overall.
- **Moderation:** every customer review is PENDING until the admin approves it (07 §3.11).
- **Homepage:** "What our customers say" after the category rails: average and count, a manual scroll-snap carousel (‹ › from md, swipe on phones, never autoplay) of the featured reviews, else the latest 4–5★ ones (up to 8), and "View all reviews". On phones the header is the title, then the average, gold stars and count on one line, with a round arrow button to /reviews on the right (ADR-109). Hidden until a review is approved.
- **`/reviews`:** average, count and a 5→1 distribution, "Write a review", a paginated grid (12 per page); `?product=<slug>` narrows to one product (`noindex`).
- Messages are plain text (escaped, line breaks kept), never Markdown or HTML.

---

## F7. About page

Content comes from `SiteSetting.aboutContent` (Markdown), plus fixed values blocks and showroom info.
