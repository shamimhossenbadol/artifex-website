# 12 — Development Roadmap

Tick `[x]` when a task meets the *Definition of done* (`AGENTS.md` §7). Current status lives in `PROGRESS.md`.
Each phase ends with a short manual review of the phase's acceptance checks.

---

## Phase 0 — Planning & hosting verification
- [x] Review brief, competitors, and constraints
- [x] Write documentation set (AGENTS, PROGRESS, DECISIONS, CHANGELOG, docs/01–12, TESTING)
- [ ] Owner answers the open questions in `PROGRESS.md`
- [x] Node versions confirmed: up to 26 available, so we use 24 LTS (ADR-015)
- [ ] Record the Namecheap plan, RAM/EP/NPROC limits, MySQL version, and SSH availability (10 §1). Plan = Stellar ✅ (ADR-016); SSH ✅; MariaDB 11.4 client seen (confirm server version in phpMyAdmin); glibc 2.28 ✅
- [x] Owner: enable SSH, import + authorize the deploy key (verified 2026-11-12)
- [ ] Owner: add GitHub Secrets (10 §5.1) once the repo exists
- [ ] Hosting smoke test: minimal Next.js standalone + sharp + one R2 upload runs under Passenger
- [ ] Create the MySQL DB/user and SSL in cPanel
- [ ] Cloudflare: move the domain DNS (all records checked), create the `artifex-media` + `artifex-media-dev` buckets, connect `media.<domain>`, create scoped API tokens (10 §6)

**Exit check:** the hosting smoke test passes, or a fallback ADR is recorded.

## Phase 1 — Project foundation
- [x] `git init`, `.gitignore`, `.editorconfig`, `.nvmrc` (`24`), `engines.node` `>=24 <25`, `README.md` dev instructions
- [x] Scaffold Next.js (latest stable, App Router, TS, Tailwind, ESLint, `src/`); record the exact versions in DECISIONS (ADR-018)
- [x] Configure strict tsconfig, path alias, Prettier + Tailwind plugin, ESLint restricted-import rules
- [x] `src/lib/env.ts` (Zod env) + `.env.example` (validated at boot via `src/instrumentation.ts`)
- [x] Prisma + MySQL driver adapter, `schema.prisma` from 04, first migration, `lib/db.ts` singleton (migration applied on MariaDB 11.4 in CI, 2026-11-12)
- [x] Idempotent `prisma/seed.ts` (categories, settings, hero, admin). Runs twice cleanly in CI. Demo products move to Phase 3 (they need the image pipeline)
- [x] `next.config.ts`: standalone, custom image loader, security headers, server action limits
- [x] Vitest + Playwright set up with one sample test each
- [x] `scripts/package-standalone.mjs` producing a deploy bundle (`.tar.gz`). Tested on Windows (bundle boots, 92 MB RSS, exits on bad env); Linux run happens in CI (no WSL on the dev PC)
- [x] `.github/workflows/deploy.yml` + `ci.yml`: build on Linux, upload over SSH, migrate/seed through a tunnel, restart, health check, auto-rollback (ADR-016/017, 10 §5.1). CI ✅ green on first push; Deploy not run yet (needs the production secrets)

**Exit check:** `npm run build` succeeds, and the seed runs on a local MySQL/MariaDB. ✅ Passed 2026-11-12 in CI (MariaDB 11.4 service container, the same version as production).

## Phase 2 — Design system & layout shell
- [x] Tokens in `globals.css` (`@theme`), fonts via `next/font` (+ CSS-only motion utilities, ADR-021)
- [x] UI primitives: Button, Container, Badge, Price, Input/Textarea/Select, Skeleton, SectionHeading, Breadcrumbs (+ ButtonLink, Field)
- [x] Header (desktop + sticky), MobileNav drawer, Footer, WhatsAppIcon, WhatsAppFab
- [x] Root + site layout, `not-found.tsx`, `error.tsx`, skip link (+ `global-error.tsx`)
- [x] Settings service (cached, tag `settings`) feeding the header and footer (request-time, ADR-020)
- [x] A `/_styleguide` page (dev only) showing all primitives

**Exit check:** the layout passes the 360/768/1024/1440 visual check, and keyboard navigation works. ✅ 2026-11-12: checked at 375/390/768/1024/1440 on a local production build with real data; no horizontal scroll; skip link, drawer focus + Esc covered by e2e.

## Phase 3 — Product catalogue
- [x] Repositories + catalog service (list, by slug, related) with cache tags. Home rails move to Phase 6 with the homepage
- [x] Media: image loader (`NEXT_PUBLIC_MEDIA_URL`), key util, `r2.storage.ts` (put/delete with aws4fetch), `image.processor.ts` (sharp variants). Unit tested with mocked R2; a live upload test waits for the R2 buckets
- [x] ProductCard + ProductGrid + Pagination + SortBar (links, ADR-025)
- [x] `/products` and `/categories/[slug]` listing pages (sort, on-sale, pagination, metadata)
- [x] `/products/[slug]` detail: Gallery, ColorSwatches, Price, specs, description (Markdown), related, sticky mobile CTA. Gallery with real photos still to be checked once R2 has images
- [x] `lib/whatsapp.ts` + WhatsApp inquiry button (unit + e2e tested; colour choice removed, ADR-054)
- [x] Product + Breadcrumb JSON-LD

**Exit check:** F1 and F3 acceptance criteria pass with seeded demo data. ✅ 2026-11-12: 27 e2e tests pass against the demo catalogue (not-found status is 200 + noindex, ADR-025); real-photo gallery check pending R2.

## Phase 4 — Global search
- [x] Search service (normalisation, wildcard escaping, ranking) with unit tests
- [x] `/api/search` route (Zod, cache header)
- [x] SearchOverlay client component (debounce, abort, keyboard; opens before the app bundle loads)
- [x] `/search` results page (noindex, empty state)

**Exit check:** F2 acceptance criteria pass. ✅ 2026-11-12: 20 search e2e tests ("sofa" finds all 26 sofas, AND matching, wildcards literal, < 2 chars → no request/400, keyboard navigation, no-bundle submit).

## Phase 5 — Blog, About, Contact
- [x] Blog service + `/blog` (paginated) + `/blog/[slug]` (markdown, reading time, related, share, Article JSON-LD)
- [x] `/about` from settings
- [x] `/contact` with hours, click-to-load map, directions, OpeningStatus, FurnitureStore JSON-LD

**Exit check:** F4, F5, and F7 acceptance criteria pass. ✅ 2026-11-12: 12 e2e tests (Journal list/post/related/share/JSON-LD, contact details + hours + Dhaka-time open status with a frozen clock + no map iframe until asked, About).

## Phase 6 — Homepage
- [x] Hero, category tiles, new arrivals, brand intro, featured, promo banners, popular, WhatsApp band, latest posts
- [x] Hide empty sections. Organization + WebSite JSON-LD (+ FurnitureStore)

**Exit check:** home Lighthouse mobile ≥ 90 locally (production build). ✅ 2026-11-12 (proxy measurement, ADR-029): LCP 1.36 s, CLS 0, ~330 KB under Lighthouse-like mobile throttling; real Lighthouse/PageSpeed after deploy and with real photos.

## Phase 7 — Admin dashboard
- [x] Auth: password utils, JWT session, `requireAdmin()`, login page, rate limiting, logout / logout everywhere (ADR-030)
- [x] Forced password change on first login + Account page (change password, profile)
- [x] `scripts/admin-reset-password.ts` CLI (runs through the DB tunnel)
- [x] Admin shell (sidebar, mobile drawer, toasts, confirm dialog)
- [x] Dashboard overview + warnings
- [x] Products: list/filter, create/edit form (all sections), image uploader (sharp variants → R2, reorder, primary, alt, R2 delete on remove), duplicate, delete (7d, ADR-034); draft preview `?preview=1` for products and posts (ADR-037)
- [x] Categories: CRUD, reorder, toggles (7c, ADR-033)
- [x] Blog: CRUD with Markdown editor + image insert (7e, ADR-036)
- [x] Homepage: hero, promo banners (7b, ADR-031); hero photo slider (ADR-039). Featured lists (7f) **skipped**: the owner removed the Featured/Most loved rails (ADR-035, ADR-037)
- [x] Settings: business, contact/WhatsApp (test link), location/map/hours, social, SEO (ADR-031)
- [x] Revalidation wired per 07 §5 (verified per action 2026-11-13: products, images, categories, blog, hero/banners, settings)

**Exit check:** the owner can do every workflow in 07 on a phone, and the auth tests pass.

- [x] Delivery challan maker (Admin → Challan, print-only, nothing stored; ADR-046)
- [x] Challan as gate pass: larger letterhead, smaller title, optional driver details (ADR-066)
- [x] Remove product colours from schema, admin, product page and WhatsApp message; product saves return to the list (ADR-054)
- [x] Premium admin theme: Manrope, fixed espresso sidebar, gold accent, CSS motion (ADR-055)
- [x] Draft/Published switch on the product list (ADR-056)
- [x] Product images 1:1 everywhere; desktop gallery no longer crops square photos (ADR-057)
- [x] Reliable image uploads: browser resize/re-encode, automatic retries, lighter server processing (ADR-058)
- [x] Specs replace SKU/material/dimensions, dining-table default specs, Save top right, SEO fixes (ADR-059)
- [x] One SEO description per product; product page shows only full description and specs (ADR-060)
- [x] Phone footer trimmed, product page spacing, single-photo gallery fix (ADR-061)
- [x] Quick add specification buttons removed (ADR-062)
- [x] Custom-quote card for products without a price (ADR-063); compact phone footer (ADR-064)
- [x] No breadcrumbs on the phone product page (ADR-065)
- [x] Invoice maker on the challan letterhead, nothing stored (ADR-067)
- [x] Tighter phone product page; footer clears the phone product bar (ADR-068)
- [x] No © / developer credit on phone product pages; shown elsewhere (ADR-071)
- [x] Homepage rail per category with products (ADR-072)
- [x] Challan and invoice keep the form after printing (ADR-073)
- [x] Sofa default specifications (ADR-075)
- [x] Price range option for products (ADR-076)
- [x] Invoice: 15 items fit one A4 page; Print measures the sheet (ADR-077)
- [x] Compact invoice heading, customer block and signature (ADR-078)
- [x] Invoice signature moves with the number of items (ADR-080)
- [x] Customisable invoice: signature side/position, advance method, optional terms; margin and band fixes (ADR-081)
- [x] Invoice: signature up/down stepper, 6-digit number, unit list, fewer help texts (ADR-082)
- [x] Invoice terms position stepper; red band back at the paper edge (ADR-083)
- [x] Invoice: shorter terms, Label: value customer details, salesman under the signature (ADR-084)
- [x] Invoice: no item limit, soft header/Amount due fills back, phone from the centre (ADR-085)
- [x] Invoice: re-advance payments with date and method (ADR-086)
- [x] Invoice: signature on the right by default (ADR-087)
- [x] Invoice: name · phone · date on one line; Details form after Customer (ADR-088)
- [x] Phone layout: photos-only hero, image-only promo, grid-only listings, no breadcrumbs, credit clear of floating buttons; Bangla font for the journal (ADR-089)
- [x] Uncropped 7:3 phone hero and 16:9 journal photos; centred phone credit; one-line Journal title (ADR-090)
- [x] Phone hero height restored, one-line centred credit, grid-only Journal page, smaller Bangla titles (ADR-091)
- [x] Invoice maker: Invoice / Quotation switch (ADR-092)
- [x] Compact, cleaner admin; image-only promo banners (ADR-093)
- [x] Saved invoices: save on Print, hidden reopen button, header counts (ADR-094)
- [x] Reopen by number, centred hidden button, one-line counts, 60-day cleanup (ADR-095)
- [x] Seven-dot trigger; search saved invoices by number, name or phone (ADR-096)
- [x] Borderless search focus; graduated dots (ADR-097)
- [x] Challan: Challan / Gate Pass switch, units, invoice-size title (ADR-098)
- [x] Category page grid only; premium desktop product cards (ADR-099)
- [x] Preset values for five sofa specifications (ADR-100)
- [x] Editorial desktop footer (ADR-101)

## Phase 8 — SEO, security & performance hardening
- [x] `sitemap.ts`, `robots.ts`, canonical audit (ADR-037) — [ ] OG image check in the Facebook Sharing Debugger (owner, after the domain is final)
- [x] CSP + headers verified on the test site with curl 2026-11-13 (HSTS, nosniff, SAMEORIGIN, referrer, permissions, CSP). `script-src 'unsafe-inline'` remains (Next inline bootstrap); run securityheaders.com on the production domain
- [x] Upload hardening tests (non-image, oversized, > 8000 px, disguised SVG, key pattern guard on R2 delete); r2.dev is off on `artifex-media` (confirmed 2026-11-13)
- [x] Lint rule audit, `npm audit --omit=dev` (0 vulnerabilities, 2026-11-13)
- [x] Bundle analysis: client JS within budget (live test site, brotli: ~195 KB JS of which ~150 KB is the React/Next framework, ~45 KB app; HTML 19.5 KB; CSS 10.7 KB)
- [x] WhatsApp/Messenger/call click tracking + dashboard KPIs (visitors, views, inquiries, top products) and Meta Pixel setting (ADR-040)
- [x] Dashboard KPIs: Today and Yesterday periods (Dhaka calendar days) (ADR-079)
- [ ] Accessibility pass (axe + manual keyboard/screen reader spot check)

## Phase 9 — Production deployment & QA
- [ ] Build the bundle in WSL/CI, deploy per 10 §5, migrate, seed
- [ ] First admin login → password change → remove `ADMIN_INITIAL_PASSWORD`
- [ ] Owner enters real settings, categories, products, and posts
- [ ] Production smoke test + device testing (TESTING §6–7)
- [ ] PageSpeed Insights on home, category, product, and post pages, with results recorded in PROGRESS
- [ ] Submit the sitemap to Google Search Console. Link the website from the Facebook page
- [ ] Verify R2 image delivery (10 §6.3): cache headers and `cf-cache-status: HIT`
- [ ] Tag release `v1.0.0` in CHANGELOG

## Phase 10 — Growth features (plan: docs/features/phase-10-growth-features.md)
- [x] 10a Product YouTube video, click-to-load (ADR-102)
- [x] 10b Price options with selectable chips (ADR-103)
- [x] 10c Showroom visitors API + admin analytics (ADR-105)
- [x] 10d Customer reviews: collect page, moderation, homepage carousel, /reviews, product reviews (ADR-104)
- [x] 10e Showroom visitor leads: who, interest, status (sold / advance / hot / follow-up / browsing / lost + reason), follow-ups, analytics, CSV, app API; leads count for their salesman (ADR-112, docs/features/showroom-leads.md)
- [x] 10q Soft coupon check card, one-line coupon steps, no footer lines on the lead app's review screens (ADR-127)
- [x] 10t Daily sales bump (+1 on 5 random products once a day, ADR-132) and a 2:1 hero on every screen (ADR-133)
- [x] 10u Sales card wording: "Chosen by N homes and counting", all-time (ADR-134)
- [x] 10v Desktop header transparent over the homepage slider, solid after it (ADR-135)
- [x] 10w Compact Sales activity, photo upload right after creating a product, bed spec presets (ADR-136)
- [x] 10x On/off switch for the daily sales bump in Settings → Business (ADR-137)
- [x] 10y Wider homepage category tiles that fill the row (ADR-138)
- [x] 10z Facebook domain verification meta tag in the site head (ADR-139)
- [x] 10aa Chandelier and bedroom-set icons; compact category form without a description (ADR-140)
- [x] 10ab Homepage editor: 2:1 slider previews, 6 slides, no heading form, promo banner position (ADR-141)
- [x] 10ac Category icons match by keyword (ADR-142); Showroom report locked by a 6-digit PIN (ADR-143)
- [x] 10ad Sold leads record the customer's name and mobile; only Sold counts as a sale (ADR-144)
- [x] 10ae Sold leads record the sold price; ৳ totals in the day, insights and CSV (ADR-145)
- [x] 10af Full product list; Sold records products + advance; Advance paid records amount + optional invoice no. (ADR-146)
- [x] 10ag Compact Sold fields (Amount + Advance on one line), products ordered to fit 5 lines, digits-only invoice no. (ADR-147)
- [x] 10ah Sold amount optional (ADR-148)
- [x] 10ai Icons in the lead form fields (ADR-149)
- [x] 10aj Three lead statuses: Sold, Follow-up, Lost; old leads migrated (ADR-150)
- [x] 10ak Sold asks only name, mobile and products; amount and advance removed (ADR-151)
- [x] 10al Showroom CSV laid out as a report (ADR-152)
- [x] 10am Saved lead amounts and advances deleted from the database (ADR-153)
- [x] 10an Optional Amount and Advance added back to Sold leads (nullable `amount`/`advance` columns, lead app, showroom dashboard, CSV report; ADR-154)
- [x] 10s Sales activity card per product (ADR-129), image-only banner-shaped hero (ADR-130), "ARTIFEX" header on phones (ADR-131)
- [x] 10r Challan/invoice print: one print copy at a time (blank challan fix), errors under the fields, darker printer palette, print rule book (ADR-128)
- [x] 10p Review and coupon pages redesigned for phones (coupon ticket in a centred dialog, admin Coupons without "How it works"); fields 16 px on phones (ADR-126)
- [x] 10o Review coupons: one-time review links from the lead app (gift QR), coupon on submit, admin reveal-once and on/off switch (ADR-125, docs/features/review-coupons.md)
- [x] 10n Invoice and challan: "pleat" quantity unit (ADR-124)
- [x] 10m Lead app status pill: ready → sending data to server → ready; only failures get a message (ADR-123)
- [x] 10l Lead app: status as a fixed, always-shown pill on the header card's edge (ADR-122)
- [x] 10k Lead app: initials in the header card, request status under the card instead of a toast, queue fix for customers logged during a send (ADR-121)
- [x] 10j Lead app: light connect screen, full-width header (name, count, QR), waiting-to-send as a short bottom message, light non-scrolling review QR screen (ADR-120)
- [x] 10i Add-salesman field moved into the Salesmen & phones header; admin panel headers wrap their action under the title only when there's no room (ADR-119)
- [x] 10h Lead app redesign for phones: premium connect screen with six code boxes, salesman card, status tiles, Submit only when complete, 3-second bottom message (ADR-118)
- [x] 10g Showroom polish: Show all instead of inner scroll areas, compact salesman cards, written findings removed, Google review QR screen in the lead app (ADR-117)
- [x] 10f Showroom simplified: one customer per lead (status + one question), customer insights (demand, fixable lost reasons, product × reason matrix, day × hour heatmap, salesmen), the salesmen's web app at /lead with one-time phone codes; counts API retired (ADR-116, docs/features/showroom-leads.md)

---

## Future (not scheduled)
Bangla language · slug redirects table · Cloudflare in front · cookieless analytics · additional admin users with roles · room-based collections ("Living room", "Bedroom") · showroom gallery page · product comparison.
