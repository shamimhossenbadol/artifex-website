# DECISIONS.md — Architecture Decision Records

Format: each ADR has a number, date, status (Accepted / Superseded by ADR-x / Proposed), context, decision, and consequences.
**Never edit an accepted decision's meaning.** Add a new ADR that supersedes it.

---

### ADR-001 — Catalogue + WhatsApp inquiry, not e-commerce
**Date:** 2026-11-10 · **Status:** Accepted
**Context:** Customers in Bangladesh buy furniture after conversation (custom sizes, delivery, negotiation), mostly via WhatsApp/Messenger. Payments and orders add cost, compliance, and maintenance.
**Decision:** No cart, checkout, payments, customer accounts, or orders. Every product leads to a pre-filled WhatsApp message.
**Consequences:** Much simpler data model and security surface. The business loses online order tracking, which is acceptable for its sales process.

### ADR-002 — Next.js App Router, standalone output, single Node process on Passenger
**Date:** 2026-11-10 · **Status:** Accepted
**Context:** It must run on Namecheap shared hosting (cPanel "Setup Node.js App" = Phusion Passenger under CloudLinux limits on RAM and entry processes).
**Decision:** Use `output: "standalone"`, with its `server.js` as the Passenger startup file. Build on Linux (WSL/CI) and upload the bundle, never building on the server. One process, no workers or cron.
**Consequences:** Deploys are zip uploads plus a restart. Native modules must be Linux builds. The exact Next.js version is pinned at scaffold time (Phase 1) and recorded here.

### ADR-003 — MySQL/MariaDB via cPanel
**Date:** 2026-11-10 · **Status:** Accepted
**Context:** cPanel provides MySQL/MariaDB for free on the plan. The data is relational (products ↔ categories ↔ images). MongoDB isn't available on shared hosting.
**Decision:** Use MySQL/MariaDB with utf8mb4.
**Consequences:** Standard backups via phpMyAdmin/JetBackup. Low connection limits mean a small pool (5).

### ADR-004 — Prisma ORM with a JS driver adapter (no Rust engine binary)
**Date:** 2026-11-10 · **Status:** Accepted
**Context:** Prisma gives type-safe queries and migrations, protecting against SQL injection. The classic Rust query engine requires matching `binaryTargets` for CloudLinux's OpenSSL, which is a common deployment failure. Recent Prisma versions support a pure-JS query compiler with driver adapters (`@prisma/adapter-mariadb`, which works for MySQL too).
**Decision:** Use Prisma with the driver adapter and the JS/"client" engine. If the installed version lacks this, fall back to the Rust engine with `binaryTargets = ["native", "rhel-openssl-1.1.x", "rhel-openssl-3.0.x"]`.
**Consequences:** Smaller bundle and no binary mismatch. Verify during the Phase 0 smoke test.

### ADR-005 — Images processed once at upload (sharp → WebP variants) + custom next/image loader
**Date:** 2026-11-10 · **Status:** Accepted; storage and serving parts superseded by ADR-014 (processing and loader still apply)
**Context:** Next's on-demand image optimisation spends CPU and RAM per request, which is risky under shared hosting limits.
**Decision:** On upload, generate 480/960/1600 px WebP variants with sharp, with content-hashed names stored outside the app folder (`UPLOAD_DIR`). A custom loader picks the nearest variant. Serve them via the `/media` route by default and an Apache-served media subdomain when live.
**Consequences:** Near-zero runtime image cost and immutable caching. Uploads survive redeploys. If sharp can't load on the server, switch to client-side processing (10 §9).

### ADR-006 — Single predefined admin, stateless JWT session, CLI password reset
**Date:** 2026-11-10 · **Status:** Accepted
**Context:** The brief requires a predefined admin with a changeable password and no public registration. Shared hosting email is unreliable for reset links.
**Decision:** Seed one admin from env with a forced password change on first login. Use bcryptjs (pure JS), a `jose` JWT in an HttpOnly cookie, `sessionVersion` for revocation, DB-backed login rate limiting, and a CLI reset script over SSH. Don't use a full auth library such as NextAuth/Auth.js.
**Consequences:** It's small, auditable, and has no native deps. Adding more admins later only needs UI.

### ADR-007 — Search via LIKE on a denormalised `searchText` column
**Date:** 2026-11-10 · **Status:** Accepted
**Context:** The catalogue is expected to stay under ~1,000 products. MySQL FULLTEXT has min-word-length and stopword quirks, and external search services are out of scope.
**Decision:** Use a multi-term AND `LIKE %term%` over `searchText` (title, category, keywords, material, colours), with ranking in the service.
**Consequences:** It's simple and predictable. Revisit (FULLTEXT index) if products exceed ~2,000 or search gets slow (> 150 ms).

### ADR-008 — Markdown for long-form content (blog, product description, about)
**Date:** 2026-11-10 · **Status:** Accepted
**Context:** A WYSIWYG editor (TipTap, etc.) adds bundle weight and needs HTML sanitising. Markdown rendered without raw HTML is XSS-safe by construction.
**Decision:** Use a Markdown textarea with a small toolbar and preview in admin, rendered with `react-markdown` + `remark-gfm` and no `rehype-raw`.
**Consequences:** The owner learns a few Markdown basics (the toolbar hides most of it). Content is portable.

### ADR-009 — Tailwind CSS with design tokens, no component library
**Date:** 2026-11-10 · **Status:** Accepted
**Context:** A premium, distinctive look is required, and generic UI kits look like templates and add weight.
**Decision:** Tailwind CSS plus our own small primitives in `components/ui`, with tokens defined in CSS variables (03).
**Consequences:** Full visual control and a small CSS footprint.

### ADR-010 — Integer BDT prices, nullable for "Price on request"
**Date:** 2026-11-10 · **Status:** Accepted
**Decision:** Store prices as `Int` whole Taka, where `null` means price on request. Display with Indian/BD digit grouping and `৳`.
**Consequences:** No floating-point issues. Curtains/doors can hide prices.

### ADR-011 — On-demand cache revalidation by tags
**Date:** 2026-11-10 · **Status:** Accepted
**Decision:** Public pages are cached/static and invalidated by tags from admin actions, with a 1 h time-based fallback. A single process means the built-in cache handler is enough.
**Consequences:** Fast pages with instant updates after edits. Every new mutation must be added to the revalidation map (07 §5).

### ADR-012 — No contact form, analytics, or cookies in v1
**Date:** 2026-11-10 · **Status:** Accepted; analytics/trackers part superseded by ADR-040
**Decision:** WhatsApp and phone are the contact channels. No third-party trackers, so no consent banner is needed.
**Consequences:** No spam handling and better performance. Analytics can be added later via a new ADR.

### ADR-013 — Image storage on local disk (not Cloudflare R2/S3) for v1
**Date:** 2026-11-10 · **Status:** Superseded by ADR-014
**Context:** The brief's notes mention R2 as an example. The plan includes disk space, and an extra service adds keys, cost, and complexity.
**Decision:** Store images in `UPLOAD_DIR` on the hosting account, with media path abstraction (`MEDIA_BASE_URL`) so moving to R2/CDN later is a config + migration-script change.
**Consequences:** Backups must include `UPLOAD_DIR`. Watch disk and inode usage.

### ADR-014 — Store and serve images from Cloudflare R2
**Date:** 2026-11-10 · **Status:** Accepted (supersedes ADR-013 and the storage/serving part of ADR-005)
**Context:** The owner chose Cloudflare R2. It removes image traffic from the shared host entirely (no entry processes, RAM, disk or inodes spent on images), has **zero egress fees**, and serves images from Cloudflare's CDN close to visitors in Bangladesh. The free tier (10 GB storage, 1M writes, 10M reads per month) covers this catalogue.
**Decision:**
- One public-read bucket per environment: `artifex-media` (production) and `artifex-media-dev` (development).
- Images are still processed on our server at upload: sharp validates, rotates, strips EXIF, and makes WebP variants at 480/960/1600 px. The server then uploads the variants to R2 through R2's S3-compatible API.
- The S3 client is **`aws4fetch`**, a tiny request-signing library that Cloudflare recommends for R2. The full AWS SDK (`@aws-sdk/client-s3`) is too heavy for shared-hosting RAM.
- Object keys look like `products/<yyyy>/<mm>/<hash>-<w>.webp`. Every object is uploaded with `Cache-Control: public, max-age=31536000, immutable` and `Content-Type: image/webp`.
- Images are served from an R2 **custom domain**, `https://media.<domain>`. Our app never proxies images, so there's no `/media` route and no `UPLOAD_DIR`.
- The custom loader builds URLs from `NEXT_PUBLIC_MEDIA_URL`. It has to be a public variable because client components such as the gallery also build image URLs.
- The `r2.dev` public URL is only for development. Cloudflare rate-limits it, so it isn't for production.
**Consequences:**
- The domain's DNS has to be managed by Cloudflare (free plan) for the custom domain to work. The domain stays registered at Namecheap and the website stays hosted on Namecheap; only the nameservers change. See 10 §6.
- R2 API keys are new secrets (09 §8). The token is limited to *Object Read & Write* on the one bucket.
- Deleting an image deletes its three variant objects. If R2 is briefly unreachable, the DB delete still succeeds, the failure is logged, and the leftover objects only cost a little storage.
- Backups: R2 is highly durable, but an occasional copy is still made with `rclone` (09 §11).
- Fallback if sharp can't run on the server: process images in the admin's browser and upload them straight to R2 with presigned URLs (10 §9). That needs CORS on the bucket.

### ADR-015 — Node.js 24 LTS (ignore cPanel's "recommended" 14.21.3)
**Date:** 2026-11-10 · **Status:** Accepted
**Context:** The Namecheap cPanel "Setup Node.js App" dropdown offers versions up to **26** and labels **14.21.3** as "recommended". That label is only CloudLinux's default; it isn't advice for our stack. Node 14 reached end-of-life in April 2023, gets no security fixes, and can't run current Next.js (needs ≥ 20.9), Prisma, or sharp.
**Decision:** Use **Node.js 24.x (LTS)** in production, and use the **same major version** for local dev, WSL builds, and CI. Pin it with `"engines": { "node": ">=24 <25" }` and a `.nvmrc` containing `24`.
- Why not 26: it became LTS only in October 2026. Next.js, Prisma, and sharp prebuilt binaries have had far more real-world testing on 24, and 24 is supported until about April 2028.
- Why not 22: it's supported only until about April 2027, which is too soon after launch.
**Consequences:** Upgrade to Node 26 around mid-2027 with a new ADR, after confirming Next.js/Prisma/sharp support and testing locally. Upgrading means picking the new version in cPanel, rebuilding with the same version, redeploying, and restarting. The nodevenv path becomes `~/nodevenv/artifex-app/24/`.

### ADR-016 — Namecheap Stellar plan; deploy with GitHub Actions over SSH
**Date:** 2026-11-12 · **Status:** Accepted; the server-side Prisma CLI (`~/artifex-tools`) part is superseded by ADR-017
**Context:** The owner confirmed the hosting plan is **Namecheap Stellar** (the entry shared plan). Namecheap's published limits for it are **1 GB physical memory, 50% CPU (200% burst), 20 entry processes, 50 MB/s I/O**. SSH can be enabled on any shared package through cPanel → *Manage Shell*. SSH/SFTP runs on port **21098**. The owner wants deploys automated rather than uploading zips by hand, and the agent must never handle hosting credentials.
**Decision:**
- Stay on Stellar. The < 300 MB RSS target (AGENTS §4) leaves enough headroom under 1 GB. An upgrade to Stellar Plus (2 GB, 30 EP) is only needed if Resource Usage shows memory faults or EP limits being hit after launch.
- Deploy with a **GitHub Actions workflow** (`.github/workflows/deploy.yml`, built in Phase 1). On `ubuntu-latest` with Node 24 it builds the standalone bundle, uploads it over SSH (port 21098, key auth), swaps folders (`artifex-app-next` → `artifex-app`, keeping `artifex-app-prev`), runs `prisma migrate deploy` on the server, and restarts with `touch tmp/restart.txt`. Trigger: manual `workflow_dispatch` first, then optionally on push to `main`.
- The owner does a one-time setup: enable SSH, create a deploy key, and add it to GitHub Secrets (`SSH_HOST`, `SSH_PORT`, `SSH_USER`, `SSH_PRIVATE_KEY`, plus the build-time `NEXT_PUBLIC_*` values). Runtime secrets stay in cPanel's Node.js app env vars and never pass through CI.
- The Prisma CLI used for migrations is installed once on the server in `~/artifex-tools`, so its schema engine matches CloudLinux. The Phase 0 smoke test verifies this.
**Consequences:** Releases take one click, with rollback by swapping folders. If SSH can't be enabled, the fallback is SFTP upload (port 21098, enabled by default) with migrations applied in phpMyAdmin from `prisma migrate diff --script` (10 §5). The 50% CPU cap rules out any build or `npm install` of the app on the server, as already required by AGENTS §4.

---

### ADR-017 — Migrations and seed run from CI through an SSH tunnel
**Date:** 2026-11-12 · **Status:** Accepted (supersedes the `~/artifex-tools` part of ADR-016)
**Context:** `prisma migrate deploy` still uses Prisma's native schema engine, and the seed is TypeScript. Running them on the server would need a second Prisma install there (matching CloudLinux's OpenSSL 1.1.1k) plus a TS runtime, and the DB credentials in a shell-readable file. The server allows SSH port forwarding, and the GitHub runner already has the exact toolchain that CI tests with.
**Decision:**
- The deploy job opens `ssh -L 3307:127.0.0.1:3306` to the server and runs `prisma migrate deploy` and `npm run db:seed` **on the runner** against the tunnelled database.
- The production DB URL (pointing at `127.0.0.1:3307`) is stored as the GitHub secret `PROD_DATABASE_URL` in a `production` environment. The DB user only has privileges on the app database and MySQL is only reachable via SSH, so the secret alone gives no access.
- The pre-migration backup is also taken through the tunnel (`mariadb-dump` from the official `mariadb:11.4` image, client = server version) and stored gzipped on the server in `~/backups/` (last 10 kept, `chmod 700`).
- The app runtime still reads secrets only from cPanel env vars; the bundle contains no `.env` and no Prisma CLI.
**Consequences:** Nothing native or TypeScript runs on the server except the Next.js bundle itself. Fallback if tunnelling is ever blocked: generate SQL with `prisma migrate diff --script` and apply it in phpMyAdmin (10 §5).

### ADR-018 — Phase 1 stack versions and framework conventions
**Date:** 2026-11-12 · **Status:** Accepted
**Context:** ADR-002/004 and 02 §6 left the exact versions, caching API and middleware file name to be decided at scaffold time.
**Decision:**
- **Versions (pinned exactly in `package.json`):** Next.js **16.4.6**, React **19.3.0**, Prisma / `@prisma/client` / `@prisma/adapter-mariadb` **7.10.1**, Tailwind CSS **4.3.3** (via `@tailwindcss/turbopack`, as generated by `create-next-app` 16.4), TypeScript **5.9.3**, ESLint **9.39** + `eslint-config-next` 16.4.6, Zod **4.6.7**, Vitest **5.1**, Playwright **1.65**. TypeScript 7 and ESLint 10 exist but aren't yet the versions `create-next-app` targets, so they wait. npm's `latest` tag for `prisma` points at an 8.0 release candidate, so Prisma is pinned to the 7.10.1 stable line.
- **Caching:** `cacheComponents: true` + `partialPrefetching: true`, so services use the `"use cache"` directive with `cacheTag()` / `cacheLife()`, and admin actions call `revalidateTag()` (02 §6, 08 §5).
- **Middleware file:** `src/proxy.ts` (Next 16 name). It stays a cheap redirect only; `requireAdmin()` is the real check (09 §2).
- **Prisma 7 layout:** generator `prisma-client` → `src/generated/prisma` (git-ignored, generated on `postinstall`); connection URL in `prisma.config.ts`, which loads `.env` with Node's built-in `process.loadEnvFile` (no dotenv). `src/lib/prisma.ts` is an env-free client factory (used by the seed and scripts); `src/lib/db.ts` is the app singleton with a pool of 3.
- **Env validation:** `src/lib/env.ts` (Zod) is called from `src/instrumentation.ts` at server start, which exits the process on invalid env so Passenger reports it. `R2_*` are optional until the media module lands in Phase 3 (the storage module will validate them on first use); `ADMIN_*` are seed-only.
- **Deploy bundle:** `scripts/package-standalone.mjs` produces `deploy/artifex-app/` and a `.tar.gz` (not a zip: `tar` exists on Linux CI, Windows 10+ and the server; cPanel File Manager extracts both). It strips `.env*` files and writes a dependency-free `package.json` and `BUILD_INFO.json`.
- **npm install scripts:** npm 11 blocks install scripts unless approved. `prisma`, `@prisma/engines` and `esbuild` are approved in `package.json` → `allowScripts`. Approve `sharp` the same way when it is added in Phase 3.
**Consequences:** Version upgrades are deliberate: bump, run CI, and record them here. The image loader (`src/lib/image-loader.ts`) was written in Phase 1 because `next.config.ts` references it; the rest of the media module stays in Phase 3.

### ADR-019 — Test (staging) deployment on artifex.codespherestudio.site
**Date:** 2026-11-12 · **Status:** Accepted
**Context:** The verified Namecheap Stellar account (`shamimhossen`, server355 / 198.54.125.98) belongs to the developer. Its main domain `codespherestudio.site` runs an unrelated live site from `public_html`, and its DNS is on Cloudflare. The owner wants to test the Artifex site there first and move it to separate production hosting later.
**Decision:**
- Deploy test builds to **https://artifex.codespherestudio.site**: subdomain docroot `~/artifex.codespherestudio.site` (only Passenger's `.htaccess`), app root `~/artifex-app`, Node 24 app created with `cloudlinux-selector`, database `shamimhossen_artifex` (utf8mb4_unicode_ci) with a user that has privileges on that database only.
- Server-side secrets were generated on the server and stored in `~/artifex-secrets.txt` (`chmod 600`). They are never printed in agent output or committed.
- The DNS record for `artifex` goes in **Cloudflare** (the authoritative DNS), not in the cPanel zone.
- `NEXT_PUBLIC_MEDIA_URL` temporarily equals the site URL until R2 exists (no content images before Phase 3).
- The GitHub environment stays named `production`. It targets this test server until the real production hosting exists; moving means replacing that environment's secrets and variables only.
**Consequences:** The existing codespherestudio.site is never touched: deploys only write `~/artifex-app*` and `~/backups`. Moving to production later = create the DB and Node app on the new host (10 §2, §4), update the GitHub secrets/variables, and run Deploy. A new ADR records the production host when it's chosen.

### ADR-020 — Database reads happen at request time, never during `next build`
**Date:** 2026-11-12 · **Status:** Accepted (refines 02 §6 and ADR-011)
**Context:** With Cache Components, anything cached with `"use cache"` that can run during prerendering is baked into the build's static HTML. Our builds run in CI against a **test** database, so build-time reads would ship test data to production (until the cache expired) and make every build depend on a reachable DB.
**Decision:**
- Every public service function is split in two: an exported request-time wrapper that calls `await connection()` (from `next/server`) and then a private `"use cache"` loader with `cacheTag()` + `cacheLife("hours")`. Example: `getSiteSettings()` → `loadSiteSettings()`.
- On a self-hosted server (our single Passenger process) `"use cache"` results live **in memory** across requests until an admin action calls `revalidateTag()`, or the 1-hour fallback passes. This is the runtime cache (Next docs: "Runtime caching considerations").
- Components that use these services render inside `<Suspense>` with a same-size fallback (e.g. `HeaderFallback`). The static shell is prerendered and the data parts stream in within the same response.
- Wrappers catch DB errors, log them and return safe fallbacks (`FALLBACK_SETTINGS`, `[]`) so a DB outage degrades the chrome instead of breaking every page. The pool fails fast (`connectTimeout` 5 s, `acquireTimeout` 6 s).
- No `generateStaticParams` with DB queries (Phase 3+ uses the ISR app-shell pattern instead).
**Consequences:** `next build` needs no database. The first request after a deploy (or a revalidation) pays one query per cache entry; later requests are served from memory. The Next dev server's "Cache" environment was flaky over a long-distance SSH tunnel; production builds are not affected (verified locally with `next start`).

### ADR-021 — CSS-only motion (supersedes the "no decorative/scroll animation" rule in 03 §4)
**Date:** 2026-11-12 · **Status:** Accepted
**Context:** The owner asked for a premium, **animated** site that stays fast on slow mobile networks (most visitors are on phones). 03 §4 originally banned decorative and scroll-triggered animation, and AGENTS §5 bans animation libraries.
**Decision:**
- Motion is **CSS only** (no library, no JS): `animate-rise` (fade + rise entrance, staggered with `stagger-1..3`), `animate-settle` (transform-only entrance for the LCP heading/image, so LCP isn't delayed by an opacity fade), and `reveal` (scroll-driven reveal via `animation-timeline: view()`; browsers without support simply show the content). Hover polish (image scale 1.03, underline, arrow nudge) stays as in 03 §4.
- Durations 600–700 ms with `--ease-out`; nothing loops or autoplays; no parallax and no carousels.
- Every animation is disabled under `prefers-reduced-motion`.
- Never animate the opacity of the LCP element (hero image/heading, product main image).
**Consequences:** Zero added JavaScript and a few hundred bytes of CSS. AGENTS §5 ("animation libraries") still applies.

### ADR-022 — Brand logo as cached static SVGs, refined brand red
**Date:** 2026-11-12 · **Status:** Accepted (replaces the temporary text wordmark in 03 §8)
**Context:** The owner supplied the Artifex logo (traced SVG + 4000 px PNG in `VideoEditing/.../brand/`): a red "A" with a swoosh, RTIFEX, an underline and the tagline "DECOR YOUR DREAMS". The site must stay very fast on mobile, even with a large catalogue.
**Decision:**
- Two web SVGs in `src/assets/brand/`: `artifex-wordmark.svg` (A + RTIFEX, header) and `artifex-logo.svg` (with tagline, footer). Coordinates are rounded to whole units (27 KB → 15 KB; 4.4 KB and 6 KB gzipped). They're imported through `next/image`, so they get **content-hashed, immutable URLs**: phones download them once, not with every page or navigation (inlining would add ~6 KB to every HTML/RSC response).
- The neon source red `#FF0707` is refined to **`--color-brand: #D2161E`** for a more premium look on ivory; the tagline uses charcoal `#3A3F42`. The brand red is used **only for the logo**; the UI palette (ink/walnut) is unchanged.
- Favicons from the "A" mark: `src/app/icon.svg`, `favicon.ico` (16/32/48) and `apple-icon.png` (180 px, ivory background). `public/logo-mark-512.png` is kept for JSON-LD/OG use later.
- Motion: one CSS `clip-path` wipe on the header logo at page load (`animate-logo`, 0.9 s, off for reduced motion). It costs no JavaScript and doesn't affect layout. It only replays on a full page load, not on in-app navigation.
**Consequences:** If the owner later supplies an official vector or exact brand colour, replace the two SVGs and the token. Regenerating needs the one-off script described in PROGRESS's session log (Pillow for the raster icons).

### ADR-023 — Recreate Turbopack's hashed package aliases in the bundle; smoke-test the real bundle in CI
**Date:** 2026-11-12 · **Status:** Accepted
**Context:** After the Phase 2 deploy, the test site showed a **white page**: HTTP 200 with an empty body. The server log showed `Cannot find module '@prisma/client-2c3a283f134fdcb6/runtime/client'`. Turbopack loads server-external packages (Prisma) through hashed aliases in `.next/node_modules/<pkg>-<hash>`, which it creates as symlinks with **absolute** paths on the build machine. `scripts/package-standalone.mjs` didn't carry them into the bundle in a working form, so every database-backed render (header and footer, i.e. every page) failed mid-stream. CI didn't catch it because its e2e tests run `next start` from the repo, not the packaged bundle. The deploy health check only checked for status 200.
**Decision:**
- The packaging script skips `.next/node_modules` in the main copy and recreates each alias as a **relative** symlink to the real package in the bundle's `node_modules` (falling back to a copy where symlinks aren't allowed). It then resolves every alias from `.next/server/chunks/ssr` and **fails the build** if any doesn't resolve.
- New CI step `scripts/smoke-bundle.mjs`: boots `deploy/artifex-app/server.js` against the seeded CI database and requires HTTP 200, a complete document (`</html>`), DB content (`>Sofas<`), the footer, and no module/stream errors in the server log.
- The deploy health check now requires `</html>` and `</footer>` in the body, not just status 200, so an empty 200 triggers the automatic rollback.
**Consequences:** This class of bug fails in CI before it can be deployed. Any future server-external package (e.g. `sharp` in Phase 3) is covered by the same alias handling.

### ADR-024 — Mobile menu opens via Invoker Commands (works before JavaScript loads)
**Date:** 2026-11-12 · **Status:** Accepted
**Context:** CI failed on the mobile-menu e2e test: on a slower machine the test tapped the menu button before React had hydrated, so nothing happened. Real visitors on slow mobile networks would hit the same dead button.
**Decision:** The menu and close buttons carry `command="show-modal"` / `command="close"` with `commandfor="mobile-menu"`, so the browser opens and closes the native `<dialog>` itself from plain HTML (Chrome/Edge 135+, Firefox 144+, Safari 26.2+). The React `onClick` only acts when the browser lacks Invoker Commands. Backdrop click and closing on link tap still use JS after hydration (links navigate anyway before that).
**Consequences:** The menu works the moment the HTML arrives. An e2e test runs with JavaScript disabled to keep it that way. The focus test now checks that focus is inside the open dialog rather than on one specific button, which is the accessibility requirement (05 §5).

### ADR-025 — Catalogue implementation choices (Phase 3)
**Date:** 2026-11-12 · **Status:** Accepted
**Context:** Building F1 (listing, detail, pricing, colours, gallery) and F3 (WhatsApp) under Cache Components (ADR-018) with request-time data (ADR-020), for mostly-mobile visitors on slow networks.
**Decision:**
- **Effective price column.** `Product.effectivePrice Int?` (= `discountPrice ?? regularPrice`, null for "Price on request") with index `[status, effectivePrice]` replaces the `[status, regularPrice]` index. Price sorting uses it with `nulls: "last"` in both directions. It's kept in sync on every product write, like `searchText` (`src/lib/search-text.ts`). Migration `20261112100000_product_effective_price` backfills existing rows.
- **Sort and "On sale" are links, not a `<select>`.** The chips are plain `<a href>`s (`rel="nofollow"`, since pages canonicalise without these params), so they're shareable and work before JavaScript loads, with zero client JS. Changing sort or the filter resets to page 1. This replaces "sort select" in 05 §3.
- **Not-found status.** With Cache Components, request-time pages commit to HTTP 200 before data loads, so a missing product/category or an out-of-range `?page=` renders the branded not-found UI **with `noindex`** but status 200 (Next docs: "Streaming → Status codes"). Search engines drop noindex pages, so SEO impact is minimal. A true 404 (e.g. a cached slug check in `proxy.ts`) is a Phase 8 option. This refines the F1.1/F1.2 acceptance criteria.
- **Gallery** uses CSS scroll-snap + thumbnails + a native `<dialog>` viewer (no library). The first image uses `preload` (Next 16 replacement for `priority`). The mobile sticky WhatsApp bar uses a frame-throttled passive scroll check instead of IntersectionObserver (a fast fling can skip the CTA without ever intersecting).
- **R2 uploads:** `aws4fetch` with `retries: 2` (its default is 10 retries with exponential backoff, which could stall an admin upload for about a minute). Variant widths and URL building live in `src/lib/image-variants.ts` (no `"use client"`) so server code can import them.
- **Demo catalogue.** `SEED_DEMO=true` seeds 31 published demo products (slugs `demo-…`, no photos yet) for CI and test servers. Never set in production. The seeded categories leave Curtains empty to exercise the empty state.
**Consequences:** Listing and product pages are fast and work with minimal JS. Real product photos depend on the R2 buckets and the Phase 7 admin uploader; until then products show the branded placeholder.

### ADR-026 — Product range change (no Doors/Tables, add Chandeliers) and a single header row
**Date:** 2026-11-12 · **Status:** Accepted (updates 01 §4 and 05 §2; ADR-010's "Curtains/doors can hide prices" now applies to curtains and chandeliers)
**Context:** The owner decided to stop selling **Doors** and **Tables** (coffee/side/study) and to add **Chandeliers**. They also asked whether the desktop utility bar (Journal · About · Contact · phone) is needed for a premium look.
**Decision:**
- Seeded categories: Sofas, Dining Tables, Chairs, Beds, Curtains, Chandeliers (in that order). Dining Tables stays (it's a separate category from "Tables"). Chandeliers use the existing fields: material, dimensions, specs (lights, drop), made-to-order and "Price on request".
- Existing databases aren't changed by the seed (it never deletes). On the test server the Doors/Tables categories and their two demo products were removed by SQL, Chandeliers was added by the seed, and the category order and the about/SEO texts were updated.
- **No utility bar.** The logo row is the only header row. Journal/About/Contact stay in the footer and mobile menu; the phone is the header phone icon.
**Consequences:** Six categories fit the desktop header without a "More" menu. The owner confirmed on 2026-11-12 that **Dining Tables stays**.

### ADR-027 — Global search implementation (Phase 4)
**Date:** 2026-11-12 · **Status:** Accepted (implements ADR-007 and F2)
**Context:** F2 asks for instant suggestions and a results page, matching every term against `searchText` with `%`/`_` escaped (09 §3).
**Decision:**
- **Prisma does not escape LIKE wildcards.** Verified on MariaDB 11.4: `contains: "%"` matched all 31 products, while `contains: "\\%"` matched none. So `src/lib/search.ts → escapeLike()` escapes `\`, `%` and `_` for every term before it reaches Prisma.
- **Query pipeline:** normalise (trim, lowercase, collapse spaces, max 60) → up to 5 distinct terms → AND of `searchText LIKE %term%` on published products in active categories, ≤ 200 candidates → ranked in memory (title prefix > title contains > other; then popular, then newest). One `"use cache"` entry per normalised query (tags `products`, `categories`) serves both suggestions and every results page for that query.
- **API:** `GET /api/search?q=` validates 2–60 chars (400 otherwise), returns ≤ 6 products (title, href, prices, image, category) + ≤ 3 categories, `Cache-Control: public, max-age=60`; 503 with `no-store` if the DB fails.
- **Overlay:** one `<dialog id="search-dialog">` in the header, opened by `command="show-modal"` buttons (works before the app bundle loads, like ADR-024). The form submits to `/search` without JS. With JS: 250 ms debounce, AbortController for stale requests, ARIA combobox (↑/↓, Enter, Esc). Loading/stale state is derived from which query a response belongs to (no setState inside the effect).
- **/search page:** `noindex, follow`, 24 per page, search form, "No results" state with category links and WhatsApp; an empty query shows the form.
- **Testing "before JavaScript loads":** e2e tests block `/_next/static/chunks/**` (the app bundle) instead of disabling JavaScript. The small inline scripts that reveal streamed HTML still run, which is what a slow phone actually experiences.
**Consequences:** At catalogue scale (< 2,000 products) LIKE + in-memory ranking is fast; switch to FULLTEXT if it grows (ADR-007).

### ADR-028 — Journal, Contact and About implementation (Phase 5)
**Date:** 2026-11-12 · **Status:** Accepted
**Context:** F4 (Journal), F5 (Contact & Location) and F7 (About), built for mostly-mobile visitors on slow networks.
**Decision:**
- **Map is click-to-load on every device**, not only on mobile (refines F5): the Google Maps embed is ~500 KB of third-party code, so it loads only after "Tap to load the map". Without a valid `mapEmbedUrl` (must start with `https://www.google.com/maps/embed`) the page shows an "Open in Google Maps" card instead. "Get directions" uses `mapLinkUrl`, then lat/lng, then the address.
- **Opening hours.** `src/lib/opening-hours.ts` parses admin labels ("Sat–Thu", "Fri", "Mon, Wed", "Daily") and computes the status in Asia/Dhaka. `OpeningStatus` renders only in the browser (`useSyncExternalStore`, refreshed each minute), so cached HTML never shows a stale status. Unparseable labels show no status. The same parser builds `openingHoursSpecification` for the FurnitureStore JSON-LD.
- **Journal.** 9 posts per page, newest featured on page 1. Related posts: up to 3 sharing a tag, filled with the latest (filtered in memory from the 50 most recent, since the blog is small). Share: Facebook sharer, WhatsApp (`wa.me/?text=`), copy link (the only client JS). Blog Markdown may include images, but **only** R2 key bases or `https://` URLs on the media domain (`safeImageUrl`); product descriptions still drop images. BlogPosting + BreadcrumbList JSON-LD; Open Graph `article` with published/modified times.
- **About.** Story from `SiteSetting.aboutContent` (Markdown, editable), three fixed values limited to confirmed facts, and CTAs. The seed's default About text (and an SQL fill on the test DB, only when empty) avoids unconfirmed claims such as "we manufacture".
- **Demo posts.** `SEED_DEMO=true` adds 4 practical guides (sofa sizing, wood care, dining table size, chandelier sizing) with `demo-` slugs. They can be edited into real launch posts.
**Consequences:** No third-party scripts load unless asked for. A missing map embed URL still gives visitors directions.

### ADR-029 — Homepage implementation (Phase 6)
**Date:** 2026-11-12 · **Status:** Accepted
**Context:** F6 / 05 §3 define the homepage sections. No product, category or hero photos exist yet (they arrive with R2 + the Phase 7 uploader), and the site must stay fast on mobile.
**Decision:**
- **Two streaming boundaries:** the hero (the LCP area) and everything below it. Below-the-fold blocks are fetched in parallel; each is cached under its own tags (`home`, `products`, `categories`, `blog`, `settings`) and **fails soft**: a failing block is logged and hidden instead of breaking the page.
- **No-photo states look intentional:** a typographic hero on ivory with fine lines (the seed's `home/placeholder-hero` key counts as "no image"); category tiles with Lucide line icons per category; the brand intro uses the full logo on sand; product placeholders turn white inside sand-tinted rails (`.rail-tinted`) so cards keep an edge. With a real photo the hero becomes full-bleed with a solid `ink/35` scrim, and category tiles get the bottom gradient scrim (03 §6).
- **Rails:** New arrivals (flagged, else newest), Featured and Popular (by `homeSortOrder`), 8 each: mobile scroll-snap rows with the next card peeking, desktop grids. Promo banners: active ones, filtered by date **at request time** (the clock is read after `connection()`; reading it earlier made `next build` fail), max 2. Latest 3 Journal posts.
- **SEO:** home metadata from settings (`title.absolute`, description, canonical `/`, OG image `/logo-mark-512.png`); Organization, WebSite (SearchAction → `/search?q=`) and FurnitureStore JSON-LD.
- **Performance check** (exit criterion): Lighthouse itself isn't installed (no new dependency), so a Playwright probe applies Lighthouse-like mobile throttling via CDP (1.6 Mbps, 150 ms RTT, 4× CPU) against a local production build with a warm cache. Result 2026-11-12: home LCP 1.36 s, CLS 0, ~330 KB transferred; category/product/journal LCP 1.19–1.24 s, CLS 0. Real Lighthouse/PageSpeed scores are recorded after deploy (Phase 9) and once real photos exist.
**Consequences:** The homepage stays complete and fast before any photos exist, and photos slot in without code changes.

### ADR-030 — Admin authentication and shell (Phase 7, milestone 7a)
**Date:** 2026-11-13 · **Status:** Accepted (implements 07 §1–2 and 09 §2)
**Context:** One predefined admin, shared hosting (no Redis), Cache Components (session reads must be inside `<Suspense>`), and a mostly-mobile owner.
**Decision:**
- **Layering.** Pure helpers live in `src/lib/auth/` (`password.ts`: bcryptjs cost 12 + 07 §1 rules; `session-token.ts`: jose HS256 JWT `{sub, sv, mcp}`, 7 days, cookie `af_session` HttpOnly/SameSite=Lax/Secure on https; `rules.ts`: lockout thresholds, client IP, safe redirect). The DB-backed parts (`getCurrentAdmin`, **`requireAdmin`**, login, password/profile changes, logout everywhere) are in `src/server/services/auth.service.ts`, not `lib/auth`, because they need repositories and `lib` must not import `server` (02 §3). This refines the "requireAdmin in lib/auth" wording in 02/09.
- **requireAdmin is the boundary.** Every admin page and action calls it. It verifies the JWT **and** loads the admin to compare `sessionVersion`, so password changes and "log out everywhere" apply immediately. While `mustChangePassword` is set it redirects to `/admin/account/password` (except that page). `proxy.ts` only redirects when the cookie is missing, renews tokens in their last day, and adds `Cache-Control: private, no-store` + `X-Robots-Tag: noindex, nofollow` to every `/admin` response (login included). Verified that a forged cookie gets no admin content, just a redirect.
- **Brute force (DB, no Redis):** 5 failures per email or 20 per IP in 15 minutes, which also blocks attempts for unknown emails. The IP comes from `CF-Connecting-IP` (the test site is behind Cloudflare), then the first `X-Forwarded-For` hop. Unknown emails still run bcrypt against a decoy hash (constant time). A successful login clears that email's failures. Old rows are pruned opportunistically (5% of logins).
- **Cache Components.** The admin layout renders a static shell (sidebar, drawer via Invoker Commands, logout); pages read the session inside the layout's `<Suspense>`. The nav's active highlight (`usePathname`) also sits inside `<Suspense>`; reading it outside one fails the build on dynamic routes.
- **Password reset CLI** (`npm run admin:reset-password -- --email …`) runs from a developer machine through the SSH tunnel (ADR-017), not on the server (the bundle has no TS runtime). It prompts without echo, enforces the rules, sets `mustChangePassword`, bumps `sessionVersion` and clears the email's lockout.
- **Tests.** Unit: hashing, rules, token tamper/expiry/renewal, lockout, IP, redirects, schemas. E2E (`admin-auth.spec.ts`) changes the admin password, so it runs **only** when `E2E_ADMIN_EMAIL/PASSWORD` are set (CI's throwaway DB), never against a real database.
**Consequences:** Sections not built yet (Products, Categories, Journal, Homepage, Settings) show a "coming soon" page until milestones 7b–7e replace their catch-all placeholders.

### ADR-031 — Admin forms, single-image uploads, settings and homepage editor (Phase 7, milestone 7b)
**Date:** 2026-11-13 · **Status:** Accepted (implements 07 §3.5 hero/banners, §3.6, §4–5)
**Context:** Admin forms must keep what was typed after a failed save (07 §3.2). React 19 resets a `<form action>` after the action finishes, and some fields need live previews.
**Decision:**
- **`AdminForm`** (`components/admin/AdminForm.tsx`) submits with `onSubmit` + `startTransition(action(null, formData))` instead of `<form action>`, so nothing is reset. It shows the result summary and a toast, and exposes field errors through context to `AdminField`, `ImageField` and the hours editor. On success it calls `router.refresh()` (or navigates with `redirectTo`). Server pages compose forms from server-rendered fields; only interactive bits are client components. The admin needs JavaScript; public pages are unaffected.
- **Single images are sent with the form** (hero, banners, share image), one file per request, through the existing sharp → WebP → R2 pipeline (`services/media.service.ts`). Order: upload the new image → save the row → delete the old variants. If the save fails, the new upload is deleted. Only server-generated key bases are ever deleted (`isValidKeyBase`), so seed placeholders and demo paths are safe. The multi-image product uploader (7d) keeps the queued, per-file design in 07 §3.2.
- **Settings tabs are separate routes** (`/admin/settings`, `/contact`, `/location`, `/social`, `/seo`). Each posts a `section` discriminator to one action (`saveSettingsAction`), validated by a Zod discriminated union. The editor reads uncached (`settings-admin.service`, kept apart from `settings.service` so public pages never load sharp). Saving calls `updateTag("settings")`.
- **Input normalisation:** WhatsApp numbers accept local forms (01757-758388) and are stored as 8801XXXXXXXXX. The map field accepts the whole Google `<iframe>` snippet and stores only its `https://www.google.com/maps/embed?…` src. Social links must be https on their own domains. Hero/banner links must be site paths or https (no `//`, `javascript:`).
- **Banner dates** are Dhaka calendar days (UTC+6, no DST): start = 00:00, end = 23:59:59.999 Dhaka time. Order is set with move up/down (rewrites sortOrder 10, 20, 30… in one transaction). Hero and banner changes call `updateTag("home")`.
- **Share image:** Settings → SEO can upload a default OG image (`site/` folder); the homepage uses it, otherwise the logo mark.
**Consequences:** Uploads need R2 configured on the server (they are). Locally without dev R2 keys, saving an image shows "Image storage isn't set up". Featured lists on the Homepage screen arrive in 7f.

### ADR-032 — Ship sharp's full native packages in the deploy bundle (extends ADR-023)
**Date:** 2026-11-13 · **Status:** Accepted
**Context:** Milestone 7b is the first time server code imports `sharp`. Turbopack then adds a `sharp-<hash>` alias next to Prisma's, and file tracing copies sharp's `.node` binary but not libvips (the `.dll` files on Windows; the separate `@img/sharp-libvips-<platform>` package on Linux). The bundle's sharp couldn't load ("Could not load the sharp module"), so uploads would have failed on the server. The alias check also failed because sharp's `exports` map hides `package.json`.
**Decision:** `scripts/package-standalone.mjs` copies every installed `@img/*` package in full into the bundle (npm installs only the build machine's platform, so CI ships the linux-x64 ones). The alias check resolves `<alias>/package.json` as before. When a package hides that path (sharp), the check **loads** the package instead, which proves its native parts work. CI runs this on Linux for every push. Server checked: glibc 2.28 and x86-64-v2 CPU features (SSE4.2, POPCNT), as sharp's Linux binary requires.
**Consequences:** About 8 MB more in the bundle. Any future native package that is traced the same way gets the same load check.


### ADR-033 — Admin categories (Phase 7, milestone 7c)
**Date:** 2026-11-13 · **Status:** Accepted (implements 07 §3.3)
**Context:** 07 §3.3 asks for drag-to-reorder, toggles, a form with an image, and a delete that is blocked while products exist. The owner manages the site from a phone.
**Decision:**
- **Order uses move up/down buttons**, like promo banners (ADR-031), instead of drag-and-drop. Drag needs a library or a lot of pointer/keyboard code and is unreliable on phones; buttons are accessible and fit the dependency policy. sortOrder is rewritten as 10, 20, 30… in one transaction.
- **Slug:** blank means "derive from the name" (`slugify`: ASCII kebab-case, `&` → "and", accents stripped). Typed slugs are normalised the same way. Uniqueness is checked in the service and a P2002 race maps to the same field error. The edit form warns that changing it breaks saved links (no redirects table; out of scope).
- **Rename recomputes product `searchText`** for that category (04 §4) in batched transactions of 100.
- **Image:** optional, one file sent with the form (ADR-031 order: upload → save → delete old). "Remove the current image" clears it. Alt text is the category name (no alt column).
- **Delete** is refused by the service when products exist (also enforced by `onDelete: Restrict`); the list shows "View products" instead of Delete for those rows.
- **Revalidation:** every category mutation calls `updateTag` for `categories`, `products` (product pages show the category; search), `home`, and `category:<slug>` (old and new).
**Consequences:** "View products" links to `/admin/products?category=<slug>`, which becomes a real filtered list in milestone 7d.

### ADR-034 — Admin products (Phase 7, milestone 7d)
**Date:** 2026-11-13 · **Status:** Accepted (implements 07 §3.2 and the product rows of §5)
**Context:** The product form is the largest admin screen: details, colours, specs, SEO and up to 12 photos, used mostly from a phone on shared hosting (one process, limited RAM).
**Decision:**
- **Photos are separate from the details form.** A new product is saved first ("Save and add photos"), then the edit page shows a Photos panel. Each photo is one Server Action request (07 §4); the browser queues files and runs **two uploads at a time**, showing a status per file (waiting / uploading / uploaded / failed) instead of a byte percentage (Server Actions don't report upload progress). Reorder, "Set as featured", alt text and delete save immediately. The first photo becomes featured; deleting the featured photo promotes the next. New photos get the product title as alt text, so alt is never empty. The 12-photo limit is checked on the server before uploading.
- **Order uses up/down buttons** for photos, colours and specs, as for banners and categories (ADR-031/033): accessible on phones, no dependency.
- **Colours and specs** are client-side rows sent as JSON in hidden inputs, validated with Zod (per-row errors map to `colors.0.name` etc.) and written with the product in one transaction (delete + recreate). Spec quick-add labels come from `lib/spec-presets.ts`, keyed by the selected category's slug.
- **Derived columns** are computed in the service on every save: `searchText` (title, category, keywords, material, colour names) and `effectivePrice`. `publishedAt` is stamped on first publish and kept if the product goes back to draft.
- **Slug and SKU** uniqueness is checked in the service; a P2002 race maps to the right field from the error target.
- **Duplicate** copies everything except slug, SKU and photos as a draft, with a free `-copy`, `-copy-2`… slug, and opens the copy.
- **Delete** removes the row (photos, colours and specs cascade), then deletes the photo variants from R2; a failed R2 delete is logged and leaves an orphan, never a broken page.
- **Unsaved changes:** `AdminForm` has an opt-in `guardUnsaved` (beforeunload while dirty; cleared on a successful save). Controls that change the form without input events call `markDirty()` from the form context.
- **Markdown preview** renders with the same `<Markdown>` component as the public page (admin-only client bundle).
- **Revalidation:** product create/update/delete → `products`, `home`, `categories`, `product:<old>` and `product:<new>`; photo changes → `product:<slug>`, `products`, `home`. Duplicates are drafts and revalidate nothing public.
**Consequences:** Drafts can't be previewed on the public page yet (F1.2 `?preview=1` for a signed-in admin); "View on site" shows only for published products in active categories. Two parallel uploads at 11/12 photos could both pass the limit check (13 photos); acceptable for a single admin.

### ADR-035 — Owner layout changes: navigation in the header, compact footer, shorter product images
**Date:** 2026-11-13 · **Status:** Accepted (supersedes parts of ADR-026 and 05 §2–3)
**Context:** After seeing the test site, the owner asked for a simpler homepage, a more compact and premium footer, Journal/About/Contact in the top navigation, a Messenger button, and less tall product photos.
**Decision:**
- **Header:** categories (max 6, minus `HEADER_HIDDEN_CATEGORIES` = Chairs, hidden at the owner's request) then a divider and Journal · About · Contact. Chairs keeps its page, homepage tile and search results. The nav landmark is now labelled "Main".
- **Footer:** logo, short description, social icons, address, phone, WhatsApp (and email if set), © line. Category and company links removed; navigation lives in the header and mobile menu.
- **Floating buttons:** Messenger (`m.me` link from the Facebook URL, new `--color-messenger` token #0866FF) stacked above WhatsApp; both hide on mobile product pages like before.
- **Homepage:** "Collections" heading (no "Shop by category"), "New arrivals" without the "Just in" eyebrow, Featured and Most loved rails removed (the product flags stay). The CTA band heading may use up to 56rem with balanced wrapping so it fits on one line on desktop.
- **Product images:** cards square (1:1, was 4:5); gallery 1:1 on mobile and 4:3 on desktop. Category tiles stay 4:5.
**Consequences:** Featured/Popular flags currently affect nothing public; they're kept for a possible future use (e.g. 7f or a "Featured" filter). Hiding a category from the header is a code constant, not an admin switch.

### ADR-036 — Admin Journal (Phase 7, milestone 7e)
**Date:** 2026-11-13 · **Status:** Accepted (implements 07 §3.4 and the blog row of §5)
**Context:** Posts need a cover photo, inline photos, back-dating and the same editing comfort as products.
**Decision:**
- **Shared editor pieces:** `MarkdownEditor` and `SeoFields` moved to `components/admin/` and are used by products and posts. The editor takes an optional `uploadImage` Server Action; with it, "Insert image" uploads one photo (one request, sharp → WebP → R2 `blog/`) and inserts `![Describe the image](blog/yyyy/mm/hash)` with the alt text selected. The public renderer already allows only our media keys (F4, 09 §4).
- **Image cleanup:** on save, inline keys that were in the old Markdown but not the new one are deleted from R2 (only `blog/` keys); deleting a post deletes its cover and inline images. Cleanup errors are logged, never fail the save. A photo inserted and removed before the first save is an orphan (rare, harmless).
- **Publish date:** a Dhaka calendar day, today or earlier (back-dating only). Public queries don't filter future dates and pages are cached, so scheduling would need more work; it's out of scope. Unchanged day keeps the stored time; today = now; earlier days are stored at noon Dhaka. Blank = keep, or now on first publish.
- **Tags** are normalised on save (lowercase, unique, comma-separated) to match `parseTags` used for related posts.
- **Revalidation:** `blog`, `home`, `post:<old>` and `post:<new>`.
**Consequences:** No draft preview on the public site yet (same as products; the editor's Preview tab covers the content).

### ADR-037 — Draft preview, sitemap and robots; 7f skipped (Phase 8 start)
**Date:** 2026-11-13 · **Status:** Accepted (implements F1.2 preview, 08 §7)
**Context:** Admins need to see a draft before publishing; search engines need a sitemap and robots rules. Milestone 7f (homepage featured lists) lost its purpose when the owner removed the Featured/Most loved rails (ADR-035).
**Decision:**
- **Preview:** `?preview=1` on `/products/[slug]` and `/blog/[slug]` checks the admin session (`preview.service.isAdminPreview`, which reads the cookie only when the param is present). For an admin the page reads the row **uncached** (any status; products in hidden categories too), shows a "Preview" banner with a link back to editing, and is `noindex, nofollow`. Everyone else gets the normal cached, published-only page, so the param leaks nothing. Draft edit pages link to it as "Preview".
- **sitemap.xml:** home, /products, /blog, /about, /contact, active categories, published products in active categories and published posts, with `lastModified = updatedAt`. Read through a `"use cache"` loader tagged `products`, `categories`, `blog`, so admin changes update it; it is request-time (`connection()`), and falls back to the static pages if the database fails.
- **robots.txt:** allow `/`, disallow `/admin`, `/api`, `/search`, point to the sitemap. Built statically from `NEXT_PUBLIC_SITE_URL`.
- **7f skipped.** The product flags stay in the schema and form for possible later use.
**Consequences:** Phase 8 checks recorded in the roadmap. Still open: accessibility pass (axe + manual), PageSpeed on the production domain, Facebook OG check, optional WhatsApp click tracking.

### ADR-038 — Field controls get their ids through context, not cloneElement
**Date:** 2026-11-13 · **Status:** Accepted
**Context:** CI had been red since milestone 7d. After "Save and add photos", client-side navigation to the product edit page crashed ("Something went wrong") with `TypeError: Cannot read properties of undefined (reading 'id')` in `<Field>`, which read `children.props.id` and used `cloneElement` to wire the label. Controls written in a Server Component and passed into the client `<Field>` can arrive as **lazy nodes** without props after client navigation, and server-rendered `<Select>` arrived as its wrapper `<div>`, so its label pointed at the div. A full page load hid both problems, so the bug only showed when navigating inside the admin.
**Decision:** `<Field>` provides `{ id, describedBy, invalid }` through a React context; `Input`, `Textarea` and `Select` are tiny client components that read it with `useFieldControl()` (explicit props win; outside a Field nothing changes). `MarkdownEditor`'s inner Textarea picks it up the same way. A unit test renders a Field whose control is a lazy node; it fails with the old code and passes now.
**Consequences:** Input/Textarea/Select add a few hundred bytes of client JS where they're used on public pages (search, 404). CI also now keeps Playwright traces and page snapshots of failed e2e tests as an artifact, pipes the Next server log, and the serial admin e2e file runs without retries (a retry would replay the one-time password change).

### ADR-039 — Hero photos become a visitor-driven slider; the hero is shorter
**Date:** 2026-11-13 · **Status:** Accepted
**Context:** The owner asked for the homepage hero background to be a slider and for the hero to take less height. AGENTS.md §5 and 03 §Motion rule out autoplay carousels and animation libraries, and the hero photo is the page's LCP image.
**Decision:** A new `HomeHeroSlide` table (`imagePath`, `imageAlt`, `sortOrder`) holds up to 5 photos; `HomeHero.imagePath`/`imageAlt` are dropped, and the migration copies an uploaded photo (not the seed placeholder) into the first slide. The heading and buttons stay server-rendered and fixed; only the photo behind them changes. `HeroSlider` is a small client component: arrows, dots (≥ sm; a "1 / 3" counter on phones so every target stays 44 px), swipe and a polite live region. **No autoplay.** Slides crossfade with CSS (500 ms, off under reduced motion); the first photo is preloaded and never faded in; a photo is fetched only when shown or next in line. The admin manages slides like product photos: the product photo manager became a shared `PhotoManager` (upload queue, alt text, move up/down, delete). The hero is now min-h 60svh mobile / 68vh desktop (was 80svh / 88vh).
**Consequences:** About 1 KB more client JS on the homepage when there are photos. With one photo there are no controls. During a deploy, the old release reads the dropped columns between migrate and swap; the hero falls back to its default text for those seconds (`safely()`).

### ADR-040 — First-party visit/inquiry counts and an admin-set Meta Pixel (supersedes ADR-012's "no analytics")
**Date:** 2026-11-13 · **Status:** Accepted
**Context:** The owner wants to see visits and interactions on the admin dashboard, and to run Facebook ads with the Meta Pixel, set from the admin panel. ADR-012 ruled out analytics and third-party trackers in v1; 06 F3 planned anonymous WhatsApp-click counting (`InquiryClick`, `/api/track`). Constraints: one Node process, no cron or queues (rule 1); no pasted HTML/scripts (rule 6).
**Decision:**
- **First-party counts, cookieless.** A tiny client `SiteTracker` (in the public layout) sends `navigator.sendBeacon('/api/track', {type, path})` on every page view and, through one delegated click listener, on every WhatsApp (`wa.me`), Messenger (`m.me`) and phone (`tel:`) link. `/api/track` is POST-only, same-origin (Origin/Referer vs Host), ≤ 1 KB, Zod-validated, skips bots (user-agent pattern) and signed-in admins (session cookie present), and returns 204. Rows go to `SiteEvent` (`type`, `path` without query, `visitorHash`, `createdAt`). `visitorHash` = first 16 hex of HMAC-SHA256(AUTH_SECRET, Dhaka day | IP | user agent): IPs are never stored and the hash can't be linked across days. Events older than 400 days are pruned while recording, at most once a day per process. `SiteEvent` replaces the planned `InquiryClick` table.
- **Dashboard KPIs** for 7/30/90 days (`?range=`), each with the change vs the previous period: visitors (unique per day, summed), page views, product views, inquiries (WhatsApp + Messenger + call taps) and each channel, inquiry rate (inquiries per 100 visitors), most viewed products, most inquired products (taps on product pages), top pages. If analytics can't load, the rest of the dashboard still renders.
- **Meta Pixel.** Settings → Tracking stores only `SiteSetting.facebookPixelId` (10–20 digits; spaces stripped; pasted code rejected). The site writes Meta's standard loader itself (`src/lib/meta-pixel.ts`): the `fbq` stub is installed at once and `fbevents.js` loads when the browser is idle, so it doesn't compete with the page. Events: `PageView` (every route change), `ViewContent` (product pages: slug, name, price in BDT; not in admin preview), `Search` (search results), `Contact` (WhatsApp/Messenger/call taps, with the product slug on product pages). Admin pages never load it. CSP allows `https://connect.facebook.net` (script, connect) and `https://www.facebook.com` (img, connect).
**Consequences:** When a Pixel ID is set, Meta sets its own first-party cookie (`_fbp`) and receives page URLs and IPs; 05's "we set no tracking cookies" now holds only while the Pixel is off. No consent banner is added (owner's call; revisit if a privacy law or ad policy requires one). Our own counts never set cookies. One extra small INSERT per page view (fine for this traffic); one more client component (~2 KB gzip) on public pages. Numbers undercount visitors who block scripts and are approximate by design.

### ADR-041 — Product photos: 1 main + up to 4 gallery photos
**Date:** 2026-11-13 · **Status:** Accepted
**Context:** The owner wants each product to have one showcase photo plus raw camera shots from other angles, 5 photos in total, with the extra ones visible only on the product page. The data model already had this shape (`ProductImage.isPrimary` + `sortOrder`; cards, listings, home rails and share images read only the primary; the product page gallery shows all, primary first), but allowed 12 photos and called the primary "featured".
**Decision:** `MAX_PRODUCT_IMAGES` = 5, enforced in the service and the admin uploader. The admin calls the primary the **main photo** ("Set as main photo") and explains that the others are the gallery, shown only on the product page. No schema change.
**Consequences:** Products that already have more than 5 photos keep them (nothing is deleted), but no more can be added until some are removed. Less storage and a lighter product page.

### ADR-042 — Production cleanup: drop the Featured flag and home sort order, remove dead code
**Date:** 2026-11-13 · **Status:** Accepted
**Context:** The owner asked for a production-grade cleanup of the database and code. After ADR-035 removed the Featured and Most loved rails, `Product.isFeatured` and `Product.homeSortOrder` still appeared in the admin but changed nothing on the website. A scan of every export and schema field found a few unused exports and one unused component.
**Decision:**
- Migration `20261113200000_drop_product_featured` drops `isFeatured`, `homeSortOrder` and their indexes, and adds `[status, isPopular, publishedAt]` for the popular ordering used by search and related products. The admin form, list filter/badge, validation, seed and tests follow. `isPopular` stays (it ranks search results and related products); its label says so.
- Homepage code keeps only the New arrivals rail (`findNewArrivals` / `getNewArrivals`).
- Removed dead code: `ComingSoon`, `IDLE`, `publicEnv`, and unused type exports. Stale comments fixed. The original brief moved from the repo root to `docs/history/`.
- Footer credit "Developed by Shamim Hossen Badol", linked to the developer's WhatsApp; marked `data-no-track` so it isn't counted as a customer inquiry.
**Consequences:** Existing Featured ticks and home sort numbers are deleted with the columns (they had no visible effect). Every table and remaining field is used by the website or the admin. All dependencies are in use.

### ADR-043 — Search overlay and mobile drawer render outside the streamed header
**Date:** 2026-11-13 · **Status:** Accepted
**Context:** Mobile e2e tests were flaky (search overlay and menu tests failed, then passed on retry). Cause: every public page sends a fallback header in its static shell and streams the real header in later (ADR-020). Both headers contained their own search `<dialog>` and mobile-menu `<dialog>`. When the real header replaced the fallback, an overlay the visitor had already opened (easy with Invoker Commands before hydration, ADR-024) was removed from the page together with anything typed into it. Real phone users on slow connections could hit this too.
**Decision:** The header (fallback and real) holds only the buttons. `SiteShell` renders `<SearchDialog />` and `<MobileMenu>` once, outside the header's Suspense boundary. The drawer's static parts (title, close button, company links) are in the shell; categories and contact links stream into it through an inner `<Suspense>` (`MobileMenuContent`, fallback = company links only), so the drawer stays open while they arrive. Following any link in the drawer closes it (one delegated handler). An e2e check asserts the dialogs exist once and not inside `<header>`.
**Consequences:** No layout change. The overlays work from first paint until navigation, whatever the streaming timing.

### ADR-044 — Mobile-first pass: no sideways overflow, Messenger beside WhatsApp everywhere
**Date:** 2026-11-13 · **Status:** Accepted
**Context:** The owner found the site not mobile friendly and asked for a premium, fast, modern look on phones (admin excluded). A review of every public page at 390 px found: the homepage was 608 px wide (sr-only price labels inside the swipe rows escaped their scroll container because no ancestor inside it was positioned), and the old e2e check missed it by comparing with `innerWidth`; "not found" pages for missing products/posts rendered the header and footer twice (the root not-found page wraps itself in SiteShell and was used inside the site layout); the header logo appeared late (separate SVG + a 0.9 s wipe on every load); oversized floating buttons covered prices and text; generous desktop spacing on phones; the homepage journal stacked three screen-tall cards; buttons were not full width. The sales team (10 people) and marketing (2) answer on both Messenger and WhatsApp.
**Decision:**
- Scroll rows (`ProductRail`, `CategoryTiles`, `LatestPosts`, `Gallery`, `SortBar`, Markdown tables) are `relative`. The e2e overflow check uses `clientWidth` on five pages.
- `src/app/(site)/not-found.tsx` renders only the 404 body (`NotFoundContent`); the root not-found keeps SiteShell for unknown URLs.
- Header logo: `preload`, eager, no entrance animation (supersedes the logo wipe in ADR-022's motion note).
- Messenger next to WhatsApp everywhere a WhatsApp action exists: floating pair, product page (button + sticky bar icon), homepage help band, contact and about pages. New `messenger` button variant.
- Phones: floating buttons 44 px above the safe area (`viewportFit: cover`); sticky product bar respects the safe area; section padding `py-12`; headings keep "View all" on their row; button groups full width; journal swipe row on the homepage and compact rows on /blog; tighter product grid; short sort labels ("Lowest price", "Highest price"); text-only hero without empty space or the stray decorative line; gallery placeholder full bleed.
**Consequences:** No new dependencies, no new client components except reusing existing ones; slightly less JS (no logo animation CSS). Pages feel shorter and calmer on phones. The owner should still upload hero, category and product photos: the layout is designed around them.

### ADR-045 — Mobile header logo reads "Artifex Furniture" on one line
**Date:** 2026-11-13 · **Status:** Accepted
**Context:** The owner asked for the mobile header logo to say "Artifex Furniture" inline, in the same style as the logo. The wordmark SVG is one red path (A + RTIFEX + underline); no font file for the logo lettering exists, so new words can't be drawn as matching paths.
**Decision:** A `lockup` variant of `Logo`: the wordmark (32 px) followed on the same line by "FURNITURE" as real text in the logo red (`text-brand`), bold uppercase sans with slight tracking (`text-logo-word` utility), sized and offset so its cap height and baseline match "RTIFEX" (checked at 390 px). Mobile header only; the desktop header keeps the 40 px wordmark. The link keeps its "Artifex Furniture, home" label; the text is `aria-hidden`.
**Consequences:** No new asset or request; the lockup is 172 px wide and fits between the menu and search buttons from 360 px. If the owner later supplies an official "Artifex Furniture" lockup SVG, it replaces this variant.
**Amended 2026-11-14:** the F of "FURNITURE" is enlarged (1.6×, `text-logo-first`, line height 0 so the baseline stays shared), echoing the oversized A of ARTIFEX. (A utility named `text-logo-initial` was silently dropped by Tailwind, probably because "initial" is a CSS keyword; hence "first".)

### ADR-046 — Delivery challan maker: built and printed in the browser, never stored
**Date:** 2026-11-14 · **Status:** Accepted
**Context:** The sales team hands customers a delivery challan with each order. The owner asked for an admin tool that fills in customer, items (picked from the products), quantities and the salesman, prints a premium document in the style of the shop's printed letterhead (logo left; address, numbers and email right; red rule; faint watermark) with signature lines and a thank-you note, and keeps no record.
**Decision:** `/admin/challan` (admin-only page) loads only product names and the letterhead details (`challan.service`). `ChallanMaker` keeps the draft in React state; `ChallanSheet` renders the A4 sheet for both the on-screen preview and a print copy portalled directly under `<body>`. Print CSS shows only that copy (`body:has(> #challan-print-root) > :not(#challan-print-root)` hidden) on a named `@page challan` (A4, zero margin, exact colours), so other pages' printing is unaffected. The sheet is exactly one A4 page (fixed 210 × 297 mm, overflow hidden); the form watches the preview (MutationObserver) and blocks printing when content would overflow, with up to 10 item rows. There is no challan number (owner's choice); the date defaults to the Dhaka day of the server's request time, so server and browser render the same value. Letterhead numbers, email and website are fixed in `CHALLAN_LETTERHEAD` (01757758388, 01716498858; artifexdecoryourdreams@gmail.com; www.artifexfurniturebd.com), not taken from Settings. No server action, database table or browser storage; the form resets on `afterprint` and on "Clear".
**Consequences:** No audit trail or reprint: a lost challan has to be re-entered (by design). Product names are sent to the admin page (≤ 2000). Pure helpers in `src/lib/challan.ts` are unit-tested; an e2e test fills the form, checks the preview, emulates print media (only the sheet visible), stubs `window.print` and checks the reset.

### ADR-047 — Launch on artifexfurniturebd.com with a fresh database and a new Cloudflare account
**Date:** 2026-11-14 · **Status:** Accepted
**Context:** The owner bought the official domain **artifexfurniturebd.com**, new **Namecheap cPanel** hosting and a separate **Cloudflare account** for R2. The test site (`artifex.codespherestudio.site`, ADR-019) holds demo content.
**Decision:** Start the official site **fresh** (owner's choice): no database or image copy; the first deploy's idempotent seed creates the default categories, business settings (now including `artifexdecoryourdreams@gmail.com` as the contact email) and the admin; real content is entered in the admin. The domain's DNS moves to the new Cloudflare account (required for the R2 custom domain `media.artifexfurniturebd.com`); website records stay DNS-only so cPanel AutoSSL works. The existing GitHub **production** environment is re-pointed to the new server (new SSH host/user/known hosts, new DB URL, new admin secrets) and the repository variables become `NEXT_PUBLIC_SITE_URL=https://artifexfurniturebd.com`, `NEXT_PUBLIC_MEDIA_URL=https://media.artifexfurniturebd.com`, `HEALTHCHECK_URL=https://artifexfurniturebd.com`. A new `AUTH_SECRET` and R2 token are created. No code changes are needed beyond defaults: the domain comes from env (Server Action origins, canonical URLs, sitemap, CSP media host). The step-by-step checklist is `docs/PRODUCTION-LAUNCH.md`.
**Consequences:** The test site stops receiving deploys and should be retired after launch (avoid duplicate indexing). A separate staging environment can be added later as a second GitHub environment if needed.
**Amended 2026-11-14 (live):** the owner set the website records to **Proxied (orange cloud)**. That's fine: the origin has a valid AutoSSL certificate (SSL.com, until May 2027), so Cloudflare SSL mode **Full (strict)** is correct; login rate limiting and visit counting already read `CF-Connecting-IP`. The HTTPS and www → apex redirects are in `public_html/.htaccess` (above Passenger's block, marked ARTIFEX-REDIRECTS) and are loop-safe in any SSL mode (they also accept `X-Forwarded-Proto: https`).

### ADR-048 — Homepage hero slider: autoplay loop, mobile stacked layout (supersedes ADR-039's "no autoplay")
**Date:** 2026-11-15 · **Status:** Accepted
**Context:** The owner found the hero premium on desktop but poor on phones, and asked for an endless, smoothly animated loop without arrows. On phones the landscape photos were cropped to a tall frame (furniture cut off) and enlarged several times; the uploaded photos are only 452 × 254 px. AGENTS.md §5, 05 §1 and ADR-039 ruled out autoplaying carousels.
**Decision:** The owner's explicit request overrides the "no autoplay" rule **for the homepage hero only**. `HeroSlider` advances every 6 s in an endless loop with a 1.2 s crossfade and a slow 7 s zoom on the photo being shown (CSS, transform only). Arrows and the counter are removed; dots (44 px targets) and a pause/play button remain (WCAG 2.2.2), swipe still works. It pauses while hovered or focused, waits while the tab is hidden, restarts its timer after a manual change, and doesn't play (and hides the pause button) under `prefers-reduced-motion`. Layout: phones show the photo as a 4:3 band (16:9 from sm), dots under it on ivory, then the heading and full-width buttons in ink on ivory; from md the original full-bleed photo with scrim and light text, dots bottom right. The first photo stays the preloaded LCP image and is never faded in.
**Consequences:** One timer and a matchMedia subscription on the homepage (no new dependency). AGENTS.md §5, 05 and 03 note the exception. The photos should be re-uploaded at 1600 px wide or more (the admin hint already says so); the current 452 px files look soft on large and high-density screens whatever the layout.
**Amended 2026-11-15:** the owner preferred the text over the photo on phones too, in a shorter frame, and no pause button. Phones now use a 5:4 frame (16:9 from sm) with the photo behind compact text (`text-h2` heading, small subheading, two 40 px buttons side by side; crop anchored right of centre) and light dots at the bottom; md+ is unchanged. The pause button is removed at the owner's request: the slider still pauses on hover/focus, in background tabs, and never plays under reduced motion, but touch users have no explicit stop control (a WCAG 2.2.2 gap the owner accepted).
**Amended 2026-11-15:** with the site proxied, Cloudflare answers GitHub's runners with 403 (bot protection), so the deploy health check now asks the server directly (`curl --resolve <host>:443:$SSH_HOST`), still using the real hostname and verifying its certificate. Stale **environment-level** variables (`HEALTHCHECK_URL`, `NEXT_PUBLIC_*` with the test site's values) were deleted; they override repository variables in the deploy job.

### ADR-049 — Mobile homepage refinements: stacked hero, 3-column collections, compact footer, smaller section titles
**Date:** 2026-11-15 · **Status:** Accepted
**Context:** On phones the hero text over a 5:4 photo (ADR-048's 2026-11-15 amendment) still hid much of the wide, low-resolution photos, the collections swipe row showed only two or three categories at a time, the footer was long, and section titles at `text-h2` felt heavy on small screens. The slow hero zoom also snapped back visibly: the keyframe animation was removed from the outgoing photo while it was still fading out.
**Decision:** This supersedes ADR-048's amendment about the phone hero layout; ADR-048's autoplay loop (6 s per photo, 1.2 s crossfade, no arrows, no pause button, pause on hover/focus and in background tabs, no play under reduced motion) is kept. Phones show the photos as a short 16:9 band (about 220 px tall at 390 px wide) with the dots centred at the bottom of the photo; the eyebrow, heading (`text-h2`), small subheading and two compact buttons side by side sit below the photo on ivory in ink colours. From md the photos fill the hero (min-height 78vh) with white text over a solid scrim; dots are centred at the bottom of the photo on all sizes. The zoom is now a CSS transition on the image (scale 1 → 1.06 over 7 s when a photo becomes active); the outgoing photo keeps its zoom while it fades and resets only after the fade (delay 1.3 s, duration 0). The `hero-zoom` keyframes and `animate-hero-zoom` utility are removed; no zoom under reduced motion. Collections become a 3-column grid of square tiles with small names on phones and tablets, 6 columns of 4:5 tiles from lg. Category line icons are shared in `src/components/site/category-icons.tsx` (`CategoryIcon`, plus a custom `DiningTableIcon`, since lucide has no furniture table icon); the mobile menu drawer uses them for categories without a photo. The footer is compact: centred on phones, smaller logo (h-11), two-line description, social icons, one-line address, phone and WhatsApp as 44 px pill buttons, email link, `py-8 md:py-10`, two columns from md, bottom line centred on phones. A new type token `text-section` (serif 500, 24/30 on phones, 32/40 from md) is used by `SectionHeading` for section titles.
**Consequences:** More of each photo and more categories are visible on phones, and the page is shorter. No new dependency. 03 and 05 are updated; `text-h2` remains for feature headings (brand intro, WhatsApp band, product description) and the phone hero heading.


### ADR-050 — Homepage: no visible Collections heading, phone footer without call buttons, story card on phones
**Date:** 2026-11-15 · **Status:** Accepted
**Context:** The owner pointed out that the phone footer repeated the phone and WhatsApp buttons already shown as floating buttons, that the Collections heading and its "All furniture" link repeated the hero's "Browse products" button right above the tiles, that the two hero buttons left empty space on the right on phones, and that the story section looked plain on phones. The owner also wanted © on the left and the developer credit on the right (credit below © on phones).
**Decision:** The Collections heading is removed visually on all sizes; a screen-reader-only `h2` "Collections" keeps the section labelled and the heading outline intact. On phones the hero's two buttons share the full width (`flex-1`, 44 px tall); md+ is unchanged. The footer's phone and WhatsApp pill buttons show from md only; on phones the footer is logo, two-line description, social icons as round outlined buttons, a short walnut rule, the address (icon above, centred) and the email with an icon. Bottom line: © first (left from sm), developer credit second (right from sm, below © on phones). On phones the brand intro is one centred sand card: small logo, walnut rule, eyebrow, `text-section` heading, body text and an outlined pill "Our story" link; md+ keeps the logo panel beside the text. This changes ADR-049's footer and collections notes.
**Consequences:** Phones keep calling and WhatsApp through the floating buttons (ADR-044). No new dependency or token. 05 is updated.

### ADR-051 — Phone hero: text over the photo band, buttons below, tighter dots
**Date:** 2026-11-15 · **Status:** Accepted
**Context:** After ADR-049/050 the owner wanted the hero title and description back over the photo on phones, with only the buttons outside the slider, and the dots a little closer together and lower.
**Decision:** `HeroSlider` takes the text as `children` and the buttons as `actions`. On phones the photos, a solid `bg-ink/45` scrim and the dots fill a band (min-height 60vw, grows with longer text) holding the eyebrow, `text-h2` heading and small subheading in white; the buttons follow below on ivory, sharing the full width. Phone dots use 24 × 32 px targets (about 24 px apart) at the band's bottom edge. From md the band wrapper is static, so the photos cover the whole hero behind the text and buttons, unchanged (dots keep 44 px targets, `bottom-4`). This supersedes ADR-049's phone hero layout (text below the photo).
**Consequences:** No new dependency. 05 is updated. Phone dot targets meet WCAG 2.5.8 (24 px) rather than the 44 px used elsewhere.

### ADR-052 — Phone homepage: one standard section spacing, help band as an inset card
**Date:** 2026-11-15 · **Status:** Accepted
**Context:** On phones the homepage sections used mixed vertical padding (8–48 px), and the owner asked for one standard space between sections, the help band ("Not sure what fits your space?") inset with space around it like the story card (ADR-050), and no location icon in the phone footer.
**Decision:** On phones every homepage section below the hero uses `py-8` (32 px top and bottom, so 64 px between two plain sections and 32 px from a section edge to its content); the hero's button row has no bottom padding, so the 32 px of Collections sets the gap. The help band becomes a sand card inside the container (`px-6 py-10`, `text-section` heading, `text-body` text) on an ivory section; from md it stays the full-width sand band. The footer's map-pin icon is hidden on phones (address text only). md+ spacing is unchanged.
**Consequences:** No new token or dependency. 05 is updated.

### ADR-053 — Phone homepage: single 32 px section gap, no floating buttons
**Date:** 2026-11-15 · **Status:** Accepted
**Context:** ADR-052 gave every phone section 32 px top and bottom padding, so two neighbouring sections added up to 64 px, which the owner found too much. The owner also asked to remove the floating Messenger/WhatsApp buttons from the homepage on phones (the hero buttons and the help card already offer contact).
**Decision:** This supersedes ADR-052's spacing rule. On phones each homepage section adds only top padding (`pt-8`); the tinted New arrivals rail keeps `py-8` inside its sand and a `mt-8` margin; a wrapper around the sections adds `pb-8` before the footer. So the space between any two sections, or between a section and a sand band's edge, is 32 px. The homepage renders a hidden `data-hide-whatsapp-fab` marker, which the existing CSS rule uses to hide the floating buttons on phones (as on product pages); desktop keeps them. md+ spacing is unchanged.
**Consequences:** No client JS added. An e2e test checks that the floating buttons are hidden on the phone homepage and still shown on other pages. 05 is updated.

### ADR-054 — No product colours; product saves return to the catalogue list
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** The owner confirmed products have no colour variations, so the colour rows in the admin form, the swatches on product pages and the `{color}` WhatsApp placeholder were unused. The owner also asked that saving a product (new or edited) goes back to the product list instead of staying on the form.
**Decision:** Remove colours everywhere. Migration `20261116000000_drop_product_colors` drops the `ProductColor` table and strips `{color}` from the saved WhatsApp product template; the schema, Zod schema (`colors`, `MAX_COLORS`), repositories, search text, WhatsApp builder (placeholders are now `{business}`, `{product}`, `{price}`, `{url}`), product page, admin form, seeds and tests no longer mention colours. This supersedes F1.4 and the colour parts of F2/F3. The create and edit product forms now redirect to `/admin/products` after a successful save, with the toast ("Product created. Open it to add photos." / "Product saved."). This supersedes the "Save and add photos" step of ADR-034: photos are still added on the edit page (open the product from the list). Duplicate still opens the copy's edit page.
**Consequences:** One destructive migration (colour rows are deleted; nothing else). Existing products keep any old colour names in `searchText` until they are saved again or their category is renamed (harmless: searching a colour name may still match). The product page ships slightly less client JS.

### ADR-055 — Premium admin theme: Manrope, espresso sidebar, gold accent, CSS motion
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** The owner asked for a more premium, animated admin with a premium font and colours, and a sidebar that stays fixed instead of scrolling with the page.
**Decision:** Admin only (the public site is unchanged). `src/app/admin/layout.tsx` loads **Manrope** with `next/font` (self-hosted, admin routes only) and sets `.admin-root`, which swaps `--font-sans` to Manrope and softens the radii (6 px / 10 px) for everything inside the admin; page titles stay Cormorant. New tokens in `globals.css`: `espresso`, `espresso-soft`, `espresso-line`, `espresso-muted` (sidebar), `gold` / `gold-dark` (accent; `gold-dark` is 4.8:1 on white for text and icons), and `shadow-card` / `shadow-lift` / `shadow-float` (admin elevation). New utilities: `admin-card` (white card with border, 14 px radius and soft shadow), `admin-lift` (hover lift), `admin-canvas` (ivory with a faint warm glow), `admin-sidebar`, `admin-nav-link` (gold active bar), and CSS-only animations `animate-admin-page` (each page fades up via `src/app/admin/(panel)/template.tsx`), `animate-admin-nav` (staggered sidebar items on first load), `animate-admin-line` (gold rule above page titles), `animate-admin-pop` (toasts, login card) and `admin-stagger` (cards and list rows). The desktop sidebar is `position: fixed`, full height, `overflow: hidden`, with row heights that scale with the viewport height (`clamp(2.25rem, 5.4vh, 2.75rem)`) so it fits down to ~600 px tall screens; only the main area scrolls. The mobile top bar and drawer use the same espresso style. All motion is off under `prefers-reduced-motion` (existing global rule). No animation library, no new runtime dependency.
**Consequences:** The admin downloads one more font (Manrope, latin subset). Shadows exist only in the admin. 03 is updated.

### ADR-056 — Publish/unpublish switch on the product list
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** The owner wants to switch a product between Draft and Published from the catalogue list, without opening the edit form.
**Decision:** Each row on Admin → Products shows a switch (`ProductStatusToggle`, a `role="switch"` button with `aria-checked`, labelled "Published: “<title>”") in place of the status badge. It calls `setProductStatusAction(id, status)` → `requireAdmin()` → Zod (`idSchema`, `productStatusSchema`) → `setProductStatus` service → `findProductStatus` / `writeProductStatus` repo, then revalidates like any product save (`products`, `home`, `categories`, `product:<slug>`). The first publish stamps `publishedAt`; going back to draft keeps it (same rule as the form). The switch flips optimistically (`useOptimistic`), shows a toast, and reverts on failure. A published product whose category is hidden says so in its row ("Hidden: its category is hidden").
**Consequences:** No new dependency or token. Unit tests cover the service; the products e2e test unpublishes and republishes from the list. 07 is updated.

### ADR-057 — Every product image is square (1:1)
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** On desktop the product page gallery used a 4:3 frame (ADR-035) with `object-cover`, so square product photos lost their top and bottom and looked wrong; phones already showed 1:1. The owner wants product images placed 1:1 everywhere.
**Decision:** This supersedes ADR-035's desktop gallery ratio. Every product image frame is `aspect-square` at all sizes: the product page gallery (main image, empty placeholder and loading skeleton), thumbnails, product cards (already 1:1), the search overlay results (was 4:5) and the admin product Photos preview (was 4:3). Images keep `object-cover`, so non-square uploads are trimmed at the edges; the admin Photos panel tells the owner square photos look best. Category, banner, hero and blog images keep their own ratios (they aren't product images).
**Consequences:** On desktop the main gallery image is about 620 px square at 1440 px wide (the column width is unchanged). No new token or dependency. 03 is updated.

### ADR-058 — Shrink and re-encode photos in the browser before upload, with retries
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** The owner reported that some photos fail with "Check your connection and retry" while others from the same batch upload fine, and that editing a failing photo slightly and saving it again makes it upload. That message only appears when the request itself fails before the Server Action answers (server-side validation errors come back as normal messages). The likely causes on Namecheap shared hosting are the host's request firewall (ModSecurity) rejecting particular file bytes, which a re-save changes, and large phone/camera photos (5–10 MB, 12–48 MP) that take long to send and are heavy for sharp within the account's memory limit. Server logs couldn't be read from this session, so the fix covers both causes.
**Decision:** `src/lib/prepare-upload.ts` (no new dependency: `createImageBitmap` + canvas) resizes every chosen photo in the browser to at most **2400 px** on the longest side (EXIF rotation applied) and re-encodes it as WebP (quality 0.9; JPEG on white where the browser can't encode WebP). If preparation fails, the original file is sent as before. `sendImageWithRetry` sends it and, if the request throws (not when the server returns an error), retries twice after 1.5 s and 3 s, each time with a fresh re-encode at quality 0.86 then 0.82 (different bytes). After three failed requests the admin sees a specific message (check the connection; if only this photo fails, save it again as JPEG). Used by the photo manager (product photos, hero slides; shows "Retrying (try 2 of 3)…"), the Journal's "Insert image", and `AdminForm` for single-image fields (categories, banners, hero, SEO image), where only forms that carry an image are retried, so other saves are never sent twice. The browser now accepts originals up to **40 MB** (they're shrunk first); the server limit stays 10 MB per request and the server still validates every file with sharp. On the server, `processImage` now decodes once, rotates and shrinks straight to the largest variant (1600 px) as raw pixels, then makes the three WebP variants from that, instead of re-encoding the full-resolution original first.
**Consequences:** Uploads are typically 10–50× smaller and faster, and server memory per upload is far lower. Stored images are unchanged in size (the largest variant is still 1600 px). Photos are re-encoded twice (browser, then server), with no visible loss at these qualities. If uploads still fail after this, the next step is to read the cPanel error log for ModSecurity hits and ask Namecheap to whitelist the rule for `/admin`.

### ADR-059 — Specs replace SKU/material/dimensions; dining-table default specs; product form layout
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** The owner asked for default specification rows for dining tables, for SKU, material and dimensions to be handled as specifications rather than separate fields, for the Details section to go (keywords and Made to order into the first section), for Save to be always visible at the top right, and reported that the SEO title and description "didn't update". No custom SEO title was found on any live product. Two real gaps were found: link previews (`og:title`/`og:description`) always used the product title and short description, ignoring the SEO fields; and Next keeps previously visited pages mounted (hidden) and reuses them, so a reopened edit form could show and resubmit stale values (for example after a status change from the list switch, or SEO fields typed in an earlier visit).
**Decision:**
- **Schema:** migration `20261116100000_specs_replace_sku_material_dimensions` copies existing `sku`, `material` and `dimensions` values into `ProductSpec` rows labelled SKU / Material / Dimensions (skipped when the product already has that label), then drops the three columns (their indexes go with them; nothing is named, see ADR-054). Search text now indexes specification **values** (not labels) instead of material. The product page's quick facts read the Material and Dimensions spec rows; the JSON-LD `sku` reads an optional "SKU" spec row. The SKU uniqueness check is gone.
- **Default specs:** `defaultSpecsFor("dining-tables")` returns Product Name, Product Type, Material, Tabletop, Seating Capacity, Number of Chairs, Chair Upholstery, Surface Finish, Color & Design, Style, Room Type, Usage. A new product gets these rows when its category is Dining Tables, and switching category swaps them only while every row value is still empty (typed work is never replaced). They are ordinary rows: the admin can remove any; every row that stays needs a value (existing validation), so the product can't be saved with an empty one. Removed defaults can be added back with Quick add. Existing products are never auto-filled.
- **Form:** sections are Basic info (now also Search keywords and Made to order), Pricing, Specifications, Visibility, Search engines (no longer collapsed). The Details section is gone. On the product pages Save sits in a slim sticky top bar (`AdminSaveBar`: breadcrumbs left, Save right); `AdminForm` renders its button there through a portal (`submitSlot`, `form` attribute), keeping the pending state. Other admin forms keep the sticky bottom bar.
- **SEO fixes:** Open Graph title/description use the SEO fields when set. The edit form is keyed on the product's `updatedAt`, so a cached or restored page re-mounts with the saved values.
**Consequences:** One migration that changes data (values are preserved as spec rows; nothing is lost). Up to three extra spec rows per existing product (they count toward the 40-row limit). Google only shows a new SEO title after it recrawls the page.

### ADR-060 — One SEO description per product; the product page shows only the full description and specs
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** The owner finds the short description under the buttons on the product page unnecessary. They want the short description and the SEO description to be the same thing, used only for search engines, and the product page to show just the full description and the specifications.
**Decision:** `Product.shortDescription` (VARCHAR 300, required) is now the product's **SEO description**: the meta description, Open Graph/link-preview description and JSON-LD description. It's edited in the admin's Search engines section as "SEO description" (required, counter, Google-style preview), no longer in Basic info. Migration `20261116200000_product_seo_description_merge` copies any separately typed `Product.seoDescription` into `shortDescription` (it wins), then drops `Product.seoDescription`. Categories and posts keep their own optional `seoDescription`. The product page no longer shows the short description or the quick facts (Material/Dimensions, which repeat the specs table): the info block ends with the WhatsApp/Messenger/call buttons, and below it are the full description and the specifications. This supersedes the short-description and quick-facts parts of ADR-059, 05 and F1.2.
**Consequences:** One migration that changes data (a typed SEO description replaces the short description; nothing else changes). Google shows about 155 characters, so the hint suggests one or two sentences; up to 300 are allowed so existing text stays valid.

### ADR-061 — Phone footer trimmed; product page spacing; single-photo gallery fix
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** The owner asked for a simpler phone footer (logo, then address, email and social icons; no copyright section), a product page without the visible "Description" heading, less space above the rule and above the related products, and only "You may also like" on the related section. They also reported that on desktop a product with a single photo showed it as a tiny thumbnail.
**Decision:**
- **Footer (phones only):** logo → address → email → social icons, centred; the short description and the © line are hidden below `sm`/`md`. The developer credit line stays. md+ is unchanged (social icons stay under the description there; the icons render once per layout, `md:hidden` / `hidden md:flex`).
- **Product page:** the description starts right under the horizontal rule; its "Description" heading is screen-reader only. Space above the rule drops from 64 px to 40 px (48 px from md) and below it from 48 px to 32 px (40 px from md). The related section is headed "You may also like" (the "Related pieces" title is gone) and sits 48 px (56 px from md) below the specs instead of 80 px.
- **Gallery:** the desktop two-column layout (thumbnail strip + main photo) only applies with 2+ photos; with one photo the main image fills the column. Previously it was placed in the 5.5 rem thumbnail column.
**Consequences:** No new token or dependency. 05 is updated.

### ADR-062 — No Quick add buttons for specifications
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** The owner asked to remove the Quick add specification buttons from the add/edit product page.
**Decision:** The specs editor no longer shows Quick add buttons; rows are added with "Add specification" (type the label and value). The per-category quick-add lists and `specPresetsFor` are removed. Default rows for Dining Tables (ADR-059) stay; a removed default row is added back with "Add specification". This supersedes the quick-add part of 07 §3.2 and of ADR-059.
**Consequences:** Less code in the product form. The e2e test adds its specification row by hand.

### ADR-063 — Custom-quote card instead of "Price on request" on the product page
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** Most Artifex products have no fixed price: they're made to the customer's size, fabric and finish, so the price fields are usually left empty. The product page then showed a bare "Price on request" line and, separately, a "Made to order" badge. The owner asked for something more premium that invites the customer to ask for a price based on their customisation.
**Decision:** When `regularPrice` is empty, the product page shows `CustomQuoteCard` in place of the price and the Made to order badge: a **compact** sand card (about 130 px tall on a phone) with a walnut accent bar, serif heading "Priced to your design", one line ("Made to order: message us for a quote based on your customisation.") and three short points with icons on one line (Your size · Fabric & finish · Free quote). The buttons right below it read "Get a quote on WhatsApp" / "Get a quote on Messenger" (also the mobile sticky bar), and the mobile bar and the `{price}` message placeholder say "Custom quote". Products with a price are unchanged (price display, plus the Made to order badge line when that box is ticked). Listing cards and search keep the short "Price on request"; JSON-LD keeps omitting the offer. The admin Regular price hint and the "Shown on the website as" preview explain that a blank price shows the quote card. The Made to order checkbox stays for priced products.
**Consequences:** No new token or dependency (lucide icons Ruler, Palette, BadgeCheck). The card stays flat, like the rest of the public site. 05, 06 and 03 are updated.

### ADR-064 — Compact phone footer
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** After ADR-061 the owner found the phone footer still too tall: a decorative rule under the logo, extra space between lines, and space above and below the social icons.
**Decision:** Phones only: the walnut rule under the logo is removed; the footer's vertical gaps go from 24 px to 12 px and its padding from 32 px to 24 px; address and email have no extra gap and the email row is 32 px tall (was 44 px); social icons are 40 px circles (44 px from md) with a small negative top margin; the credit bar is 8 px top/bottom with a 32 px link row. Tap targets stay at least 32 px (WCAG 2.5.8 asks for 24 px). md+ is unchanged.
**Consequences:** No new token or dependency. 05 is updated.

### ADR-065 — No breadcrumbs on the phone product page
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** The owner asked to remove the browsing path (Home / Category / Product) from the product page on phones.
**Decision:** On the product page the visible breadcrumbs are hidden below md (`hidden md:block`) and the title moves up to sit right under the gallery gap; from md they show as before. The BreadcrumbList JSON-LD is unchanged, so search engines still get the path. The category stays reachable from the header menu.
**Consequences:** No new token or dependency. 05 is updated.

### ADR-066 — Challan as a gate pass: larger letterhead, optional driver details
**Date:** 2026-11-16 · **Status:** Accepted (extends ADR-046)
**Context:** The owner wanted the challan to double as the gate pass for the delivery vehicle, with the letterhead logo and contact details a little larger. The longer title at the old h2 size would run into the Salesman/Date block.
**Decision:** The sheet title is "Delivery Challan / Gate Pass" at the `text-h3` size (one line, never wrapping); the Salesman/Date block does not shrink. The logo is 24 mm tall (was 20 mm) and the address/cell/email use `text-body` (was `text-small`). The draft gains `driverEnabled` (off by default), `driverName`, `driverPhone` and `vehicleNumber`; when enabled, a compact "Driver & vehicle" row of three columns prints under the items, with empty values left blank on a dotted line to fill in by hand. None of the driver fields is required. Space above the signatures (pt-12) and the footer band (mt-8) is trimmed slightly so 7 items with notes still fit with driver details on. Still nothing is stored (ADR-046).
**Consequences:** About one item row fewer fits on the page than before; the existing overflow check still blocks printing when content would run past the A4 page, and its message now also suggests turning off driver details. No new token or dependency.

### ADR-067 — Invoice maker, built like the delivery challan
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** The owner wants to print invoices (bills) for customers, with the same letterhead and footer as the delivery challan, along the lines of their current hand-made bill: customer, itemised rows with quantity, unit, unit price and line total, then total, advance and due.
**Decision:** A new admin page **Admin → Invoice** (`/admin/invoice`), working exactly like the challan (ADR-046): filled and printed in the browser only, no server action, no table, no browser storage; the form clears after printing (`afterprint`) and "Clear". The challan's letterhead, watermark, red rule, red website band, A4 sheet class and overflow check move into `components/admin/print/Letterhead.tsx`, used by both sheets (the challan looks the same). Pure helpers in `lib/invoice.ts` (amount parsing with up to two decimals and lakh commas, line totals, totals, `invoiceProblems`, lakh-grouped `formatAmount`), unit-tested against the owner's sample bill (৳ 1,40,170 total, ৳ 10,000 advance, ৳ 1,30,170 due).
- **Form:** customer name (required), phone and address (optional); up to 15 items, each with a description (product type-ahead or free text), quantity (decimals allowed), unit (suggestions pcs/set/yds/feet/sft/rft/meter/kg, or any text) and unit price, with the line total shown; discount and advance (optional) with a live summary; date and optional invoice number.
- **Sheet:** letterhead → "Invoice" with a brand-red accent, invoice no. (when set) and date → "Bill to" with dotted leaders → table (SL, Description, Qty, Unit, Unit price, Total) → right-aligned Subtotal, Discount and Advance paid (only when set, as "− ৳"), and a bold **Amount due** on sand → customer's and authorised signatures → red website band. One A4 page; the form warns when it would overflow.
- **Print:** a copy portalled under `<body>` as `#invoice-print-root`; the print CSS now covers both roots. Sidebar gains "Invoice" (ReceiptText icon); sidebar rows scale down to 32 px on short screens so nine items still fit without scrolling.
**Consequences:** No new dependency, token or table. Nothing is kept: to keep a copy the admin uses "Save as PDF" in the print dialog. Numbering is manual (optional field) because nothing is stored. An e2e test covers fill → totals → print → clear.

### ADR-068 — Tighter phone product page; footer clears the phone product bar
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** The owner wanted the phone product page more compact (less space above and below the rule, the same small space before Specifications and before "You may also like"), and noticed the social icons in the footer sat right against the fixed price/contact bar at the bottom of phone product pages.
**Decision:** This supersedes ADR-061's phone spacing. Phones: 24 px above and below the rule (was 40 / 32 px), 24 px between the description and Specifications (was 40 px) and 24 px before "You may also like" (was 48 px). md+ is unchanged. The product's sticky bar carries `data-product-bar`; below lg, a footer on a page with that bar gets bottom padding equal to the bar (4.5 rem + safe area), so the bar never covers the social icons or the credit line. The phone footer's brand/contact block also gets 32 px below the social icons (was 24 px).
**Consequences:** No new token or dependency. 05 is updated.

### ADR-069 — Quote card wording: "Ask for price", showroom mention
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** "Price" reads more naturally than "quote" for most Bangladeshi customers, and the card's line repeated "Made to order" and didn't mention the showroom.
**Decision:** This updates ADR-063's wording. The buttons under the card read "Ask for price on WhatsApp" / "Ask for price on Messenger" (also the phone sticky bar's Messenger label). The card's line reads "Every piece is made to your size and finish. Message us for your price, or visit our Uttara showroom." Heading and the three points are unchanged.
**Consequences:** Copy only. 03 and 06 are updated.

### ADR-070 — One workflow run per deploy (CI no longer runs on push to main)
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** Every "commit and deploy" started two runs: CI on the push to `main`, and the manually started Deploy, which runs the same CI again before deploying. The owner wants exactly one run.
**Decision:** `ci.yml` no longer triggers on push to `main`; it runs on pull requests, when called by `deploy.yml` (`workflow_call`), and by hand (`workflow_dispatch`, "Run workflow"). Deploy is unchanged: started by hand, CI first, then the release. So a push followed by a deploy is a single run that both tests and deploys.
**Consequences:** A push to `main` without a deploy isn't tested automatically; run CI by hand if needed. This supersedes the "runs on every push" note in 10 §5.

### ADR-071 — No developer credit on phone product pages
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** The owner asked to remove "Developed by …" from the product page on phones.
**Decision:** Below md, on pages with the product's sticky bar (`data-product-bar`, i.e. product pages), the footer's bottom bar (© line and developer credit) is hidden. Every other page shows both on phones too: this reverses ADR-061's "no © line on phones" (the owner clarified that only the product page drops them). Tablets and desktop are unchanged.
**Consequences:** No new token or dependency. 05 is updated.

### ADR-072 — Homepage rail for each category with products
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** The homepage only had the New arrivals rail (the Featured / Most loved rails were removed in ADR-035). The owner wants a product list for each category (Sofas, Dining, Beds, Curtains…) when it has items.
**Decision:** After New arrivals, the homepage shows one `ProductRail` per active category that has published products, in the admin's category order: the category name as the title, "View all" to the category page, up to 8 products (Popular first, then newest). Categories without published products are skipped, so a rail appears as soon as a category gets items. One query (`findCategoryRails`: categories with their top products), cached under the products, categories and home tags, so product and category saves refresh it. On phones the rails use the standard 32 px section gap (ADR-053) and scroll sideways like New arrivals; on desktop stacked category rails use 48 px top/bottom padding instead of 96 px.
**Consequences:** A product can appear in both New arrivals and its category rail. The homepage gets longer as categories fill up; images are lazy, so the cost is mostly HTML. 05 and 06 are updated.

### ADR-073 — Challan and invoice keep the form after printing
**Date:** 2026-11-16 · **Status:** Accepted
**Context:** The challan (ADR-046) and the invoice (ADR-067) cleared the form when the print dialog closed ("print and vanish"). The owner wants the form kept after printing, to reprint or adjust; both pages already have a Clear button for starting over.
**Decision:** The `afterprint` reset is removed from both makers. Printing leaves the form as it is; only "Clear" empties it. Nothing is stored either way (no server, no browser storage), so leaving or reloading the page still starts fresh. This supersedes the "clears after printing" part of ADR-046 and ADR-067.
**Consequences:** No new dependency. The e2e tests check that the form is kept after printing and emptied by Clear. 07 is updated.

### ADR-074 — Product ref on product-page Messenger links
**Date:** 2026-11-17 · **Status:** Accepted
**Context:** Meta ads will drive WhatsApp and Messenger inquiries. Product-page WhatsApp links already pre-fill the product name and URL, but the Messenger link (`m.me/<page>`) didn't say which product the visitor was looking at, so staff couldn't tell where a Messenger chat started.
**Decision:** `toMessengerUrl` takes an optional `ref`, added as `?ref=<ref>` to m.me links only (never to fallback Facebook URLs), and only when it matches `^[a-z0-9-]{1,64}$`. Product pages pass `product-<slug>` (cut to 64 characters). Other pages keep the plain m.me link. The Contact Pixel event and first-party click counting are unchanged (they classify by host).
**Consequences:** No new dependency, no schema change. Messenger passes the ref to the Page inbox for new conversations. Unit tests cover the ref rules.

### ADR-075 — Default specification rows for Sofas
**Date:** 2026-11-17 · **Status:** Accepted
**Context:** The owner wants sofas to start with a standard set of specifications, as dining tables do (ADR-059).
**Decision:** `defaultSpecsFor("sofas")` returns Product Type, Frame Material, Upholstery, Foam, Legs, Seating Configuration, Seater Dimensions, 1 Seater Dimensions, Sofa Width, Pillow Filling, Pillow Quantity. Same rules as dining tables: a new Sofas product (or switching to Sofas while the rows are still empty) gets these rows; any can be removed; every row that stays needs a value; existing products are never auto-filled.
**Consequences:** Copy/config only. 07 is updated.

### ADR-076 — Price range option for products
**Date:** 2026-11-17 · **Status:** Accepted
**Context:** The owner wants to show a price range for some products instead of the exact price, without falling back to "no price" (the custom-quote card).
**Decision:** New nullable column `Product.maxPrice`. The admin Pricing section has a price type: **Fixed price** (price + optional discount, as before), **Price range** ("From" stored in `regularPrice`, "To" in `maxPrice`, which must be higher) or **No price** (custom-quote card, ADR-063). Validation keeps only the fields of the chosen type, so a range never has a discount and a fixed price never has a `maxPrice`. `getPriceInfo` returns `{ kind: "range", min, max }` when `maxPrice > regularPrice`; it shows as `৳ 40,000 – ৳ 60,000` on cards, search, the admin list, the product page, the phone sticky bar and the WhatsApp `{price}` placeholder. `effectivePrice` (sorting) is the lowest price; the Pixel ViewContent value is the lowest price; JSON-LD uses an `AggregateOffer` (lowPrice/highPrice).
**Consequences:** One additive migration (`20261117000000_product_price_range`); existing products are unchanged (fixed or no price). No new dependency. 04, 06, 07 and 08 are updated.

### ADR-077 — Invoice: 15 items really fit one A4 page; Print measures the sheet
**Date:** 2026-11-19 · **Status:** Accepted
**Context:** The owner reported that the invoice warned "Too much for one A4 page" as soon as an 11th item was added, and that clicking "Print invoice" didn't help. Reproduced: with 11 ordinary rows the sheet was 1,139 px tall against the 1,123 px A4 page, so ADR-067's "up to 15 items" could never be reached. The overflow flag was also only updated by a MutationObserver on the preview, so Print acted on the last observed value (web fonts arriving or a window resize changed the layout without updating it), and the sheet's text sizes followed the window width (the type utilities step down below 48rem), so the measured preview and the printed page could break lines differently.
**Decision:** This refines ADR-067's sheet. (1) The invoice sheet is tighter: table rows `py-1` with tight leading, header `py-1.5`, customer name and phone on one line in "Bill to" (address below, full width), smaller gaps before the title, "Bill to", table and totals, totals rows `py-0.5` (Amount due `py-1.5`), 40 px above the signature lines (was 48) and 24 px above the red band (was 32). With 15 one-line items, an address, discount and advance, about 15 mm stays free; long descriptions that wrap still trigger the warning. (2) "Print invoice" measures the preview at the moment of the click (`invoicePrintProblems(draft, overflows)` in `lib/invoice.ts`), shows the warning and scrolls it into view instead of printing when the sheet overflows. The preview is also re-measured when web fonts finish loading and on window resize. (3) Inside `.challan-sheet` the type utilities (`text-small`, `text-body`, `text-h3`) always use their md+ sizes (globals.css), so the preview measures what prints at any window width; this also applies to the challan, which looks the same as before on screens ≥ 768 px.
**Consequences:** No new dependency or token. Letterhead, watermark and footer band are unchanged. Unit tests cover `invoicePrintProblems`; an e2e test fills 15 items (prints) and then makes the descriptions wrap (Print shows the warning, nothing printed). The challan's Print still uses its observed state; the same click-time check could be added there if it ever shows the problem. 07 is updated.

### ADR-078 — Compact invoice heading, customer block and signature
**Date:** 2026-11-19 · **Status:** Accepted
**Context:** The owner wants the invoice to use the page more efficiently so the item table gets the most room: less space at the top, a bigger but shorter "Invoice" heading, and fewer lines and labels.
**Decision:** This changes ADR-067's sheet layout (the letterhead, watermark, table and totals stay). The invoice sheet has 9 mm top padding (the challan keeps 14 mm). "Invoice" is set in `text-h2` with no red accent line, and the invoice no. and date sit inline on the same line, on the right. The "Bill to" label is gone; the customer block keeps the rule above it but has no rule below, so the table header follows directly. Only the authorised signature remains (left-aligned, 70 mm line, business name under it); the customer's signature is removed, and the red website band sits 12 px under it (was 24 px). `text-h2` is pinned to its md+ size inside `.challan-sheet` like the other type utilities (ADR-077). With 15 one-line items, an address, discount and advance, about 30 mm stays free (was about 15 mm). The item limit stays at 15.
**Consequences:** Invoice only; the challan is unchanged. No new dependency or token. 07 is updated.

### ADR-079 — Today and Yesterday on the dashboard KPIs
**Date:** 2026-11-19 · **Status:** Accepted
**Context:** The owner wants the dashboard's visitor and inquiry numbers (ADR-040) for today and yesterday, not only the rolling 7/30/90-day windows ("add kpi for today, yesterday supports").
**Decision:** The period switch offers **Today · Yesterday · 7 days · 30 days · 90 days**; `?range=` takes `today`, `yesterday`, `7`, `30` or `90` (Zod enum; anything else falls back to 30, the default, so old `?range=7` links keep working). Days are Dhaka calendar days (UTC+6, `dhakaStartOfDay` / `toDhakaDateInput` from `lib/validation/home.ts`). **Today** = Dhaka midnight → now, compared with the same stretch of yesterday (midnight → the same time), so a half-finished day isn't compared with a full one. **Yesterday** = the whole previous Dhaka day, compared with the day before. 7/30/90 stay rolling windows ending now. `analyticsPeriods(range, now)` in `analytics.service.ts` builds both windows; the repository queries are unchanged. The KPI cards say "vs same time yesterday" / "vs the day before"; the switch scrolls sideways on narrow screens.
**Consequences:** No schema change, no new dependency. Visitors for a single day are exact unique visitors (the visitor hash rotates per Dhaka day, ADR-040). Unit tests cover the Dhaka day boundaries (including just before/after midnight); the dashboard e2e clicks Today and Yesterday. 07 is updated.

### ADR-080 — Invoice signature moves with the number of items
**Date:** 2026-11-19 · **Status:** Accepted
**Context:** The owner wants the invoice layout to adapt to the items: with few items the signature can sit at the foot of the page, but when the items fill the page its own block wastes space that rows could use.
**Decision:** This refines ADR-078. The authorised signature (left, 70 mm line, business name) is placed automatically from a measurement of the preview. While the page has room it stays at the bottom, with 40 px above the line to sign and 12 px above the red band. When the sheet would overflow, it moves up beside the totals, on their left with its line level with the bottom of Amount due, and the red band follows at the foot of the page. It moves back once the free space under the totals holds the bottom block plus an 8 px buffer, so it never flip-flops. The pure rule is `nextSignaturePlacement` in `lib/invoice.ts`; `InvoiceSheet` takes a `signature` prop ("bottom" or "beside") used by both the preview and the print copy. "Print invoice" also tries the beside layout before warning about an overflow. The overflow warning appears only when the sheet doesn't fit even with the signature beside the totals.
**Consequences:** No new dependency or token; the challan is unchanged. Unit tests cover the placement rule; the invoice e2e test checks bottom placement with 15 short items, beside placement once four descriptions wrap (still prints), and the warning when all wrap. 07 is updated.

### ADR-081 — Customisable invoice: signature side/position, advance payment method, optional terms; margin and band fixes
**Date:** 2026-11-20 · **Status:** Accepted
**Context:** The owner wants more control over the invoice: the signature on the left or right and higher or lower, how the advance was paid, and optional standard terms. They also reported that on paper the website text sat low in the red band, and that the phone number and amounts didn't line up with the right margin. A print PDF confirmed the phone number ran past the right margin (its 2fr column was narrower than "Phone Number", the leader and the number) and that the table and totals stopped about 2.5 mm inside it. The band itself was centred in the PDF. It sat at the very edge of the page, where most printers can't print, so the bottom of the band was cut off and the text looked low.
**Decision:** This extends ADR-078 and ADR-080. Form (new "Signature & terms" card, plus a field in Payment):
- **Advance paid by:** Not stated, Cash, Card or Bank (`ADVANCE_METHODS`). The sheet prints "Advance paid (Cash)".
- **Signature side:** Left (default) or Right.
- **Signature position:** Auto (default), Bottom of page, or After the totals.
  - Auto is ADR-080's measured placement for a left signature. On the right, Auto stays at the bottom, because a signature under the totals would save almost no space.
  - After the totals: a left signature sits beside the totals, a right one directly under them.
  - `signatureLayout()` in `lib/invoice.ts` combines the choice with the measurement.
- **Terms & conditions (optional):** one checkbox for each of the owner's four standard terms (`INVOICE_TERMS`: Advance Payment, Product Collection, No Return or Exchange, Remaining Payment). The ticked ones print under the totals as a numbered "Terms & Conditions" list, with the term name in bold.
- **Clear:** starts a new invoice but keeps the signature and terms choices.

Sheet:
- Every right-aligned value ends on the right margin. The first and last table columns have no outer padding. The table header is ruled above and below instead of filled. The totals have no side padding, and Amount due has a rule under it instead of a fill. The phone column is as wide as its content.
- The red band now reads "Visit our website: www…". It is 11 mm high with the text centred, and sits 6 mm above the bottom edge of the paper, so the whole band prints. `SheetFooterBand` gained an optional `label`; the challan is unchanged.

The measured free space now runs from the end of everything after the items (totals and terms) to the band.
**Consequences:** No new dependency, token or storage; nothing is saved. The band takes 6 mm more of the page, and terms take space too, so long invoices with terms move the signature up or show the one-page warning sooner. Unit tests cover the layout rule, the method labels and the terms order. The invoice e2e test covers the payment method, a term, a right signature after the totals and the band label. 07 is updated.

### ADR-082 — Invoice: signature up/down stepper, 6-digit invoice number, fixed unit list, fewer help texts
**Date:** 2026-11-20 · **Status:** Accepted
**Context:** The owner wants to fine-tune how high the bottom signature sits, using the empty space on the page, instead of only choosing a position. They also want invoice numbers in a fixed 6-digit format, units chosen from a set list, and less help text on the invoice page.
**Decision:** This extends ADR-081.
- **Signature height:** When the signature is at the bottom of the page, the "Signature & terms" card shows **Move down** / **Move up** buttons and the current value ("Lowest" or "N mm up").
  - Each step adds or removes 2 mm of space below the signature (`signatureLift`, 0–120 mm, an inline `margin-bottom` on the signature slot).
  - "Move up" is disabled once there's less than one step of empty space above the signature, so it never pushes the page over; "Move down" is disabled at the lowest point.
  - The lift counts in Auto's room check (ADR-080), the preview observer now also watches style changes, and Clear keeps the lift with the other signature choices.
- **Invoice number:** digits only (non-digits are dropped, at most 6). It is padded to 6 digits when the field is left and when printed (88 → 000088; `formatInvoiceNumber`), and stays optional.
- **Units:** a select instead of free text, `pcs` (default), set, feet, inch, yds, meter, sft, rft, kg.
- **Terms:** a fifth standard term, **Delivery & Labor Charges** ("All transportation, loading, unloading, and related labor costs shall be borne entirely by the customer."), is added to `INVOICE_TERMS` after Remaining Payment.
- **Help texts removed:** the page description under "Invoice", "Pick a product or type any item…", the Auto explanation and the "Nothing is saved…" note.
**Consequences:** No new dependency or token; nothing is stored. Free-text units are no longer possible, so a new unit needs a code change to `INVOICE_UNITS`. Unit tests cover the number input and padding and the unit list. The invoice e2e test covers the unit select, the padded number and the stepper. 07 is updated.

### ADR-083 — Invoice: terms position stepper; red band back at the paper edge
**Date:** 2026-11-20 · **Status:** Accepted
**Context:** The owner wants to adjust the space above the terms the same way as the signature height (ADR-082). They also found that the white strip below the red band (ADR-081 had lifted the band 6 mm) looked like extra margin, and chose to have the band touch the bottom edge of the paper again.
**Decision:** This extends ADR-082 and reverses ADR-081's band lift.
- **Terms position:** When at least one term is ticked, the "Signature & terms" card shows a **Terms position** control with Move down / Move up and the value ("Highest" or "N mm down").
  - Each step adds or removes 2 mm of space above the terms (`termsGap`, 0–120 mm, an inline margin on the terms block).
  - "Move down" stops when the page has no empty space left (above the bottom signature, or above the band when the signature sits after the totals). Clear keeps the setting.
  - The signature and terms controls share one `MoveButtons` group component, labelled "Signature height" / "Terms position".
- **Red band:** It runs to the bottom edge of the paper again, and is exactly 12 mm high, the sheet's bottom padding. An 11 mm band with a −12 mm margin made Chrome report 3 px of overflow on every invoice, which wrongly moved an Auto signature up beside the totals. The text stays centred in the band. On printers that can't print the last few millimetres, the bottom of the band may be cut off; the owner accepted that.
**Consequences:** No new dependency or token. The band gives back 6 mm of page space. The invoice e2e test scopes each Move button to its labelled group and covers the terms control. 07 is updated.

### ADR-084 — Invoice: shorter terms, "Label: value" customer details, salesman under the signature
**Date:** 2026-11-20 · **Status:** Accepted
**Context:** The owner revised two of the standard terms. They want the customer's details to read like "Name: Shamim Hossen" rather than a label and a right-aligned value with a dotted leader between them. They also want the salesman's name under "Authorised signature" instead of the business name.
**Decision:** This changes ADR-081's sheet.
- **Terms:** Remaining Payment now reads "The remaining 50% must be paid in full before product collection." "Delivery & Labor Charges" is renamed **Delivery & Labor**: "All transportation, loading, unloading, and labor costs are borne by the customer." The term ids are unchanged.
- **Customer details:** each detail is "Label: value", left-aligned with a standard 8 px gap and no dotted leaders. The labels are shortened to Name, Phone and Address. Name and phone still share a line (the phone column sits at the right), and the address takes the next line.
- **Salesman:** a new optional **Salesman** field in Details. Its name prints under "Authorised signature"; when it is empty, nothing prints there, and the business name is no longer printed under the signature. Clear keeps the salesman, like the signature and terms choices.
**Consequences:** No new dependency or token; nothing is stored. Unit tests follow the renamed term. The invoice e2e test covers "Name:" and the salesman under the signature. 07 is updated.

### ADR-085 — Invoice: no item limit; soft header and Amount due fills back; phone from the centre
**Date:** 2026-11-20 · **Status:** Accepted
**Context:** The owner doesn't want a fixed 15-item limit: they will decide, and the sheet should only warn when it no longer fits one page. They also felt that removing the soft fill from the table header and Amount due (ADR-081) lost the premium look, and that the phone, pushed to the right edge, should start from the middle of the line.
**Decision:** This supersedes the 15-item limit of ADR-067/ADR-077 and the "no fill" part of ADR-081.
- **No item limit:** "Add item" is always available, and the "Up to 15 items" note and `MAX_INVOICE_ITEMS` are gone. The measured one-page check (ADR-077), the Auto signature (ADR-080) and the Print check still decide: with ordinary one-line items about 18 fit, and beyond that the "Too much for one A4 page" warning appears.
- **Soft fills:** The table header and Amount due are on the sand fill again. To keep ADR-081's alignment, every figure still ends exactly on the right margin (and SL starts on the left margin), and the fill runs about 2.5 mm beyond the margins. On the header that's done with a fill-coloured box-shadow on the outer cells; Amount due uses a negative margin with matching padding. The ink rules above and below the header are removed.
- **Phone:** name and phone share the line in two equal columns, so "Phone: …" starts at the centre of the page.
**Consequences:** No new dependency or token. Nothing stops an admin from adding a row that overflows, but Print refuses and shows the warning instead. Unit tests no longer reference the limit. The e2e test checks that "Add item" stays enabled after 15 items. 07 is updated.

### ADR-086 — Invoice: re-advance payments with date and method
**Date:** 2026-11-22 · **Status:** Accepted
**Context:** Customers often pay a second (or third) instalment after the first advance. The owner wants these on the invoice under "Advance paid", each with its date and how it was paid (Bank, Cash, Card). The owner also reported a blank print. Local print-to-PDF checks (bare page and the full admin layout) printed the full sheet, the live CSS was intact, and the owner then confirmed printing looks fine, so no print change was made.
**Decision:**
- **Payment → "Add re-advance"** adds a row: amount (৳), date (today by default) and "Paid by" (optional: Cash, Card, Bank; same list as the advance). Rows can be removed; there is no fixed limit (the one-page check decides, ADR-085).
- **Sheet:** each re-advance prints under "Advance paid" as "Re-advance (Bank, 25 Nov 2026) − ৳ 5,000" (method and date when given). All re-advances are deducted from the amount due. The totals block is at least 76 mm wide and widens to fit a label on one line; figures still end on the right margin.
- **Print check:** a re-advance with an amount needs a valid amount above 0 and a date. Rows with no amount are ignored.
- Clear removes the re-advances (they belong to one customer, unlike the signature/terms choices).
**Consequences:** No new dependency, token or storage. Unit tests cover totals, labels and validation; the invoice e2e test adds and removes a re-advance. 07 is updated.

### ADR-087 — Invoice: signature on the right by default
**Date:** 2026-11-22 · **Status:** Accepted
**Context:** The owner wants the authorised signature on the right of new invoices.
**Decision:** This supersedes the "left" default of ADR-078/ADR-081. A new invoice starts with Signature side = Right (position still Auto). The Left option stays, and Clear still keeps whatever side was chosen. Under ADR-081, Auto keeps a right signature at the bottom of the page, so it moves up beside the totals only when the admin picks Left (or "After the totals" for either side).
**Consequences:** No new dependency or storage. The e2e test checks the Right default and picks Left where it tests the Auto move beside the totals. 07 is updated.

### ADR-088 — Invoice: date on the customer line; Details form after Customer
**Date:** 2026-11-22 · **Status:** Accepted
**Context:** The owner wants the customer line to read name (left), phone (centre), date (right), and the Details form card (date, invoice no., salesman) right after Customer.
**Decision:** This supersedes the title-line date of ADR-078 and the two-column customer line of ADR-085.
- **Sheet:** the title line keeps "Invoice" and, on the right, "Invoice no." (only when given). The customer line is a three-column grid: "Name: …" left, "Phone: …" in the centre (auto width, equal side columns, so it sits in the middle of the page; the cell stays empty without a phone), "Date: …" right-aligned. A long name wraps inside its column. The address takes the next line.
- **Form:** the cards are Customer → Details → Items → Payment → Signature & terms. The re-advance date field is labelled "Paid on" so it isn't confused with the invoice Date.
**Consequences:** No new dependency, token or storage. The e2e test checks "Date:" on the sheet and uses "Paid on". 07 is updated.

### ADR-089 — Phone layout: photos-only hero, image-only promo, grid-only listings, no breadcrumbs; Bangla journal font
**Date:** 2026-11-26 · **Status:** Accepted
**Context:** The owner wants a cleaner phone site: the hero as a pure photo slider, promo banners as images only, product listings without the header and sort bar, and no breadcrumbs anywhere on phones. The © and developer credit looked missing on phones because the floating Messenger/WhatsApp buttons covered them. Journal titles and excerpts are always written in Bangla, which fell back to whatever font the phone had.
**Decision:** Below md (768 px) only; tablet and desktop are unchanged. This supersedes ADR-051's phone hero and narrows ADR-065 (breadcrumbs hidden on every public page, not just product pages).
- **Hero:** photos only (band min-height 60vw, ~225 px at 375 px), no scrim, dots at the foot. Eyebrow, heading and subheading are screen-reader only (the page keeps its single h1); no buttons. The loading skeleton is a plain sand block of the same height.
- **Promo banners:** the image alone at 16:9 (owner kept 16:9), no scrim; title, subtitle and link text are screen-reader only so the link keeps a name. From md: 2:1 with the text, as before. The admin hint says so.
- **Listings** (`/products`, `/categories/[slug]`): the grid and pagination only. Breadcrumbs, description, product count and the sort/"On sale" bar are hidden; the h1 is screen-reader only. Sort/sale URLs still work. The listing skeleton matches.
- **Breadcrumbs:** `Breadcrumbs` takes `hideOnPhones`; every public page passes it. The admin keeps them on phones. Breadcrumb JSON-LD is unchanged.
- **Footer:** the © and credit bar gets `pr-16` below md so both lines sit left of the floating buttons. Phone product pages still hide the bar (ADR-071).
- **Bangla:** `Hind Siliguri` (the fallback family 03 §2 named) via next/font, Bengali subset only, weights 400/600, not preloaded, exposed as `--font-hind`. Elements marked `lang="bn"` (journal article h1, journal card title and excerpt) use it, with Inter after it for any Latin characters; headings 600 with line-height 1.4, text line-height 1.7. The rule is unlayered CSS so it wins over the type utilities. Because of the unicode-range and no preload, the font downloads only where Bangla text renders. Article body text is unchanged.
**Consequences:** No new dependency (next/font is built in). New e2e checks in `layout.spec.ts` (phones: listings, breadcrumbs, credit clear of the WhatsApp button, product page without the credit) and `pages.spec.ts` (journal h1 `lang="bn"`); the category count check is desktop-only. 03 and 05 are updated.

### ADR-090 — Uncropped hero and journal photos; centred phone credit; one-line Journal title
**Date:** 2026-11-26 · **Status:** Accepted
**Context:** After ADR-089 the owner reported that the phone © line was off-centre, journal covers and thumbnails were cropped (3:2 frames for 16:9 photos), the phone hero cropped the sides of the 7:3 (1600×687) slider photos, and the homepage Journal section had a two-line header ("Journal" eyebrow over "Ideas for your home").
**Decision:** Amends ADR-089.
- **Phone hero:** the band takes the photos' own 7:3 shape (`aspect-[7/3]`, ~161 px at 375 px wide) instead of min-height 60vw, so the whole photo shows. The skeleton matches. md+ is unchanged (full-bleed, min-height 78vh). The admin hint asks for 7:3 photos (e.g. 2400×1029).
- **Journal images:** the article cover and every journal card (journal page, related posts, homepage) use a 16:9 frame with `object-contain` on sand, so no photo is ever cropped (16:9 uploads fill it exactly). The phone row thumbnail is 16:9 too; skeletons match.
- **Homepage Journal section:** one-line title "Journal" (no eyebrow), "All stories" link kept.
- **Footer on phones:** the © / credit bar uses equal side padding (`px-16`) with `text-balance`, so both lines are centred and still clear of the floating buttons; the © line breaks as "© 2026 Artifex Furniture." / "All rights reserved." when it doesn't fit.
**Consequences:** No new dependency or token. home.spec expects the "Journal" title. 05 is updated.

### ADR-091 — Phone hero height restored; one-line centred credit; grid-only Journal page; smaller Bangla titles
**Date:** 2026-11-26 · **Status:** Accepted
**Context:** The owner preferred the previous phone slider height, saw the © line wrap onto two lines although it fits, didn't want the Journal page title and intro on phones, and found the Bangla journal titles slightly too large.
**Decision:** Amends ADR-089 and partly reverses ADR-090.
- **Phone hero:** back to the ADR-089 band (min-height 60vw, about 225 px at 375 px). ADR-090's 7:3 band and its admin hint are reverted.
- **Footer on phones:** the © / credit bar is centred at full width (no side padding, no text-balance), so each line stays on one line. Its bottom padding (7 rem plus the safe area) is taller than the floating Messenger/WhatsApp stack (about 6.75 rem), so when scrolled to the end the buttons sit below the text. Phone product pages still hide the bar (ADR-071).
- **Journal page (`/blog`) on phones:** like the product listings, the h1 is screen-reader only and the intro is hidden; posts start right under the header.
- **Bangla titles:** elements with `lang="bn"` get a step-smaller size than the Latin scale (Hind Siliguri reads larger than Cormorant): `text-h1` 28/40 px, `text-h2` 24/32 px, `text-h3` 19/22 px (phones/md+), as unlayered rules in globals.css.
- ADR-090's 16:9 uncropped journal images and one-line "Journal" homepage title are kept.
**Consequences:** No new dependency. The phone footer e2e test checks one-line © and that the floating buttons sit below the credit. 03 and 05 are updated.

### ADR-092 — Invoice maker prints an Invoice or a Quotation
**Date:** 2026-12-01 · **Status:** Accepted
**Context:** The owner gives customers price quotations as well as invoices for actual sales, and wants both from the same screen.
**Decision:** A segmented control (Invoice | Quotation, two `aria-pressed` toggle buttons, Invoice by default) sits at the top of the invoice form. It only changes the words: the sheet title, the "Invoice no." / "Quotation no." label (form and sheet) and the Print button. Items, totals, payments, signature, terms and the one-page check are unchanged. "Clear" keeps the chosen type, like the signature and terms. Still nothing is stored (ADR-067).
**Consequences:** No new dependency. `InvoiceDraft` gains `kind`; `DOCUMENT_KINDS` and `documentKindLabel` live in `src/lib/invoice.ts`. 07 §3.9 is updated.

### ADR-093 — Compact, cleaner admin; image-only promo banners
**Date:** 2026-12-01 · **Status:** Accepted
**Context:** The owner wanted a more modern, premium admin: less text, smaller headers, and list tools sized to the content (a few journal posts, a modest catalogue).
**Decision:** Amends ADR-055 (admin look).
- **Header:** `AdminPageHeader` is one compact line (`text-h3` title + action), no gold rule; intro descriptions removed from section pages (Products, Journal, Categories, Homepage, Settings, Challan). Edit pages may keep one small line.
- **Sidebar:** no "Admin" badge next to the wordmark and no "Manage" label.
- **Dashboard:** no welcome heading or intro; the h1 is screen-reader only.
- **Products:** one toolbar (search with icon, category, status, show-only, sort); dropdowns size to their text and submit on change (`AutoSubmitForm`, a GET form that still works without JS via Enter); rows get ringed thumbnails and stronger titles; the count line is gone.
- **Journal:** no search or status filter; the list is newest first with pagination.
- **Panels and form sections:** title (and optional one-line hint) above a hairline. Settings tabs are a segmented pill bar. Account opens with a dark summary card (initials, name, email) and shows Profile and Password side by side on wide screens.
- **Promo banners:** image only, on the site and in the form. The form keeps the image, its description (alt text, for SEO and screen readers), an optional link and visibility. No schema change: the required `title` column stores the image description; `subtitle` and `linkLabel` are saved empty. Supersedes the desktop title overlay of ADR-089.
**Consequences:** No new dependency, no migration. Unit and e2e tests updated (dashboard h1, banner form, journal delete by row).

### ADR-094 — Saved invoices with a hidden reopen button and header counts
**Date:** 2026-12-02 · **Status:** Accepted
**Context:** Invoices were one-time (ADR-067: nothing stored). The owner now needs to reprint and adjust past invoices, e.g. add a re-advance later, but wants the reopen option discreet so only people who know about it use it. No PIN. The owner also wants invoice counts in the invoice screen header.
**Decision:** Supersedes ADR-067's "nothing stored" for the invoice maker (the delivery challan is still never stored).
- **Storage:** new `Invoice` table (migration `20261202000000_saved_invoices`): kind, optional number, customer name/phone, printed date, subtotal, due, and the whole form as JSON, validated with `invoiceDraftSchema` and `invoiceProblems()` on save and again on load.
- **When:** every Print saves first, then prints. The form remembers the saved id, so printing again updates the same record; "Clear" starts a new one. A failed save shows a toast and still prints. Quotations are stored too.
- **Reopen:** a blank, unlabelled 44 px button at the far right of the header (accessible name "Saved invoices", focus ring only when focused) opens a dialog with the latest 30 records, searchable by name, phone or number. Picking one loads it into the form (fresh row keys) with a small "Reopened…" note. This hides the feature; the real protection is still the admin login.
- **Counts:** "This month · Last month · Total" invoices (quotations not counted), by `createdAt` in Dhaka calendar months, in the header next to the hidden button.
- Server Actions: `saveInvoiceAction`, `listSavedInvoicesAction`, `loadInvoiceAction` (requireAdmin → Zod → service), revalidating `/admin/invoice` after a save.
**Consequences:** No new dependency. One migration (applied by the deploy workflow after its DB backup). No delete in the UI yet. Unit tests cover the schema and Dhaka months; the invoice e2e test prints, then reopens the saved invoice.

### ADR-095 — Reopen saved invoices by number; centred hidden button; 60-day cleanup
**Date:** 2026-12-02 · **Status:** Accepted
**Context:** After ADR-094 the owner wanted a quieter, more compact header and no browsable list of old invoices: whoever knows an invoice number types it and the form fills in. Old records shouldn't pile up.
**Decision:** Amends ADR-094.
- **Header:** title left, the blank "Saved invoices" button in the centre, counts at the end as one compact pill ("This month · Last month", gold dot, hairline divider). The "Total" count is dropped. On phones the pill wraps to its own line.
- **Reopen:** the button opens a small "Open invoice" box with one number field (digits only, up to 6) and an arrow button. The latest saved invoice or quotation with that number (by `updatedAt`) loads straight into the form; a wrong number shows "No saved invoice with that number." The list, search and preview are removed (`listSavedInvoicesAction` → `loadInvoiceByNumberAction`). Invoices printed without a number are still saved and counted but can't be reopened.
- **Cleanup:** records whose `updatedAt` is more than 60 days old are deleted at the start of every save and every reopen (no cron on shared hosting). Reprinting an invoice resets its 60 days.
**Consequences:** No schema change. Unit test for the number field; the invoice e2e test reopens by number and checks the not-found message.

### ADR-096 — Seven-dot trigger; one search bar for number, name or phone
**Date:** 2026-12-02 · **Status:** Accepted
**Context:** The owner wanted the hidden trigger to look like decoration and a more premium search that also finds invoices by customer name or phone, with no dialog heading.
**Decision:** Amends ADR-095.
- **Trigger:** the centre of the invoice header is a row of seven 6 px dots in the line colour. Only the 4th is a `<button>` (accessible name "Saved invoices", focus ring when focused); its tap area is padded to about 30 px with a pseudo-element. The others are decorative.
- **Search:** a modal with no heading (`aria-label="Find a saved invoice"`), placed high on the page: one wide rounded bar (up to 40 rem) with a search icon, the field ("Invoice no., name or phone") and a Find button. Errors show in a small pill under it. Esc or a click outside closes it.
- **Matching** (`findSavedInvoice`): up to 6 digits is tried as an invoice number first; otherwise, or when no number matches, the customer name or phone contains the text (LIKE-escaped). The most recently printed match loads straight into the form; there is still no list. Expired records (60 days) are cleared first.
- `loadInvoiceByNumberAction` is replaced by `findSavedInvoiceAction`; `savedInvoiceNumberSchema` by `savedInvoiceSearchSchema` (1–80 characters).
**Consequences:** No schema change. A name shared by several customers opens the most recently printed one; use the number or phone to be exact. Unit test for the search field; the e2e test checks a miss and a name search.

### ADR-097 — Borderless focus in the saved-invoice search; graduated dots
**Date:** 2026-12-02 · **Status:** Accepted
**Context:** The owner saw a coloured border and glow when the search field was focused and wanted none, and wanted the seven dots to grow towards the centre.
**Decision:** Amends ADR-096.
- **Search field:** the bar keeps its hairline border but no longer turns walnut on focus, and the field has no outline or gold halo (the admin-wide field halo skips inputs marked `data-bare-field`). The caret and the open dialog show where focus is; this is an owner-approved exception to the visible-focus rule (05 §5) for this one field. The red error border is kept.
- **Dots:** sizes 4, 6, 8, 10, 8, 6, 4 px (the requested 2-3-4-5-4-3-2 ratio). The largest, centre (4th) dot is the button; its tap area is about 30 px.
**Consequences:** CSS and component only; no data change.

### ADR-098 — Challan: Challan | Gate Pass switch, units, invoice-size title
**Date:** 2026-12-02 · **Status:** Accepted
**Context:** The owner wanted the challan maker to work like the invoice maker: a dedicated choice between a delivery challan and a gate pass, units on items, the same title size, no red line under the title and no "nothing is saved" helper text.
**Decision:** Amends ADR-046.
- **Switch:** a shared `SegmentedSwitch` (now also used by the invoice's Invoice | Quotation) sets `kind` = "challan" | "gatepass". Only the printed title ("Delivery Challan" / "Gate Pass"), the sheet's accessible name and the Print button change. Clear keeps the choice. Still nothing is stored.
- **Title:** `text-h2` with `leading-none`, like the invoice; the short brand-red bar under it is removed.
- **Units:** each item has a unit from `INVOICE_UNITS` (pcs by default) in a Unit dropdown beside Qty, and a Unit column on the sheet. Quantities may have up to two decimals (e.g. 27.5 yds), still above 0 and at most 999. The total quantity (form and sheet) shows only when every item has the same unit, with that unit.
- The helper line under the buttons ("Nothing is saved…") is removed.
**Consequences:** No new dependency, no data change. Unit tests cover the title, decimals and the common unit; the challan e2e test switches to Gate Pass and picks a unit.

### ADR-099 — Category pages: grid only on every screen; premium desktop product cards
**Date:** 2026-12-02 · **Status:** Accepted
**Context:** The owner found the desktop category page ordinary and cluttered (breadcrumb path, title, subtitle and sort bar) and wanted just the products, shown in a more premium way. Phones already looked right and must not change.
**Decision:** Extends ADR-089 to desktop for category pages only (`/categories/[slug]`); `/products` keeps its header and toolbar.
- **Category page:** no breadcrumbs, visible title, description, count or sort/"On sale" bar on any screen. The h1 stays screen-reader only; breadcrumb JSON-LD and the meta description are unchanged; sort/sale URLs still work. The loading skeleton is the grid alone (`ListingSkeleton bare`).
- **Cards from md** (everywhere cards appear): the category name becomes a small eyebrow above the title (hidden on a category's own page), a 2 px ink line draws left-to-right under the photo on hover (CSS transition only), and an aria-hidden "View →" cue fades in beside the price. Phone cards keep their exact classes.
- **Grid from lg:** 32 px column and 64 px row gaps (was 24/56).
**Consequences:** No new dependency or token. `catalogue.spec` now expects no count, breadcrumb or sort bar on the category page on every screen. 05 is updated.

### ADR-100 — Preset values for five sofa specifications
**Date:** 2026-12-02 · **Status:** Accepted
**Context:** Most Artifex sofas share the same build, and the owner was typing the same five specification values on every new sofa.
**Decision:** Amends ADR-075. A new product in **Sofas** starts with these values already filled in (spelling corrected from the owner's note: "Lather" → "Leather"): Frame Material "Gorjon Wood and Board" (the local spelling customers use for garjan wood), Upholstery "Premium Artificial Leather", Foam "Super Soft Foam", Legs "Imported Legs", Pillow Filling "Fiber Cotton Pillow". The other six sofa rows stay empty. Values are ordinary text the admin can change per product. Preset values count as untouched, so changing the category of a new product still swaps the default rows. Existing products are not changed.
**Consequences:** No schema change or dependency. `defaultSpecRowsFor` and `isUntouchedSpecValue` in `src/lib/spec-presets.ts` with unit tests. 07 §3.2 updated.

### ADR-101 — Editorial desktop footer
**Date:** 2026-12-02 · **Status:** Accepted
**Context:** The owner wanted a more premium, modern desktop footer; the phone footer already looks right and must not change.
**Decision:** Replaces the md+ part of ADR-049/ADR-050's footer. Phones keep ADR-061/064/071/091 exactly.
- **Statement band:** the tagline (settings, else `SITE_TAGLINE`) as a large serif line, with a filled ink "Chat on WhatsApp" pill and an outlined phone pill on the right, over a hairline.
- **Four columns** (two on tablets): brand (logo, aboutShort) · Showroom (address, up to three opening-hours rows) · Contact (phone, email, "Find the showroom" → /contact) · Follow (round social icons, ink fill on hover). Labels are eyebrow text, not headings, so the page outline is unchanged. Still no category links (ADR-035).
- Phone and desktop are separate blocks (`md:hidden` / `hidden md:block`); the © and credit bar is shared, only a little taller from md. The streaming fallback matches both.
**Consequences:** No new dependency or token; stays on sand (the logo artwork is for light backgrounds). The desktop e2e layout test checks the WhatsApp button and the Showroom column. 05 is updated.

### ADR-102 — Product video: one YouTube video per product, click-to-load
**Date:** 2026-12-03 · **Status:** Accepted (planned, Phase 10a)
**Context:** The owner wants products to show a video when one exists.
**Decision:** Store only the 11-char YouTube ID (`Product.youtubeVideoId`), parsed from any common YouTube URL in the admin. The product page shows a "Watch it" section with a thumbnail button; the youtube-nocookie iframe loads only on click. CSP adds `frame-src https://www.youtube-nocookie.com` and `img-src https://i.ytimg.com`. VideoObject JSON-LD. Details: `docs/features/phase-10-growth-features.md` §10a.
**Consequences:** No dependency; no YouTube bytes until a visitor taps.

### ADR-103 — Price options (e.g. sofa sets 3+2+1, 2+2+1)
**Date:** 2026-12-03 · **Status:** Accepted (planned, Phase 10b)
**Context:** One sofa design is sold in several set configurations with different prices.
**Decision:** A fourth price type "options" (amends ADR-076) backed by `ProductPriceOption` (label, price, optional sale price, order; 2–12 per product). Product price columns are denormalised from the cheapest effective option so sorting and "On sale" keep working. Cards show "From ৳X"; the product page has selectable chips that update the price and the WhatsApp/Messenger message; JSON-LD AggregateOffer. Details: plan §10b.
**Consequences:** One new table; invoice maker unchanged.

### ADR-104 — Moderated customer reviews (lifts the AGENTS.md §5 exclusion)
**Date:** 2026-12-03 · **Status:** Accepted (planned, Phase 10d)
**Context:** The owner wants social proof: customers submit reviews, the admin approves them, and good ones show on the site. Reviews and ratings were out of scope until now.
**Decision:** A public `/review` collect page (name, optional product, 1–5 stars, message) stores reviews as PENDING via a public Server Action protected by a honeypot, a signed render timestamp and 3 per IP hash per day (no CAPTCHA, no dependency). Admin approves/rejects/edits/features/deletes and can add offline reviews (approved directly). Approved reviews show in a manual homepage carousel (featured, else latest 4–5★), on `/reviews` (average, distribution, paginated) and on the product page (with aggregateRating JSON-LD for product-linked reviews only). No customer accounts. Details: plan §10d.
**Consequences:** First public write path; every review is moderated before it shows. AGENTS.md §5 and 01 updated.

### ADR-105 — Showroom visitors API and analytics
**Date:** 2026-12-03 · **Status:** Accepted (planned, Phase 10c)
**Context:** The owner wants daily showroom walk-ins per salesman, sent from an Android app, with day/month metrics and comparisons for decisions.
**Decision:** `ShowroomVisit` = one row per (Dhaka day, salesman); re-sending updates it. `POST /api/showroom/visits` takes `{mode: merge|replace, entries:[{salesman, visitors}]}` and the **server** sets the day (today in Dhaka; a `date` in the body is refused: the owner's safety rule, so a wrong phone clock or a tampered request can't write another day); past days are corrected in the admin only; `GET` endpoints return a day and a summary. Bearer key `SHOWROOM_API_KEY` (optional env, constant-time compare; 503 when unset). Admin `/admin/showroom`: today / yesterday / this month (to date vs same days last month) / last month KPIs with % change, an inline-SVG month bar chart, a day panel listing salesmen dynamically, a month leaderboard and manual corrections. Details: plan §10c and `docs/features/showroom-visitors-api.md`.
**Consequences:** One new table and one optional env var; no dependency; the endpoint is internet-facing and protected by the key only (rotate by changing it).

### ADR-106 — Simpler footer and product form, centred review rating, yearly showroom KPIs, no "Made to order"
**Date:** 2026-12-03 · **Status:** Accepted
**Context:** After Phase 10 went live the owner asked for a leaner desktop footer and admin form, a more polished review page on phones, yearly showroom numbers, and to drop the Made to order flag.
**Decision:**
- **Footer (amends ADR-101):** the desktop statement band (tagline + "Chat on WhatsApp" and phone pills) is removed; the four columns remain. Phones unchanged.
- **Review page (amends ADR-104):** the star rating sits centred in a sand panel ("Tap a star" until chosen); the starter chips are labelled "Need a start?" and scroll in one row on phones; no "checked by our team" note; the submit button is full width on phones and centred on desktop; on phones the form has no outer card.
- **Showroom (amends ADR-105):** two more KPI cards, This year (1 Jan to today vs the same days last year; 29 Feb compares with 28 Feb) and Last year (vs the year before), also returned by `GET /api/showroom/summary` as `thisYear` / `lastYear`. The Day panel moves above the Visitors per day chart.
- **Product form:** the price type is four one-line choices (Fixed price, Price range, Options, No price) with no descriptions or question; the helper texts for web address (published), keywords, video, specifications, visibility, search engines and photos, and the edit page's Published/Draft line, are removed.
- **Made to order removed:** no checkbox, badge or note; Product JSON-LD availability is always InStock. The `Product.isMadeToOrder` column stays (no migration) and every save or duplicate writes false.
**Consequences:** No dependency or schema change. Tests updated (footer layout, showroom windows, SEO).

### ADR-107 — Animated review stars, a clean video player, and a showroom explorer
**Date:** 2026-12-03 · **Status:** Accepted
**Context:** The owner wants the review stars to encourage a high rating, starter phrases that wrap instead of scrolling sideways, a cleaner product video, and showroom numbers that can be explored over any months or years to support decisions.
**Decision:**
- **Review stars (amends ADR-104/106):** CSS-only motion in `globals.css` (no library, off for reduced motion). Until the visitor touches the stars a slow wave lights them 1 → 5, holds and fades (3.4 s loop), suggesting five. A tap pops the chosen stars in one after another (spring easing) and a 4–5★ choice sends a soft walnut ring out from the tapped star; the label under the stars slides in on each change. "Need a start?" is a line of its own with the phrases wrapping below it.
- **Video (amends ADR-102):** the embed has no control bar, keyboard shortcuts, fullscreen button, annotations or captions (`controls=0, disablekb=1, fs=0, iv_load_policy=3, cc_load_policy=0`) and loops the one video; tapping it pauses or resumes. The poster has a frosted play button and a slow zoom on hover.
- **Showroom (amends ADR-105/106):** the Last year card is dropped from the page (five cards fit one row; the summary API still returns `lastYear`). The month picker, month chart and month leaderboard are replaced by an **explorer**: period presets (7/30/90 days, this/last month, 6/12 months, this/last year) or custom dates up to about five years; grouping Automatic/day/week (Saturday–Friday)/month/year, coarsened past 400 bars; one salesman or all; and a "compare with the previous period of the same length" switch. It shows visitors with % change, days recorded, average per day, the best day/week/month/year, a bar chart (pale bars behind for the previous period; a day bar opens the Day panel, a longer bar zooms in), a salesmen leaderboard with share (and change when comparing) and a newest-first breakdown table. Every setting is a URL parameter, so a view can be bookmarked. The Day panel gains a date picker.
**Consequences:** No dependency or schema change; one optional salesman filter on the daily-totals query. New `src/lib/showroom-explore.ts` with unit tests.

### ADR-108 — Premium review cards, a neutral thank-you, no story section on the homepage
**Date:** 2026-12-03 · **Status:** Accepted
**Context:** The owner wants review cards to look more modern and premium, the thank-you after a review not to reveal that reviews are approved first, the "Our story" section off the homepage, and the help-band subtitle on one line.
**Decision:**
- **Review card (amends ADR-104):** white card with the card shadow (lift on hover), a large pale sand quote mark behind the top-right corner, gold stars (new `tone` prop on `Stars`), the message in the serif face without quote characters, a walnut monogram ringed in sand, and the product link in walnut. Used on the homepage carousel, /reviews and product pages.
- **Thank-you (amends ADR-104):** "Thank you for sharing your experience with Artifex. It means a lot to a small workshop like ours." Moderation is unchanged; the message just doesn't mention it.
- **Homepage (amends ADR-050):** the brand introduction ("Our story", "Decor your dreams") is removed and `BrandIntro` deleted. The short about text still shows in the footer and /about.
- **Help band:** the subtitle drops its narrow max width from md so it fits one line.
**Consequences:** No dependency or schema change. The home e2e test no longer expects "Decor your dreams".

### ADR-109 — Admin updates in place, a cleaner showroom page, premium review moderation
**Date:** 2026-12-03 · **Status:** Accepted
**Context:** The owner saw the whole admin page reload after actions and filter changes, the Explore visitors section looked wrong (a short period drew a few giant bars and oversized text), and wanted the showroom page to start with its cards, the Day panel's controls in its header without a Show button, more premium review moderation cards and buttons, a return to the list after adding a review, and a richer mobile header for the homepage reviews.
**Decision:**
- **No full reloads:** filter forms (showroom explorer, Day picker, product filters) and links that only change the query (review tabs, chart bars) were plain GET forms and links, which reload the whole document. They now navigate in place through `SoftNav`/`SoftGetForm` (`src/components/admin/SoftNav.tsx`, no dependency): `router.push` in a transition with the scroll kept, the area dimmed while loading. Without JavaScript they still work as normal forms and links.
- **No double refresh:** every admin Server Action revalidates (`updateTag`/`revalidatePath`), and Next re-renders the current page in that action's own response. The client used to call `router.refresh()` afterwards too, rendering the whole page a second time; it now refreshes only after a failure (to put optimistic state back). Multi-photo uploads keep their one refresh after the batch.
- **Showroom:** no visible title (the h1 is screen-reader only); the Day panel header holds the date picker (applies on choose) and Edit/Add; the explorer applies every change at once (no Apply button), its dates switch the period to Custom, "Compare" is a switch, and its four figures are soft tiles. The chart draws at a fixed width (bars slim, at most ~34 units wide, text constant), growing and scrolling only past ~190 bars.
- **Reviews admin:** each review is a card (walnut monogram, tinted status pill, gold stars, message on a soft panel) with round pill actions; Delete is a round icon button with a confirm dialog. Adding a review returns to the list.
- **Homepage reviews on phones:** title, then average + gold stars + count on one line, and a round arrow button to /reviews on the right; md+ keeps the "View all reviews" text link.
**Consequences:** No dependency or schema change. `AutoSubmitForm` now wraps `SoftGetForm`; `ConfirmButton` accepts trigger classes. E2E: the showroom test finds the h1 as attached (not visible) and uses the "Add/Edit visitors for …" buttons.

### ADR-110 — Review data is read at request time; one-row admin reviews header
**Date:** 2026-12-03 · **Status:** Accepted
**Context:** Approved reviews showed on /reviews and in the admin but not on the homepage (or product pages). The review service's public functions called their `"use cache"` loaders directly, without `await connection()` first, breaking ADR-020: during `next build` the loaders ran against CI's empty test database and that empty result shipped in the bundle, so after each deploy the homepage kept showing "no reviews" until the cache entry expired or was revalidated. /reviews was unaffected because it reads search params (always dynamic). The owner also wanted the admin reviews header on one row.
**Decision:**
- `getHomeReviews`, `listReviews`, `getProductReviews` and `getReviewFormProducts` now `await connection()` before their loaders; the homepage and product-page ones catch database errors and return no reviews (the section hides) instead of breaking the page, like the other ADR-020 wrappers.
- New unit test `tests/unit/service-connection.test.ts`: in every service file with `"use cache"`, each exported function that calls a cached loader must `await connection()`. It fails on the old review service.
- Admin reviews header: title, a segmented status control with count badges, View on website, the customer review page link (round icon) and Add review, on one row from lg (tabs scroll below on phones).
**Consequences:** No schema or dependency change. Reviews appear on the homepage and product pages straight after the next deploy.

### ADR-111 — Invoice prints before it saves; printed sheets fill the printable page
**Date:** 2026-12-05 · **Status:** Accepted
**Context:** The owner reported that printing an invoice showed a blank white page, and that on paper the challan's red website band didn't sit at the bottom of the page. The invoice sheet itself prints correctly when the page is idle (checked with a Chromium PDF of the real component). But Print first awaited the save (ADR-094) and only then called `window.print()`: by then the tap's user activation had expired (phones may refuse or blank the print) and the save's page refresh could still be running when the browser snapshotted the page. For the band, a PDF with zero page margins was already correct; forcing a 6 mm page margin (what printers and the "Minimum"/"Default" margin choices do) reproduced the problem: Chrome shrinks the 210 mm sheet to fit, so the sheet ends early, with a white gap and a strip of page background under the band.
**Decision:**
- **Invoice:** Print calls `window.print()` straight from the tap, then saves (this reverses ADR-094's order; a failed save still only shows a toast). A form generation counter, bumped by Clear and by reopening, stops a save that finishes late from attaching its id to the next invoice. The e2e test waits for the save before Clear.
- **Print CSS (challan, gate pass, invoice):** in print, `html`, `body`, the print root and the sheet are `height: 100%` with a 297 mm minimum, and the page background is white. With no margins nothing changes (exactly A4). With a forced margin the sheet stretches to the full printable height, so the band sits on the bottom edge of what the printer can print. Checked with PDFs at 0 and 6 mm margins.
**Consequences:** No dependency or schema change. On printers that can't print the last few millimetres the band still can't reach the paper edge (ADR-083 accepted that); for the cleanest result print with Margins "None" and Scale 100%.

### ADR-112 — Showroom visitor leads: who came, what for, what happened (app API + admin)
**Date:** 2026-12-05 · **Status:** Accepted (extends ADR-105, ADR-107, ADR-109)
**Context:** The showroom only recorded how many people each salesman served. The owner wants to know who they were, what they came for, the salesman, the outcome (sold, coming back, lost) and why sales are lost, plus the product sold, and asked that each logged visitor **counts automatically for that salesman**. The Android app will log leads, so everything needs an API. Plan: `docs/features/showroom-leads.md`.
**Decision:**
- **Data:** `ShowroomLead` (one walk-in group: salesman, head count 1–20, optional name and Bangladeshi mobile, interests, catalogue product or free-text product name, status, amount, lost reason, follow-up date, source, budget, note, JSON `details` for the status block and the furniture/curtain fields, `clientId` unique for app retries) and `ShowroomLeadEvent` (status history). Everything filtered or charted is a real column; option-specific fields are JSON so new ones need no migration. One migration, no dependency.
- **Statuses (six):** Sold (amount required), Advance paid (advance required, order total optional), Hot (+2-day call-back), Follow-up (+7 days, what they're waiting for), Just browsing, Lost (reason required: price, size, design, colour/fabric, delivery, quality, bought elsewhere, comparing, custom, other; competitor and "what would have won them" optional). Hot and Follow-up need a phone number. Furniture fields (room, material, size) show with sofa/bed/dining/chair/wardrobe; curtain fields (windows, fabric, fitting, measurement visit and date) with curtain.
- **Counts follow leads:** creating a lead adds its head count to that salesman's `ShowroomVisit` row for the day, in the same transaction; editing moves the difference (or moves it to another salesman), deleting takes it off (a row that reaches 0 is removed). Saving counts the old way (app or Edit day) can't go below the day's lead head count for that salesman, and a replace list that leaves out a salesman with leads keeps them at that floor. All visitor KPIs and charts therefore include leads with no query changes.
- **One schema** (`src/lib/showroom-leads.ts`) validates the admin form and the API; every option list lives there and is served by `GET /api/showroom/lead-options` (with a `version`). API, same Bearer key as ADR-105: `POST /api/showroom/leads` (server picks today in Dhaka; same `clientId` returns the saved lead, 200 instead of 201), `GET /api/showroom/leads?date=&status=&salesman=`, `GET/PATCH/DELETE /api/showroom/leads/{id}` (PATCH replaces only the fields sent; the app may change today's leads and open follow-ups, and delete today's only), `GET /api/showroom/follow-ups`. Body ≤ 8 KB.
- **Admin (Showroom page):** a Leads panel for the chosen day (cards: status, name, people, salesman, sale/lost/call-back line, product, interests, Call and WhatsApp, Edit, Delete) with **Add lead** opening a side sheet (taps first: visitors stepper, six status buttons that open their fields, chips for interests and reasons); a Follow-ups due panel; a **Leads & sales** panel for the explorer's period and salesman (leads, won, conversion, sales value vs the previous period; outcome, lost reasons, interests, sources; products sold; per-salesman leads/won/lost/conversion/sales) and a CSV export (`/admin/showroom/leads.csv`, admin only, formula-safe cells).
**Consequences:** Customer names and phones are stored: admin and API key only, never on the public site or in cached data. Owner questions still open (phone required for Hot/Follow-up, six statuses, counts never below the leads) use the recommended defaults (PROGRESS open question 18). The app developer's reference is `docs/features/showroom-leads.md`.

### ADR-113 — Printed sheets are pinned to the page (replaces ADR-111's height chain)
**Date:** 2026-12-05 · **Status:** Accepted (supersedes the print-CSS part of ADR-111)
**Context:** After ADR-111 the owner reported the invoice printing two pages (the second blank), white space beside the red website band instead of the band filling the page width, and the challan printing blank. ADR-111 sized the sheet with a chain of `height: 100%` on `html`, `body`, the print root and the sheet, with a 297 mm minimum and a 210 mm fixed width. How tall "100%" is depends on the browser, the paper size, the scale and the margins chosen in the print dialog, so the sheet could end up taller than the page (a second, blank page), narrower than the paper (space beside the band), or collapse (blank). The named `@page challan` also only applied to in-flow content.
**Decision:**
- In print the print root is `position: fixed; inset: 0`: it covers exactly the page area in every browser, and since nothing is left in the normal flow there is always exactly **one** page. The sheet fills it (`width/height: 100%`), so the red band spans the full width and sits on the bottom edge for any paper, scale or margin.
- The page rule is a plain `@page { size: A4; margin: 0 }` rendered by `PrintPageStyle` inside each print root (`components/admin/print/Letterhead.tsx`), so it exists only on the challan and invoice pages and wins over the browser's default margins; the named `@page challan` and `page: challan` are gone. `html`/`body` drop their minimum height in print.
- Verified on a copy of the real admin layout (AdminShell, Suspense, portals) with Chromium PDFs: A4, Letter, browser default margins, forced 10 mm margins: one page each, band at the bottom across the full width.
**Consequences:** No dependency or schema change. With A4 and no margins the sheet is exactly 210 × 297 mm, as measured by the preview. A printer that can't print to the paper edge still leaves its own unprintable strip; for the cleanest result print with Margins "None" (or "Default") and Scale 100%.

### ADR-114 — Printed sheets stay in the normal flow, full page width, just under A4 tall
**Date:** 2026-12-05 · **Status:** Accepted (supersedes the print-CSS part of ADR-113)
**Context:** With ADR-113 deployed, the owner's print preview showed a fully white page for both the challan and the invoice. ADR-113 pinned the print copy with `position: fixed`, leaving nothing in the normal flow. Chromium's PDF output (what the tests used) still painted it, but the real print preview, like several other print engines, treats a document with no in-flow content as an empty page. The test PDFs could not show this.
**Decision:** In print the print root and the sheet are ordinary in-flow blocks again (as before ADR-111, which printed content), with three changes. `html` and `body` become plain blocks with no minimum height. The sheet is `width: 100%`, so the red band always spans the page width. Its height is 296.5 mm, half a millimetre under A4, so rounding can never push a blank second page (the ADR-111 problem), with `break-inside/after: avoid`. The page rule stays as ADR-113 made it: a plain `@page { size: A4; margin: 0 }` from `PrintPageStyle`, only on the print pages. Checked with Chromium PDFs on a copy of the real admin layout, scrolled to the bottom as when the Print button is pressed, at A4, browser default margins, Letter, and Letter with forced margins: one page each, with the band at the full width.
**Consequences:** No dependency or schema change. Lesson: a PDF from the test browser is not proof of the print preview. Keep the print copy in the flow; never pin it.

### ADR-115 — Nothing re-renders the invoice while it prints; the red band reaches the paper edge
**Date:** 2026-12-05 · **Status:** Accepted (builds on ADR-114)
**Context:** After ADR-114 the challan printed, but the invoice print preview was still blank, and the challan showed a hairline of white under the red band. The two sheets share the same print CSS. Only the invoice page re-measures its on-screen preview on every window resize (ADR-077), and printing sends one. While printing, the preview is hidden, so it measured as zero, and the state change re-rendered the invoice while the browser built the print preview. On the live page, hiding everything but the print copy and sending a resize caused 41 DOM changes. The save after printing (ADR-111) could also re-render the page during the preview where `window.print()` does not block. The hairline is the half millimetre ADR-114 took off the sheet's height.
**Decision:** The invoice tracks `beforeprint`/`afterprint`, and the preview measurement does nothing while printing (or while the print media query matches). The save waits until the print dialog has closed: at once where `window.print()` blocks, on `afterprint` where it returns straight away, and after a minute at the latest. In print the sheet clips with `overflow: clip` and a 4 mm `overflow-clip-margin`, and the red band paints a 4 mm shadow below itself. A shadow has no layout, so it can never push a second page, and the paper edge cuts it off. The sheet stays 296.5 mm tall.
**Consequences:** No dependency or schema change. Checked in Chromium: one page at A4, Letter and with forced margins, with the band to the bottom edge. Browsers without `overflow-clip-margin` (older Safari) keep the hairline, which does no harm. Lesson: anything that measures the page and sets state must stand still while printing.

### ADR-116 — Showroom: one short record per customer, insights, and a salesmen's web app with phone codes
**Date:** 2026-12-05 · **Status:** Accepted (supersedes ADR-112's lead fields, follow-ups and lead API; retires ADR-105's counts API, the admin day editor and `SHOWROOM_API_KEY`)
**Context:** The owner found the ADR-112 lead form too heavy (customer name, phone, amounts, dates, product, source, budget, notes) and the separate day-count editor redundant: each lead *is* a customer for that salesman that day. They want the data to show how to bring more customers in, what customers expect, and what the showroom gets wrong; and a simple app so salesmen can log customers, with their name kept automatically and no stranger able to log leads.
**Decision:**
- **Record:** salesman + lead status + the status's one question: Hot and Just browsing → what they came for; Follow-up → what they're waiting for; Lost → the reason and what they came for; Sold and Advance paid → nothing more. One schema (`src/lib/showroom-leads.ts`) for the admin and the API. Each lead counts one visitor for its salesman's day (`ShowroomVisit`, same transaction); nothing else writes the counts. The ADR-112 columns stay unused (no destructive migration) and are cleared on edit.
- **Insights** (`src/lib/showroom-lead-stats.ts`, pure and tested): conversion, loss rate and the share of lost sales that are *fixable* (price, size, design, colour/fabric, delivery, quality, custom requests), demand, waiting-for, a came-for × lost-reason matrix, a Dhaka weekday × hour heatmap, a salesmen scorecard, and plain-language findings that only appear with enough data.
- **App:** a web app at `/lead` (home-screen manifest), not native: one form needs no Play Store, installs or updates, works on any phone and shares the form's lists with the website (owner's choice). Offline queue with UUIDs, so leads are never lost or doubled.
- **Access:** no shared key. The owner adds salesmen and makes a one-time 6-digit code per phone in the admin (SHA-256 stored, 15 minutes, single use); the phone swaps it for a 32-byte token (stored as SHA-256) at `POST /api/showroom/pair`. The token fixes the salesman, so nobody logs under another name. Wrong codes are limited to 10 per 15 minutes showroom-wide (429). Phones and salesmen can be removed in the admin, which stops them at once.
- **API:** only `POST /api/showroom/pair` and `GET/POST /api/showroom/leads`. Removed: counts (`/visits`, `/summary`), `/lead-options`, `/leads/[id]`, `/follow-ups`.
**Consequences:** Migration `20261205020000_showroom_devices` adds `ShowroomSalesman`, `ShowroomDevice`, `ShowroomPairFailure`. `SHOWROOM_API_KEY` is no longer read (it can be deleted from the server). No new dependency. Any app built against the ADR-105/112 API stops working; the owner chose this. Visit times in the heatmap are when the lead was logged.

### ADR-117 — Showroom polish: no inner scroll areas, compact salesman cards, no written findings, review QR in the lead app
**Date:** 2026-12-05 · **Status:** Accepted (amends ADR-116)
**Context:** The owner found the scrollbars inside the Day customers list and the Breakdown table ugly, wanted the Salesmen & phones panel more premium and compact, did not need the "What the numbers say" findings, and asked for a screen in the salesmen's app that shows customers a QR code to review the showroom on Google.
**Decision:**
- Long admin lists show their first rows and a **Show all N … / Show fewer** toggle (`src/components/admin/ShowMore.tsx`: Day customers 6, Breakdown 10) instead of a max-height scroll area. The page keeps one scroll.
- Salesmen & phones is a grid of compact cards (initials avatar, phone count with a status dot, **+ Phone** and remove icon buttons, phones as removable chips). Accessible names are unchanged.
- The findings section and `leadInsights` are removed; the cards, charts, matrix, heatmap and scorecard stay.
- The lead app gets a full-screen **Google review** page (QR button in the header): dark espresso, gold viewfinder corners, the QR on a white card with the logo, five gold stars; Screen Wake Lock while open. The QR for `https://g.page/r/CUifrqHWUSCvEAE/review` is built once by `scripts/make-review-qr.mjs` (byte mode, version 3-M, lowest-penalty mask; it re-reads its own format bits, checks the Reed–Solomon syndromes and decodes the link before writing) into an SVG path in `src/components/lead-app/review-qr.ts`.
**Consequences:** No new dependency (a QR package was not allowed to be downloaded; a generated path is lighter anyway and works offline). Changing the review link means editing the script and rerunning it. The code was checked by the script, not yet by a phone camera before release.

### ADR-118 — Lead app: premium mobile design, Submit only when complete, short bottom message
**Date:** 2026-12-05 · **Status:** Accepted (amends ADR-116's app UI)
**Context:** The owner wanted the salesmen's app (used on phones) to look premium, with Submit shown only once the options are chosen and the success message shown briefly at the bottom.
**Decision:** Connect screen in espresso and gold, matching the review screen (ADR-117): monogram, serif title, six code boxes drawn over one transparent numeric input (keeps paste, one-time-code autofill and the label "Code"), gold Connect button. Lead screen: a dark salesman card (initials, name, today's count, queue, QR button), status tiles in a 2-column grid with their status colour, numbered follow-up questions with check-marked chips. The Submit bar is rendered only when the status and its questions are all answered, so the old "answer the questions in red" error is gone. The "… customer logged." message is a pill at the bottom for 3 s, then fades. Queue, offline and token logic are unchanged. No new dependency.
**Consequences:** A salesman can't press Submit early; nothing else changes for the API or the data.

### ADR-119 — Add-salesman field in the panel header
**Date:** 2026-12-05 · **Status:** Accepted (amends ADR-117)
**Context:** The owner pointed out that the add-salesman form took a whole row above the cards while the panel header's right side stood empty.
**Decision:** The form moves into the AdminPanel `action` slot as one pill (name field with a dark **+ Add** button inside, disabled until a name is typed; accessible names unchanged: "New salesman's name", "Add salesman"). AdminPanel's header now wraps (`flex-wrap`, title block `flex-1 basis-56`), so on narrow screens an action that doesn't fit drops under the title instead of squeezing it; on wider screens nothing changes for the other panels.
**Consequences:** The salesman cards start right under the header. No new dependency.

### ADR-120 — Lead app: light connect and review screens, full-width header, waiting-to-send message
**Date:** 2026-12-05 · **Status:** Accepted (amends ADR-117 and ADR-118)
**Context:** The owner wanted the connect screen light, clear and easy on the eyes like the lead form, without the security note; the lead header full width with no gap above or at the sides, showing the salesman's name (premium font), the count below it and the QR on the right; "waiting to send" shown briefly at the bottom centre instead of inside the header; and the review QR screen light and never scrolling.
**Decision:** Connect: light background, white code boxes (gold when filled, dark ring on the active box), espresso Connect button with a gold arrow; the lock note is gone. Lead header: full-width espresso panel with rounded bottom corners, flush to the top (safe-area aware), name in the serif `text-h2`, "N customer(s) today" under it, QR button on the right; the "Log a customer" eyebrow and initials avatar are gone. The bottom message now carries an optional "N waiting to send" line: shown with "… customer logged." when the send fails at once, on its own when the send fails later or when the app opens with customers still on the phone. `flush` returns how many are left. Review screen: light background and card, the QR sized `min(62vw, 34dvh, 17rem)` and spacing in `dvh`, the dialog `h-dvh` with `overflow-hidden`, so it fits a 360×640 screen without scrolling.
**Consequences:** The e2e test now looks for "Lead status" and "1 customer today". No new dependency.

### ADR-121 — Lead app: request status under the header, initials back, safe queue
**Date:** 2026-12-05 · **Status:** Accepted (amends ADR-118 and ADR-120)
**Context:** The owner wanted the header card to show the salesman's initials in a circle again (then the name, the count under it, the QR on the right), and each request's state (sending, waiting to send…) shown under the card for a few seconds instead of a bottom toast. While reworking it, a bug showed: a customer submitted while an earlier send was still running was overwritten by the running send's old copy of the queue, and lost.
**Decision:** Header: gold-ringed initials circle, serif name, "N customer(s) today", QR button. Under the card, one status line (`aria-live`): "Sending … customer…" (spinner) while a request runs, then "… customer logged." (green) or "Saved on the phone · N waiting to send" (gold) for 3 s, then it fades; opening the app with a queue shows "Sending N waiting…" and its result. The bottom toast is removed. `flush` keeps one run at a time in a promise ref (a second call waits for it) and re-reads the queue from storage after every send, removing only the sent customer by `clientId`.
**Consequences:** Customers logged during a slow send are kept and sent in the same run. No API or data change; no new dependency.

### ADR-122 — Lead app: always-shown status pill on the header edge
**Date:** 2026-12-05 · **Status:** Accepted (amends ADR-121)
**Context:** The owner wanted the request status more compact, always visible and aligned with the header card at a fixed size, instead of a line that appears and disappears and shifts the form.
**Decision:** One pill (`role="status"`), 40 px high and `max-w-72` wide, centred and overlapping the header card's bottom edge (`-mt-5`; the header keeps `pb-10` for it). It shows the current request (sending → logged / kept on the phone, 3 s) and otherwise rests on "Ready for the next customer" (green dot) or "N waiting to send" (gold). A `waiting` count is kept in state from the queue (on open, on submit, after every send). The icon re-animates on each change; the pill's size never changes, so nothing below moves.
**Consequences:** The form no longer jumps when a status appears. No new dependency.

### ADR-123 — Lead app status pill: ready, sending, failure only
**Date:** 2026-12-05 · **Status:** Accepted (amends ADR-122)
**Context:** The owner wanted the pill simpler: idle shows "Ready for the next customer"; a submit shows "Sending data to server" with a progress spinner on the right, centred with the text; success returns straight to ready (no "… customer logged."); only a failure gets a message.
**Decision:** `Notice` is now `sending | failed`. Ready (green dot) is the resting state; "Sending data to server" + spinner while `flush` runs (on submit and on opening with a queue); success clears the notice; failure shows "Couldn't send · saved on the phone" (danger colour) for 3 s. While customers wait on the phone the resting state reads "Ready · N not sent yet" (gold dot), so unsent customers are never invisible. Content is centred in the fixed 288×40 pill.
**Consequences:** The e2e test now waits for the pill to read "Ready for the next customer" after Submit (it would read "not sent yet" if the send failed). No new dependency.

### ADR-124 — "pleat" quantity unit for invoices and challans
**Date:** 2026-12-07 · **Status:** Accepted (extends ADR-082 and ADR-098)
**Context:** Curtains are sometimes sold and delivered by the pleat; the owner asked for it as a quantity unit on the invoice and challan pages.
**Decision:** Add `pleat` to the shared `INVOICE_UNITS` list (`src/lib/invoice.ts`), after `kg`. The invoice and challan unit selects, the invoice's Zod schema and both printed sheets all read that list, so it works everywhere at once; it prints as written ("pleat"), like the other lowercase units. The challan's quantity total still shows only when every item has the same unit.
**Consequences:** No data change (drafts and printed sheets only); no new dependency.

### ADR-125 — Review coupons: one-time review links from the salesmen's app
**Date:** 2026-12-08 · **Status:** Accepted (extends ADR-104 reviews and ADR-116 phones)
**Context:** The owner wants customers who bought to review the showroom on the website and earn a discount (up to 10%) on their next purchase. Only real buyers may get a coupon; the generic `/review` page must never give one; it must be simple and switchable off in the admin. Odds: 80% of customers get 1–3%, 15% get 3–5%, 5% get 5–10%. A coupon can be revealed once, and revealing it uses it.
**Decision:**
- **Proof of purchase = the salesman.** The lead app gets a second header button (gift icon). It POSTs to `/api/showroom/review-invites` with the phone's Bearer token (ADR-116), so only a connected phone of an active salesman can make a link. The server makes a 128-bit random token (base64url, 22 chars), stores only its SHA-256 in `ReviewInvite` (salesman, phone, 7-day expiry) and returns `<site>/review/<token>` with its QR code. 40 links per phone per Dhaka day. Each opening of the screen makes a new link; "New customer" makes another.
- **QR drawn on the server.** `src/lib/qr.ts` is the ADR-117 script's encoder as a module (byte mode, single-block versions 1–5 at L, 1–3 at M; no dependency). The phone only draws the returned SVG path. A unit test checks it reproduces the script's Google review code exactly and decodes a review link back (format bits, Reed–Solomon syndromes, data).
- **One-time page** `/review/[token]` (dynamic, `noindex, nofollow`, `referrer: no-referrer` so the link never leaks): the normal review form with a coupon headline. `submitInvitedReviewAction` validates the token and the form; one transaction claims the link (`usedAt IS NULL AND expiresAt > now`), stores the review as **PENDING** with source `"invite"` (moderation unchanged; the admin list says "Verified buyer"), and, when `SiteSetting.reviewCouponsEnabled`, creates a `ReviewCoupon`. Two submits of one link can't both succeed. Reopening a used link shows the code again until it's revealed (the link is the secret), so a customer who closed the page doesn't lose it.
- **Coupon:** code `AFX-XXXX-XXXX` from a 31-character alphabet without 0/O/1/I/L (≈ 8.5 × 10¹¹ codes, `node:crypto` randomInt); the percent is drawn by `drawCouponPercent`, stored, and **never shown before the reveal** (not to the customer, not in the admin list).
- **Admin** `/admin/reviews/coupons` (Coupons button on Reviews): on/off switch (`reviewCouponsEnabled`, default on; off = invited reviews earn nothing, existing coupons still revealable), code lookup (`?code=`, ignores case, spaces, dashes and the prefix), **Reveal discount** behind a confirm dialog → conditional update on `revealedAt IS NULL`: only the first reveal gets the percent; the coupon then shows "Used <date> · N% off". Latest 20 coupons listed. Lookup is admin-only, so codes can't be tried from the public site.
**Consequences:** New tables `ReviewInvite`, `ReviewCoupon` and column `SiteSetting.reviewCouponsEnabled` (migration `20261208010000_review_coupons`). No new dependency. Known limits: a salesman could make links and review himself (40/day per phone; every coupon names the salesman); coupons don't expire; the discount isn't tied to a product (applied at the counter); redemption is in the admin only, not in the lead app.

### ADR-126 — Premium, phone-first review and coupon pages; coupon in a centred dialog
**Date:** 2026-12-08 · **Status:** Accepted (amends ADR-106 and ADR-125)
**Context:** On an iPhone the review and coupon pages didn't feel responsive or premium. The owner asked for the admin Coupons page to lose its "How it works" panel and look more premium, for the review page to match it, and for the coupon to appear centred over the page rather than as a page of its own. One real iPhone bug was found: form fields used 15 px text on phones, and iOS Safari zooms the page into any field under 16 px when it's tapped, then stays zoomed.
**Decision:**
- **Fields:** `FIELD_CLASSES` uses 16 px text on phones (`text-base md:text-body`), so iOS never zooms. This applies to every Input, Select and Textarea on the site and in the admin.
- **Review pages** (`/review` and `/review/[token]`): a shared `ReviewIntro` with gold stars, eyebrow, serif title and intro; on a salesman's link a dark reward strip ("Your thank-you gift", up to 10%). The form is now a card on every screen (amends ADR-106's "no outer card on phones") with the stars as its sand top band. Star size steps down below 360 px, so it fits a 320 px phone. Submit is full width on phones.
- **Coupon:** `CouponTicket` is a ticket: a dark stub (gift icon, "A thank-you from Artifex", "Up to 10% off"), a dashed perforation, the code in a dashed gold box, a full-width Copy button, then three numbered steps. After the review is sent, `CouponDialog` shows it **centred in a native modal `<dialog>`** over the thank-you message (close button, tap outside or Esc). The thank-you keeps a "Show my coupon" button to open it again. A used link shows the ticket centred in the page.
- **Admin Coupons** (`CouponsView`): "How it works" is removed. The page is a compact header (back, title, on/off switch: "on/off" on phones, "Coupons on/off" from sm), three counters (Earned, Ready, Used), a dark "Check a coupon" card with a large mono input and a gold Find button (stacked on phones), and the result as a white ticket with notches, status and the full-width Reveal button (or the revealed percent). Below it, "Latest coupons" is a list that wraps to two lines on phones. Numbers use Inter, because Cormorant's old-style figures made "12" read as "I 2".
**Consequences:** The public review pages use rounded-xl cards and dark espresso/gold panels, like the lead app. This is a deliberate exception to 03's square, shadowless public style for the review and coupon flow. Checked at 320, 360, 390 and 1280 px with sample data in a temporary preview page (no local DB); no sideways scrolling. No new dependency or schema change.

### ADR-127 — Soft "Check a coupon" card, no footer lines in the lead app's review screens, one-line coupon steps
**Date:** 2026-12-08 · **Status:** Accepted (amends ADR-126, ADR-117, ADR-125)
**Context:** The owner found the dark "Check a coupon" card heavy on the light admin, didn't want the small footer lines on the lead app's review screens, and saw the coupon steps centred and wrapping in the dialog (the dialog sits inside the centred thank-you message and inherited its centring).
**Decision:** The "Check a coupon" card is soft sand with a faint gold border and a white glow; ink heading, gold-dark eyebrow, white input with a walnut focus ring, a walnut "Find coupon" button; the result ticket is white with a border and card shadow, its notches sand. The lead app's Google review screen no longer prints the review URL, and the website review screen no longer says "For customers who bought today…". The coupon steps are shorter ("Screenshot or copy this code.", "Show it on your next purchase.", "We reveal your discount once."), 13 px, one line each (`whitespace-nowrap`), left-aligned in a block centred under the code; checked at 320 px.
**Consequences:** No dependency or schema change.

### ADR-128 — Print sheets: one print copy at a time, errors under the fields, a printer palette
**Date:** 2026-12-09 · **Status:** Accepted (builds on ADR-114, ADR-115)
**Context:** On the live site the challan printed a blank page again. With `cacheComponents`, Next keeps a page you leave alive but hidden (React `<Activity>`). Each maker portalled its print copy straight into `<body>`, so after visiting the invoice and then the challan, both copies were in `<body>`. The print CSS (`body:has(> #invoice-print-root) > :not(#invoice-print-root)` and the challan's twin) then hid each copy because the other one was there. Reproduced locally: an empty 950-byte PDF. The quantity-unit change (ADR-124) was not the cause; it just came before the next time someone visited both pages. The owner also asked for errors on the fields themselves (the forms only listed sentences above the Print button) and for darker text, because the shop's printer washes out the light greys.
**Decision:**
- `PrintPortal` (`components/admin/print/PrintPortal.tsx`) adds the print root (`<div class="print-root">`) to `<body>` in a layout effect and removes it in the cleanup. Effects only run on the page on screen, so there is never more than one print root. Both makers use it.
- The print CSS moves to `src/styles/print-sheets.css` (imported by `globals.css`) and selects `.print-root`, never a page id. The ADR-114 and ADR-115 rules are unchanged.
- Before `window.print()`, `printRootReady()` checks that the print copy is in `<body>`, is the only one, and holds a sheet. Otherwise nothing prints and the form says to reload.
- `challanFieldErrors` and `invoiceFieldErrors` put each error under its field (aria-invalid, red border). Errors show from the first Print press, and Print focuses the first one. The alert beside Print says how many fields to fix, plus the one-page warning. Unit tests check that they agree with `challanProblems` and `invoiceProblems`.
- Printer palette, scoped to `.challan-sheet`: `muted` takes ink-soft (#4a453f), `ink-soft` takes ink (#1c1a17), and `line` becomes #b3a998. The preview matches the paper.
- `docs/features/print-sheets.md` is the rule book for these two pages. An e2e test moves invoice → challan → invoice → challan and checks that there is one print copy and that it is visible in print.
**Consequences:** No dependency or schema change. Lesson: anything portalled into `<body>` outlives its page under `cacheComponents`, so create such nodes in an effect. A stale dev-server cache (`.next/dev`) can keep serving old CSS; clear it when a CSS change seems not to apply.

### ADR-129 — Sales activity card on the product page, admin-entered per product
**Date:** 2026-12-11 · **Status:** Accepted
**Context:** The owner wants a small "30 units sold in the last 30 days" card under the order buttons to encourage a decision, with full control per product: switch it on or off and set the number.
**Decision:** Two columns on `Product`: `showSalesCount BOOLEAN DEFAULT false` and `salesCount INT DEFAULT 0` (migration `20261211010000_product_sales_count`). The number is typed by the admin, never computed (the site has no orders; showroom leads are not a reliable sales count). Zod (`productSchema`): a checkbox plus a whole number 0–99,999 (commas and spaces allowed); on with a blank or 0 count is an error. The number is kept while the card is off, and Duplicate copies both. The detail view model exposes only `recentSales: number | null` (null when off or 0). `SalesActivity` is a server component: a sand card with a line border, a trend icon in an ivory circle, "**N units sold** in the last 30 days" ("1 unit sold"), placed after the inquiry buttons and the call link in both the fixed-price and the price-options layouts. Product saves already update the `products` and `product:<slug>` tags.
**Consequences:** One extra card under the buttons when switched on (amends ADR-060's "nothing follows the buttons"). The admin is responsible for keeping the number honest and current; the card says "last 30 days" but nothing ages it automatically. No new dependency.

### ADR-130 — Image-only homepage hero in a banner shape
**Date:** 2026-12-11 · **Status:** Accepted (supersedes the on-photo text and buttons of ADR-089 and ADR-090; keeps the autoplay exception of ADR-048)
**Context:** The owner wants the hero slider to be purely image-based on every screen, with no text or buttons over the photos, and a little taller so standard banner images fit.
**Decision:** With photos, the hero is only the slider: no eyebrow, subheading, buttons or scrim; the heading stays as a screen-reader-only `<h1>` so the page keeps one h1 for accessibility and search. The slider has a fixed banner shape: 3:2 on phones (`h-[66.667vw]`, was a 60vw band) and 2:1 from md (`h-[min(50vw,85vh)]`, was `min-h-[78vh]`). That is 720 px at 1440 × 900 (was 702), 918 px at 1920 × 1080 (was 842), 653 px at 1366 × 768 (was 599); tablets get a shorter band (384 px at 768 wide) because there is no text left to make room for. A 2:1 image shows whole from md; phones crop its sides to 3:2. The admin homepage editor keeps only the heading field (labelled as not shown on the page); the eyebrow, subheading and button fields and the preview card are removed from the form and pass their saved values through as hidden inputs, so the schema, `heroSchema` and the no-photo fallback hero (a text hero) are unchanged. The Hero photos hint asks for 2400 × 1200 px with the subject centred. Autoplay, dots, swipe and the reduced-motion rules stay as in ADR-048.
**Consequences:** No schema change or migration. The fallback hero's text can no longer be edited in the admin except the heading; if the site ever runs without hero photos for long, bring the fields back. White dots sit on the photo with no scrim, so very light photos make them fainter.

### ADR-131 — Header shows "ARTIFEX" only, on phones too
**Date:** 2026-12-11 · **Status:** Accepted (supersedes ADR-045's mobile lockup)
**Context:** The owner wants the visible name in the header to be "ARTIFEX" rather than "Artifex Furniture" on every screen. Desktop already used the ARTIFEX wordmark; phones showed the wordmark followed by "FURNITURE".
**Decision:** The mobile header uses the same `artifex-wordmark.svg` as desktop, 32 px tall (desktop 40 px). The `lockup` variant of `Logo` and its `text-logo-word` / `text-logo-first` utilities are removed. The logo link's accessible name stays "Artifex Furniture, home", and `SITE_NAME`, page titles, JSON-LD and the footer logo (with its tagline) keep the full business name, which is what search engines and screen readers should hear.
**Consequences:** No dependency or schema change.

### ADR-132 — Daily sales bump: +1 on 5 random products, once a day, run by the admin panel
**Date:** 2026-12-11 · **Status:** Accepted (amends ADR-129)
**Context:** The owner wants the "units sold" numbers to grow on their own so they look natural: each day, 5 products get +1. It must happen once per day, however many times the admin panel is opened, and the admin can still type any number in the product form.
**Decision:** No cron on shared hosting (AGENTS §4.1), so the first admin panel load of each Dhaka day runs it. `AdminShell` mounts `DailySalesBump`, a client component that calls `dailySalesBumpAction` once per page load (`requireAdmin` first; skipped while a password change is due). The service compares today (`dhakaToday`) with the new `SiteSetting.salesBumpedOn CHAR(10) NULL` (migration `20261211020000_daily_sales_bump`) and, when due, the repository runs one transaction: a conditional `updateMany` that sets `salesBumpedOn = today` only where it isn't today already (this is the lock: parallel visits can't both win), then `salesCount + 1` on up to 5 products picked at random (`pickRandom`, Fisher–Yates) from those that are published, have the sales card switched on and are under 99,999. Products with the card off are never touched, so a number nobody sees doesn't drift. If the bump fails the transaction rolls back and the next visit retries. The bumped products' `products` and `product:<slug>` tags are revalidated with `revalidateTag(…, "max")` (stale-while-revalidate, so the admin page isn't refreshed).
**Consequences:** One small POST per admin page load; on most of them the pre-check reads one column and stops. A day with no admin visit has no bump (no catch-up). Fewer than 5 eligible products means all of them get +1. The card still says "last 30 days" but the count only rises; the admin lowers it by hand when needed.

### ADR-133 — Hero banner is 2:1 on every screen
**Date:** 2026-12-11 · **Status:** Accepted (amends the hero shape of ADR-130)
**Context:** The owner wants one standard banner size so the same image shows perfectly on phones and computers.
**Decision:** The hero frame is `aspect-[2/1] w-full` on every screen (was 3:2 on phones and `min(50vw, 85vh)` from md). A 2400 × 1200 px image shows whole everywhere, with nothing cropped: 188 px tall at 375 px wide, 512 px at 1024, 720 px at 1440, 960 px at 1920. The admin hint asks for 2400 × 1200 px (2:1).
**Consequences:** The banner is shorter on phones (188 px at 375 vs 250 px) and there is no 85vh cap, so on short laptops (1366 × 768) it fills most of the screen. Only the 1.06 slow zoom trims the edges a little while it plays.

### ADR-134 — Sales card reads "Chosen by N homes and counting" (all-time)
**Date:** 2026-12-12 · **Status:** Accepted (amends the wording of ADR-129)
**Context:** The owner wants the sales card cleaner and more premium, without "in the last 30 days". Since the daily bump (ADR-132) only adds, a 30-day window couldn't stay true.
**Decision:** `SalesActivity` shows a house icon (lucide `House`) and "**Chosen by 30 homes** and counting": an all-time count. `homesLabel` (`src/lib/sales-activity.ts`) gives "1 home", exact counts below 100, and from 100 rounds down to the ten with a plus ("120+ homes", "1,230+ homes") so large numbers read modest. No urgency words. The admin field is now "Homes that chose this piece". Same columns, validation and daily bump; no migration.
**Consequences:** Copy only. Above 100 the card changes only every 10 bumps. Low counts (1–4) still show if the admin switches the card on.

### ADR-135 — Desktop header sits over the homepage slider
**Date:** 2026-12-12 · **Status:** Accepted (amends the "solid, no scroll script" header of 05 §2)
**Context:** The owner wants the hero slider as the header's background on desktop for a more premium look.
**Decision:** From lg, when the homepage has photo slides, the slider is pulled up 64 px (`lg:-mt-16`) under the sticky header, and the header is transparent with no border, ivory links and icons (gold on hover, ivory focus ring) over a soft espresso fade (`::before`, 55% at the top, extending 40 px below). CSS in `globals.css` keys on `html:has([data-hero-overlay])`, an attribute the slider has in the server HTML, so the first paint is already right with no JS and no layout shift. An IntersectionObserver in `HeroSlider` (root margin −64 px) sets `data-hero-passed` on `<html>` once the slider is out from under the header, which turns it back to the solid ivory header (300 ms). Elements that change colour carry `hero-tint` (`hero-tint-line` for the divider); the "More" panel and the Inquire button keep their own colours; the red wordmark stays as it is. Phones/tablets, the text-only hero and all other pages are unchanged.
**Consequences:** The header covers the top 64 px of the banner on desktop (the admin hint says to keep that strip calm). A few lines of client JS in the existing slider component, no new dependency. Browsers without `:has()` show the solid header over the slider's top 64 px.

### ADR-136 — Compact sales section, photos right after creating, bed spec presets
**Date:** 2026-12-12 · **Status:** Accepted (amends ADR-129's admin section, ADR-034's create flow, ADR-100's presets)
**Context:** The owner wants the product form's Sales activity section as clean as the others, the photo upload ready as soon as a product is created (no reopening it from the list), and a bed's usual specifications filled in.
**Decision:**
- **Sales activity:** no description or hint (like Video, ADR-106): "Homes (sold)" (narrow number field) and "Show on the product page" on one row, wrapping on phones. Same fields and validation.
- **After creating:** Add product redirects to `/admin/products/{id}?added=1` (AdminForm's `{id}`) instead of the list; the toast says "Product created. Add its photos now." While the product has no photos, `PhotoManager`'s `ready` prop scrolls the upload into view, gives it a walnut border on sand with "Saved. Now add the photos." and focuses "Choose photos". Browsers only open a file picker from a click or key press, so it can't open by itself: one click or Enter does it.
- **Beds** (`spec-presets.ts`, slug `beds`): five rows, all prefilled: Product Type "Master Size Bed", Frame Material "Mahogany Wood & Garjan Board", Upholstery "Artificial Leather", Bed Size "6 × 7 Feet", Lighting "Integrated Neon Light". They are ordinary rows and count as untouched presets when switching category.
**Consequences:** No schema change. Products made with Duplicate still open the list as before.

### ADR-137 — On/off switch for the daily sales bump
**Date:** 2026-12-12 · **Status:** Accepted (amends ADR-132)
**Context:** The owner wants to stop the daily sales bump (ADR-132) from the admin at any time, without a deploy.
**Decision:** New `SiteSetting.salesBumpEnabled BOOLEAN NOT NULL DEFAULT true` (migration `20261212010000_sales_bump_switch`; existing sites keep bumping until switched off). `bumpDue` now takes `{ enabled, lastBumpedOn }` and is false while off; the claim's conditional update also requires `salesBumpEnabled = true`, so switching off wins over a bump already under way. Settings → Business has a "Daily sales bump" panel under the form with a switch that saves on click (`setSalesBumpEnabledAction`: `requireAdmin`, Zod boolean, revalidates `/admin/settings`). The switch look moved from `CouponsSwitch` into a shared `InstantSwitch` used by both. Turning it back on resumes from the next admin visit; missed days are not made up. Counts are never reset or reduced by the switch.
**Consequences:** One column; no public page changes (counts simply stop growing). Typed counts stay editable either way.

### ADR-138 — Wider homepage category tiles
**Date:** 2026-12-12 · **Status:** Accepted (amends the Collections tiles in 05 §3)
**Context:** The owner wants the category tiles under the homepage slider wider. With 5 categories in a fixed 6-column grid, desktop tiles were narrow 4:5 portraits with an empty sixth slot; on tablets the 3-column grid left a gap and two-line names ran into the icons.
**Decision:** The grid is `repeat(auto-fit, minmax(6rem, 1fr))` (7rem from md), so tiles stretch to fill the row for however many categories are shown: 3 square tiles a row on 360 px phones, one row on tablets and desktop. Tiles are square up to lg and 4:3 (wider than tall) from lg. Names are `text-small` on phones, `text-body-lg` on tablets and small desktops, and the serif `text-h3` from xl, so they stay on one line clear of the icon. Image `sizes` becomes `(min-width:768px) 20vw, 33vw`.
**Consequences:** No data or admin change. With many more categories (8+) desktop tiles get narrower again, since all of them share one row.

### ADR-139 — Facebook domain verification meta tag
**Date:** 2026-12-13 · **Status:** Accepted
**Context:** The owner is verifying artifexfurniturebd.com in Meta Business Manager (needed for the Pixel and ads) and chose the meta-tag method.
**Decision:** The root layout's `metadata` sets `verification: { other: { "facebook-domain-verification": "8zua9j4m0q72su0obbz6utu241g0xo" } }`, which Next renders as `<meta name="facebook-domain-verification" content="…">` in every page's head. The token is public (anyone can read it in the page source), so it is in code, not an env var.
**Consequences:** No runtime cost. Changing or removing the verification means a code change and deploy; removing it can un-verify the domain in Meta.

### ADR-140 — Chandelier and bedroom-set icons; compact category form without a description
**Date:** 2026-12-13 · **Status:** Accepted (amends ADR-029's icon set and 07 §3.3)
**Context:** The owner wants proper icons for Chandeliers and Bedroom Set, and the admin category form more premium and compact, without the category description.
**Decision:**
- **Icons** (`category-icons.tsx`, same 24 px round-cap line style as the dining table): `ChandelierIcon` (ceiling plate and chain, curved arms, candle cups and candles, flames on the outer two, a crystal drop) replaces Lucide's single-pendant `LampCeiling` for `chandeliers`; `BedroomSetIcon` (two-door wardrobe beside a bed with a pillow) for `bedroom-set` and `bedroom-sets`, which used to fall back to the sofa.
- **Form:** three sections with no descriptions: Details (name and web address side by side from sm), Photo and visibility (a square tile-photo preview beside Active, Show on the homepage and Remove the current photo; stacked on phones), Search engines (SEO title, SEO description, two rows). The photo hint says square works best, since tiles are square or 4:3 (ADR-138).
- **Description removed:** it was no longer shown on the category page (ADR-099) and only backed up the meta description. It is gone from the form, the Zod schema, the service, the repository selects and `CategoryVM`; the meta description is now the SEO description or the standard "Browse … by Artifex Furniture, crafted in Dhaka." line. The `Category.description` column is kept (no migration, nothing deleted) but unused.
**Consequences:** Categories that had a description and no SEO description now use the standard meta line. Old descriptions stay in the database, invisible.

### ADR-141 — Homepage editor: 2:1 slider previews, 6 slides, no heading form, promo banner position
**Date:** 2026-12-13 · **Status:** Accepted (amends ADR-039, ADR-130's heading form, 05 §3 order)
**Context:** The owner wants the admin slider section more premium with 2:1 previews (the site shows 2:1 banners, ADR-133), up to 6 slides, no page-heading section, and a choice of where the promo banners sit.
**Decision:**
- **Slider:** `MAX_HERO_SLIDES` 5 → 6. `PhotoManager` gains `itemLabel` and `slidePreview`: slide previews are 2:1, carry a "Slide N" pill and a soft espresso shade over the top 12% (where the desktop menu sits, ADR-135); labels and the counter say "slide". The panel is titled "Slider".
- **Heading form removed:** `HeroForm` and `saveHeroAction` are deleted. The stored `HomeHero.heading` stays the slider's screen-reader `<h1>`; the service/schema for saving it remain (unused by the UI, still tested).
- **Banner position:** `HomeHero.promoPosition VARCHAR(20) DEFAULT 'bottom'` (migration `20261213010000_promo_position`): `after-hero` (right under the slider), `after-categories` (right under the category tiles) or `bottom` (after the reviews, as before). `PromoPositionPicker` is a segmented radio group in the Promo banners panel that saves on click (`setPromoPositionAction`: `requireAdmin`, Zod enum, `updateTag("home")`); the first save creates the hero row with the defaults if needed. The homepage reads it with `getPromoPosition()` (cached under `home`, "bottom" on error) and adjusts spacing per place (tighter tile bottom when banners follow them).
**Consequences:** One column. Existing sites keep the banners at the bottom until changed.

### ADR-142 — Category icons match by keyword
**Date:** 2026-12-13 · **Status:** Accepted (amends ADR-140)
**Context:** The live Chandeliers category's web address is `chandelier` (singular), so the exact-slug switch fell back to the sofa icon.
**Decision:** `CategoryIcon` matches keywords in the slug, in order: chandelier/light/lamp → chandelier; bedroom → bedroom set; sofa → sofa (so "sofa-cum-bed" stays a sofa); dining/table → dining table; bed → bed; curtain/blind → curtains; chair → armchair; anything else → sofa. Unit-tested.
**Consequences:** Renamed or new categories pick a sensible icon without code changes.

### ADR-143 — Showroom report locked by a 6-digit PIN
**Date:** 2026-12-13 · **Status:** Accepted (amends ADR-105/ADR-116 access)
**Context:** The owner wants the admin Showroom report (customers, insights, salesmen performance) hidden from anyone who can open the admin, unless they know a special PIN. The salesmen's lead app must keep working without it.
**Decision:**
- **Scope:** `/admin/showroom`, `/admin/showroom/leads.csv` and every showroom Server Action (leads, salesmen, phones) call `requireAdmin()` and then the PIN check (data layer). While locked the page renders only a lock card and loads no report data; the CSV answers 403. `/lead` and `/api/showroom/*` are untouched.
- **PIN:** 6 digits, bcrypt (cost 12) in `SiteSetting.showroomPinHash`; repeated digits and straight runs are refused. `showroomPinVersion` bumps on every change (migration `20261213020000_showroom_pin`).
- **Unlock:** `af_showroom`, an HS256 JWT signed with `AUTH_SECRET`, audience `showroom`, claims admin id + `sessionVersion` + PIN version; `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/admin`, no Max-Age (closing the browser locks) and an 8-hour expiry. Another admin, a PIN change, "Log out everywhere" or a password change invalidates it; logout and "Lock now" delete it.
- **Brute force:** the login table and window: 5 wrong per admin or 20 per IP in 15 minutes lock unlocking for 15 minutes; bcrypt runs even with no PIN set.
- **Managing it:** Settings → Business → Showroom PIN. The first PIN needs the admin's own password; changing needs the current PIN (another admin login can't take it over). A conditional update stops two simultaneous changes. Forgotten PIN: an SQL reset on the server (09 §2), then set a new one.
**Consequences:** After deploy the report stays locked until the owner sets the PIN. No new dependency; one cookie, two columns.

### ADR-144 — Sold leads record the customer; only Sold counts as a sale
**Date:** 2026-12-18 · **Status:** Accepted (amends ADR-116)
**Context:** The owner wants the name and mobile number of every customer who bought, and does not want "Advance paid" counted as a sale: an advance-paid customer is recorded on its own and only Sold counts towards the sold numbers.
**Decision:**
- **Sold asks one more question, "Customer":** name (required, ≤ 80 characters, spaces collapsed) and mobile (required, a Bangladeshi mobile `01[3-9]XXXXXXXX`; `+880`/`880` prefixes, spaces, dashes and dots are removed before the check). Stored in the existing `ShowroomLead.name` / `phone` columns (ADR-112), so no migration. Every other status stores null there; Advance paid still asks nothing.
- **Same schema everywhere:** `src/lib/showroom-leads.ts` (`LEAD_STATUS_QUESTIONS.sold = ["customer"]`, `customerName`, `customerPhone`) validates the admin form and `POST /api/showroom/leads`. `LEAD_OPTIONS_VERSION` → 3. The salesmen's app shows the two fields under Sold and only shows Submit once the number is valid, so a bad number is never queued and then refused.
- **Counting:** `WON_STATUSES = ["sold"]`. The insights card is now "Sold" (conversion = sold ÷ customers), the salesmen table column is "Sold", and the day panel says "N sold" (Advance paid is still listed and in the outcome bar, just not a sale).
- **Where it shows:** the day's customer list (name · mobile under a Sold row), the edit form, and the CSV (new Customer and Mobile columns). The API answer includes the two fields.
**Consequences:** Customer phone numbers are now stored. They're personal data: they stay behind the admin login + Showroom PIN (ADR-143) and are never shown publicly. Editing an older Sold lead (logged before this) needs the name and mobile filled in to save. A Sold lead queued on a phone with the old app version (no customer fields) is refused (400) after deploy; the app tells the salesman to log it again.

### ADR-145 — Sold leads record the sale price
**Date:** 2026-12-18 · **Status:** Accepted (extends ADR-144)
**Context:** The owner wants the price of every Sold customer, to see sales in Taka, not just the number sold.
**Decision:**
- The Customer step is compact: no labels above the fields; each field's hint is its placeholder ("Customer name", "01XXXXXXXXX", "Price ৳") and its name is kept for screen readers (aria-label). Name on its own row, mobile and price side by side on phones.
- Sold's "Customer" step also asks **Sold price (৳)**: required, whole Taka, 1 to 50,000,000 (`MAX_SOLD_PRICE`, a typo guard). "৳ 45,000", "45 000" and "Tk 45000" are accepted and cleaned to 45000. Stored in the existing `ShowroomLead.amount` column (ADR-112), so no migration; null for every other status (Advance paid still asks nothing).
- Same schema for the admin form and `POST /api/showroom/leads` (`soldPrice`); `LEAD_OPTIONS_VERSION` → 4. The app shows Submit only once the price is filled in.
- **Shown:** under each Sold customer in the day list (name · mobile · ৳ price), the day's total beside "N sold", the insights Sold card (period total) and the salesmen table (each salesman's total), and a "Sold price (Tk)" CSV column.
**Consequences:** Sold leads logged before this have no price: they count as sold but add nothing to the Taka totals, and editing one needs a price to save.

### ADR-146 — Full product list; Sold records products and advance; Advance paid records amount and invoice no.
**Date:** 2026-12-21 · **Status:** Accepted (extends ADR-144, ADR-145)
**Context:** The product chips (the "came for" list) missed much of what the showroom sells, and the owner wants Sold and Advance paid leads to record the money and what was sold.
**Decision:**
- **Product list** (`LEAD_INTERESTS`, used everywhere: Sold, Hot, Just browsing, Lost): Curtain, Fabric, Sofa, Cushion, Bed, Mattress, Dining, Chair, Almira, Wardrobe, Dressing table, Center table, Side table, Chandelier, Other. Stored values never change: old ones are kept ("lighting" is now labelled Chandelier, "wardrobe" just Wardrobe) and new ones only added.
- **Sold** asks the customer (name, mobile, sold price, and an optional advance that can't be more than the price) and **the products bought** (one or more, "What did they buy?"). Sold products count in the insights' product chart, now "Products customers want (bought or came for)".
- **Advance paid** asks the **amount paid** (required, whole Taka) and an **invoice number** (optional free text, ≤ 20 characters). The invoice number is only what's written on the paper invoice: it is not linked to the admin invoice maker.
- **Storage:** no migration. The advance and invoice number go in `ShowroomLead.details` JSON (`advance`, `invoiceNumber`) beside `waitingFor`; products in `interests`. `LEAD_OPTIONS_VERSION` → 5.
- **Shown:** day list (Sold: name · mobile · ৳ price · advance ৳ · products; Advance paid: ৳ amount paid · Invoice no.), CSV (new Advance (Tk), Invoice no. and "Products (bought / came for)" columns). Fields stay compact (placeholders, labels for screen readers).
- No "paid by" method and no money-received cards (the owner chose not to, 2026-12-21).
**Consequences:** Editing an older Sold lead needs products picked; an older Advance paid lead needs the amount. A lead queued on a phone with the previous app version fails validation after deploy and the app asks to log it again.

### ADR-147 — Compact Sold fields, products ordered to pack, digits-only invoice number
**Date:** 2026-12-21 · **Status:** Accepted (refines ADR-146)
**Context:** On the phone the Sold fields and the product chips took more room than needed, and invoice numbers are always numeric.
**Decision:**
- **Sold fields:** customer name on its own line, mobile on the next, then **Amount** and **Advance** side by side ("Sold price" is now "Amount"; no "(if any)" in the hint). Same in the admin form.
- **Product order** (`LEAD_INTERESTS`) is chosen so the chips fill 5 lines on a 360–375 px phone instead of 6: Curtain, Fabric, Sofa, Bed / Cushion, Mattress, Wardrobe / Dining, Chair, Dressing table / Almira, Side table, Chandelier / Center table, Other. Stored values are unchanged; only the order moved.
- **Invoice number** (Advance paid, still optional): digits only, up to 20. The input opens the number keypad and drops anything else; the server refuses non-digits.
**Consequences:** No migration. A stored non-digit invoice number from ADR-146 (deployed earlier the same day) must be fixed if that lead is edited.

### ADR-148 — The Sold amount is optional
**Date:** 2026-12-21 · **Status:** Accepted (amends ADR-145)
**Context:** The salesman doesn't always know the final amount when logging a sale.
**Decision:** On a Sold lead the amount (`ShowroomLead.amount`) is optional, like the advance. When given it is still checked (whole Taka, 1–50,000,000) and the advance can't be more than it; without it any advance is accepted. The customer's name, mobile and the products bought stay required.
**Consequences:** No migration. ৳ sold totals (day, insights, salesmen table) count only the leads with an amount; a Sold lead without one still counts as a sale.

### ADR-149 — Leading icons in the showroom lead fields
**Date:** 2026-12-21 · **Status:** Accepted
**Context:** The owner wants the lead form fields to look more premium.
**Decision:** A small shared primitive `src/components/ui/WithIcon.tsx` puts a decorative Lucide icon (16 px, stroke 1.75, `text-muted`, `walnut` while the field has focus) at the start of a field; the input gets left padding. Used in the salesmen's app and the admin lead form: name (UserRound), mobile (Smartphone), amount (Banknote), advance (HandCoins), invoice no. (ReceiptText). Icons are `aria-hidden`; the inputs keep their labels. No new dependency (lucide-react is approved).
**Consequences:** Other forms can reuse `WithIcon`; it is not applied site-wide.

### ADR-150 — Three lead statuses: Sold, Follow-up, Lost
**Date:** 2026-12-26 · **Status:** Accepted (amends ADR-116, ADR-144, ADR-146, ADR-147)
**Context:** Six statuses were too many for the salesmen. The owner wants only Sold, Follow-up and Lost, and the Advance paid data removed.
**Decision:**
- `LEAD_STATUSES` = sold, follow_up, lost, in the app, the admin form, the API, the insights and the CSV. The questions each one asks are unchanged. The invoice number, which only Advance paid asked for, is gone. Sold keeps its optional advance: it is part of the sale, not a lead type. `LEAD_OPTIONS_VERSION` → 6.
- **Old leads** (migration `20261226010000_showroom_three_statuses`, data only, one transaction):
  - Advance paid: deleted, and taken off the salesman's day count, as deleting in the admin does (owner's request).
  - Hot → Follow-up, waiting for "Other" when no answer was stored.
  - Just browsing → Lost, "Just comparing" (a market reason, so it doesn't raise the fixable share).
  - Each converted lead gets a `ShowroomLeadEvent` with its old status and `by = 'system'`, so the conversion can be traced or undone.
- CI runs the migration on sample leads (`scripts/ci-check-three-statuses.mjs`) before every deploy, because CI's own database is empty when migrations run.
- "Still to win" now counts Follow-up only. The app shows the three statuses in one row.
**Consequences:** The deleted leads can only come back from the backup the deploy takes just before migrating (last 10 kept). Past visitor totals drop by the deleted customers, and past lost % rises by the Just browsing ones. A removed status still queued on a phone, or sent from an app page opened before the deploy, is refused (400) and the app asks to log it again: salesmen should close and reopen the app.

### ADR-151 — Sold asks no amount or advance
**Date:** 2026-12-26 · **Status:** Accepted (supersedes ADR-145 and ADR-148; amends ADR-146, ADR-147, ADR-150)
**Context:** The owner wants the Sold form to keep only the customer's name and mobile number, without money fields.
**Decision:** The amount and advance are removed from the app, the admin form, the API, the day list, the insights (৳ totals per period, day and salesman) and the CSV. The products bought stay: they are a separate question and feed the product insights. `LEAD_OPTIONS_VERSION` → 7. A `soldPrice` or `advanceAmount` sent by an app page opened earlier is ignored, so that lead still saves.
**Consequences:** No migration. Amounts and advances already saved stay in the database (`amount`, `details.advance`) but are shown nowhere, and are cleared if that lead is edited.

### ADR-152 — The showroom CSV is a report
**Date:** 2026-12-26 · **Status:** Accepted (amends ADR-112)
**Context:** The owner shows the export to others and wants it to look professional, not like a data dump.
**Decision:** `src/lib/showroom-report.ts` builds the file: business name, title, period and time made, a summary (customers, then Sold, Follow-up and Lost with counts and %), then a numbered table. Dates read "26 Dec 2026", times are 12-hour, mobiles are written 01712-345678 so spreadsheets keep the first 0, "Logged by" says Phone app or Admin. File name `artifex-showroom-report-<from>-to-<to>.csv`.
**Consequences:** The table no longer starts on the first line, so a program importing the file must skip the heading rows. A CSV can't carry colours, bold text or column widths; that needs an Excel or PDF export.

### ADR-153 — Saved lead amounts and advances are deleted
**Date:** 2026-12-26 · **Status:** Accepted (completes ADR-151)
**Context:** ADR-151 stopped asking the amount and advance but left the saved ones in the database. The owner doesn't need them and wants the database to match the app.
**Decision:** Migration `20261226020000_showroom_drop_amounts` drops `ShowroomLead.amount` and removes `advance` and the ADR-112 `sold.amount` from `details`. The leads and everything else on them stay. CI checks it on sample leads with the ADR-150 migration.
**Consequences:** The values can only come back from a database backup taken before the deploy. The previous release writes the dropped column, so for the seconds between migration and release (or after a rollback to it) saving a lead fails with a server error; the app keeps the lead on the phone and sends it later.

### ADR-154 — Optional Amount and Advance added back to Sold leads
**Date:** 2026-12-28 · **Status:** Accepted (supersedes ADR-151 and ADR-153)
**Context:** The owner wants salesmen to record the optional sale amount and advance paid on Sold leads again, and to see them in the showroom dashboard and CSV report, without altering any other lead status or workflow.
**Decision:**
- **Database:** additive, idempotent migration `20261228010000_showroom_lead_amounts` adds two nullable whole-Taka columns `ShowroomLead.amount` (`INTEGER NULL`) and `ShowroomLead.advance` (`INTEGER NULL`). Dedicated columns keep aggregations simple and leave `details` JSON and existing rows untouched (`NULL`).
- **Validation & API:** `src/lib/showroom-leads.ts` restores optional `soldPrice` and `advanceAmount` (whole Taka, `1–50,000,000`, formatting characters stripped via `normalizePrice`) for Sold leads only; non-Sold statuses store `null`. When `soldPrice` is entered, `advanceAmount` cannot exceed it; when `soldPrice` is omitted, any valid advance is accepted. `LEAD_OPTIONS_VERSION` → 8.
- **UI & report:** `/lead` and the admin lead form show Amount ৳ and Advance ৳ side by side under Customer (with `Banknote` and `HandCoins` icons). The showroom Day panel shows them per Sold row and in the day total; Customer insights shows Sold & Advance totals in the Sold card and per salesman in the Salesmen table; the CSV report adds `Total Amount (Tk)` and `Total Advance (Tk)` summary rows and `Amount (Tk)` / `Advance (Tk)` columns.
**Consequences:** Existing leads stay `NULL` and continue counting as sales without contributing to Taka totals. Older queued offline leads without the new optional fields still validate cleanly. `scripts/ci-check-three-statuses.mjs` checks the historical migrations first and then restores and verifies the new migration so CI ends on the final schema.
