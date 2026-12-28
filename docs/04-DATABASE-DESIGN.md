# 04 — Database Design

MySQL 8 or MariaDB 10.6+ (whichever cPanel provides). Accessed via **Prisma ORM** with the **MariaDB/MySQL JS driver adapter** (no Rust query engine binary; see DECISIONS ADR-004). Charset: `utf8mb4`, collation `utf8mb4_unicode_ci` (supports Bangla text and emoji).

## 1. Entity overview

```
Category 1───* Product 1───* ProductImage
                     │ 1───* ProductSpec
BlogPost
HomeHero (singleton)   HomeHeroSlide *   PromoBanner *
SiteSetting (singleton)
AdminUser   LoginAttempt
SiteEvent (first-party visit/click counts, ADR-040)
Invoice (saved invoices and quotations, ADR-094)
```

## 2. Conventions

- IDs: `Int @id @default(autoincrement())`. Simple and small; slugs are the public identifiers.
- Money: **`Int` in whole Taka (BDT)**. There are no paisa in furniture pricing, and integers avoid floating-point issues. Formatting is done in `lib/format.ts` → `৳ 45,500`.
- Timestamps: `createdAt @default(now())`, `updatedAt @updatedAt` on every content table.
- Publication: `status ContentStatus @default(DRAFT)`; public queries **always** filter `status = PUBLISHED`.
- Ordering: `sortOrder Int @default(0)` where admins arrange items manually.
- Deletes: hard delete with `onDelete: Cascade` for children (images, specs). Image objects are removed from Cloudflare R2 in the service layer after the DB delete succeeds (ADR-014).
- Image columns (`path`, `imagePath`, `coverImagePath`, `ogImagePath`) store the **R2 key base without the width suffix**, e.g. `products/2026/11/ab12cd34ef56`. They never store full URLs, so the media domain can change without a data migration.

## 3. Prisma schema (target)

```prisma
generator client {
  provider        = "prisma-client"        // Prisma 7 style; use "prisma-client-js" if on Prisma 6
  output          = "../src/generated/prisma"
  engineType      = "client"               // JS engine + driver adapter, no native binary
}

datasource db {
  provider = "mysql"
}

enum ContentStatus {
  DRAFT
  PUBLISHED
}

model Category {
  id              Int       @id @default(autoincrement())
  name            String    @db.VarChar(80)
  slug            String    @unique @db.VarChar(100)
  description     String?   @db.Text                // unused since ADR-140: not in the form, not shown or used for SEO (kept, not dropped)
  imagePath       String?   @db.VarChar(255)    // card/hero image (variant base path)
  showOnHome      Boolean   @default(true)
  isActive        Boolean   @default(true)
  sortOrder       Int       @default(0)
  seoTitle        String?   @db.VarChar(70)
  seoDescription  String?   @db.VarChar(170)
  products        Product[]
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  @@index([isActive, sortOrder])
}

model Product {
  id                Int            @id @default(autoincrement())
  title             String         @db.VarChar(150)
  slug              String         @unique @db.VarChar(170)
  categoryId        Int
  category          Category       @relation(fields: [categoryId], references: [id], onDelete: Restrict)
  shortDescription  String         @db.VarChar(300)    // the SEO description (meta + link previews); not shown on the page (ADR-060)
  description       String         @db.Text            // Markdown
  regularPrice      Int?                                // null => "Price on request"
  discountPrice     Int?                                // must be < regularPrice (validated)
  maxPrice          Int?                                // set => price range regularPrice–maxPrice, no discount (ADR-076)
  effectivePrice    Int?                                // denormalised: discountPrice ?? regularPrice (price sort, ADR-025)
  isMadeToOrder     Boolean        @default(false)
  isPopular         Boolean        @default(false)     // ranks search results and related products
  isNewArrival      Boolean        @default(false)     // explicit flag; fallback = newest by createdAt
  status            ContentStatus  @default(DRAFT)
  publishedAt       DateTime?
  keywords          String?        @db.VarChar(255)    // admin-entered synonyms: "couch, settee"
  searchText        String         @db.VarChar(1000)   // denormalised: title + category + keywords + spec values (lowercased; SKU, material, dimensions are spec rows, ADR-059)
  seoTitle          String?        @db.VarChar(70)
  images            ProductImage[]
  specs             ProductSpec[]
  createdAt         DateTime       @default(now())
  updatedAt         DateTime       @updatedAt

  @@index([status, categoryId, createdAt])
  @@index([status, isPopular, publishedAt])
  @@index([status, isNewArrival, createdAt])
  @@index([status, effectivePrice])
  @@index([searchText(length: 191)])
}

model ProductImage {
  id         Int      @id @default(autoincrement())
  productId  Int
  product    Product  @relation(fields: [productId], references: [id], onDelete: Cascade)
  path       String   @db.VarChar(255)   // R2 key base without width suffix, e.g. products/2026/11/ab12cd34ef56
  alt        String   @db.VarChar(160)
  width      Int                         // original (max variant) dimensions for aspect ratio
  height     Int
  isPrimary  Boolean  @default(false)    // the main photo (ADR-041); exactly one per product (service-enforced)
  sortOrder  Int      @default(0)
  createdAt  DateTime @default(now())

  @@index([productId, sortOrder])
}

model ProductSpec {
  id         Int     @id @default(autoincrement())
  productId  Int
  product    Product @relation(fields: [productId], references: [id], onDelete: Cascade)
  label      String  @db.VarChar(60)     // "Frame", "Seating capacity", "Warranty"
  value      String  @db.VarChar(255)
  sortOrder  Int     @default(0)

  @@index([productId])
}

model BlogPost {
  id              Int           @id @default(autoincrement())
  title           String        @db.VarChar(160)
  slug            String        @unique @db.VarChar(180)
  excerpt         String        @db.VarChar(300)
  content         String        @db.MediumText        // Markdown
  coverImagePath  String?       @db.VarChar(255)
  coverImageAlt   String?       @db.VarChar(160)
  authorName      String        @db.VarChar(80)
  tags            String?       @db.VarChar(255)      // comma-separated, used for related posts
  status          ContentStatus @default(DRAFT)
  publishedAt     DateTime?
  seoTitle        String?       @db.VarChar(70)
  seoDescription  String?       @db.VarChar(170)
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  @@index([status, publishedAt])
}

model HomeHero {                      // singleton, id = 1; image-only hero since ADR-130: `heading` (screen-reader h1) and the rest feed the no-photo fallback, not edited since ADR-141
  id            Int     @id @default(1)
  eyebrow       String? @db.VarChar(60)
  heading       String  @db.VarChar(120)
  subheading    String? @db.VarChar(240)
  ctaLabel      String  @db.VarChar(40)
  ctaHref       String  @db.VarChar(255)
  secondaryLabel String? @db.VarChar(40)
  secondaryHref  String? @db.VarChar(255)
  promoPosition  String  @default("bottom") @db.VarChar(20) // ADR-141: "after-hero" | "after-categories" | "bottom" (migration 20261213010000_promo_position)
  updatedAt     DateTime @updatedAt
}

model HomeHeroSlide {                 // hero background photos, max 5, manual slider (ADR-039)
  id          Int      @id @default(autoincrement())
  imagePath   String   @db.VarChar(255)
  imageAlt    String   @db.VarChar(160)
  sortOrder   Int      @default(0)
  createdAt   DateTime @default(now())

  @@index([sortOrder])
}

model PromoBanner {
  id          Int       @id @default(autoincrement())
  title       String    @db.VarChar(100)
  subtitle    String?   @db.VarChar(200)
  imagePath   String    @db.VarChar(255)
  imageAlt    String    @db.VarChar(160)
  linkHref    String?   @db.VarChar(255)
  linkLabel   String?   @db.VarChar(40)
  isActive    Boolean   @default(true)
  startsAt    DateTime?
  endsAt      DateTime?
  sortOrder   Int       @default(0)
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt

  @@index([isActive, sortOrder])
}

model SiteSetting {                   // singleton, id = 1
  id                    Int     @id @default(1)
  businessName          String  @db.VarChar(100)
  tagline               String? @db.VarChar(160)
  phone                 String  @db.VarChar(30)       // display format
  whatsappNumber        String  @db.VarChar(20)       // digits only, intl format: 8801XXXXXXXXX
  whatsappDefaultMessage String @db.VarChar(300)
  whatsappProductTemplate String @db.VarChar(300)     // "Hello {business}, I'm interested in {product}. {url}"
  email                 String? @db.VarChar(120)
  addressLine           String  @db.VarChar(255)
  city                  String  @db.VarChar(80)
  mapEmbedUrl           String? @db.VarChar(1000)     // Google Maps embed src (validated host)
  mapLinkUrl            String? @db.VarChar(500)      // "Get directions" link
  latitude              Float?
  longitude             Float?
  openingHours          Json                         // [{ days: "Sat–Thu", open: "10:00", close: "21:00" }, { days: "Fri", closed: true }]
  facebookUrl           String? @db.VarChar(255)
  instagramUrl          String? @db.VarChar(255)
  youtubeUrl            String? @db.VarChar(255)
  aboutShort            String? @db.Text             // footer/home brand intro
  aboutContent          String? @db.Text             // About page (Markdown)
  defaultSeoTitle       String  @db.VarChar(70)
  defaultSeoDescription String  @db.VarChar(170)
  ogImagePath           String? @db.VarChar(255)
  facebookPixelId       String? @db.VarChar(20)       // Meta Pixel ID, digits only (ADR-040)
  updatedAt             DateTime @updatedAt
}

model AdminUser {
  id                  Int       @id @default(autoincrement())
  email               String    @unique @db.VarChar(120)
  name                String    @db.VarChar(80)
  passwordHash        String    @db.VarChar(100)       // bcrypt
  mustChangePassword  Boolean   @default(true)
  sessionVersion      Int       @default(1)            // bump to invalidate all sessions
  lastLoginAt         DateTime?
  createdAt           DateTime  @default(now())
  updatedAt           DateTime  @updatedAt
}

model LoginAttempt {
  id         Int      @id @default(autoincrement())
  key        String   @db.VarChar(160)                // "ip:<ip>" or "email:<email>"
  success    Boolean
  createdAt  DateTime @default(now())

  @@index([key, createdAt])
}

model SiteEvent {                     // first-party, cookieless visit/click counts (ADR-040)
  id           Int      @id @default(autoincrement())
  type         String   @db.VarChar(20)               // "view" | "whatsapp" | "messenger" | "call"
  path         String   @db.VarChar(255)              // page path only, no query string
  visitorHash  String   @db.Char(16)                  // HMAC(day + IP + user agent): rotates daily
  createdAt    DateTime @default(now())

  @@index([createdAt])
  @@index([type, createdAt])
}
// Replaces the planned InquiryClick table. Rows older than 400 days are pruned while recording.

model Invoice {                       // saved invoices and quotations, reopened from the invoice maker (ADR-094)
  id            Int      @id @default(autoincrement())
  kind          String   @db.VarChar(10)               // "invoice" | "quotation"
  number        String?  @db.VarChar(6)                // optional, printed as 6 digits
  customerName  String   @db.VarChar(80)
  customerPhone String?  @db.VarChar(30)
  issuedOn      DateTime @db.Date                      // the date printed on the sheet (Dhaka day)
  subtotal      Decimal  @db.Decimal(12, 2)
  due           Decimal  @db.Decimal(12, 2)
  draft         Json                                   // the whole form, validated on save and load
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  @@index([kind, createdAt])
  @@index([updatedAt])
}
// Migration 20261202000000_saved_invoices. The listing columns are copied from `draft` on every save.
```

> Implemented with Prisma 7.10 (ADR-018): the live schema is `prisma/schema.prisma`, the connection URL lives in `prisma.config.ts`, and `engineType` is no longer needed because Prisma 7 is Rust-free by default. The first migration is `prisma/migrations/20261112000000_init`.

- `Product.isMadeToOrder` is no longer used (ADR-106): kept for history, always written false.

### Phase 10 additions (ADR-102 to ADR-105)
- `Product.youtubeVideoId CHAR(11) NULL`: the YouTube video ID only (ADR-102).
- `Product.showSalesCount BOOLEAN DEFAULT false` and `Product.salesCount INT DEFAULT 0` (ADR-129, migration `20261211010000_product_sales_count`): the admin-entered sales card on the product page ("Chosen by N homes and counting", all-time, ADR-134), shown only when `showSalesCount` is on and `salesCount > 0`. The count is typed by the admin (0–99,999), not computed from leads or orders. Since ADR-132 the first admin panel visit of each Dhaka day adds 1 to up to 5 random published products with the card on; `SiteSetting.salesBumpedOn CHAR(10) NULL` ("YYYY-MM-DD", migration `20261211020000_daily_sales_bump`) records the day and is claimed with a conditional update so it runs once a day. `SiteSetting.salesBumpEnabled BOOLEAN NOT NULL DEFAULT true` (ADR-137, migration `20261212010000_sales_bump_switch`) is the admin switch: while false the bump never runs (checked before and inside the claim). `SiteSetting.showroomPinHash VARCHAR(100) NULL` and `showroomPinVersion INT DEFAULT 1` (ADR-143, migration `20261213020000_showroom_pin`): the bcrypt Showroom PIN and the version that invalidates unlock cookies when it changes.
- `Product.hasPriceOptions BOOLEAN DEFAULT false` + table `ProductPriceOption` (id, productId → Product cascade, label VARCHAR(40), price INT, discountPrice INT NULL, sortOrder; index productId+sortOrder). With options, the product's regularPrice/discountPrice/effectivePrice are the cheapest option's (ADR-103).
- Table `ShowroomVisit` (id, day DATE, salesman VARCHAR(60), salesmanKey VARCHAR(60) lower-cased, visitors INT, source "app" | "admin", createdAt, updatedAt; unique day+salesmanKey; index day). One row per salesman per Dhaka day; re-sending updates it (ADR-105). Leads add their head count to it and it never drops below that (ADR-112).
- Table `ShowroomLead` (ADR-112): id, clientId VARCHAR(36) unique (app UUID, idempotent retries), day DATE, salesman/salesmanKey VARCHAR(60), visitors INT, name VARCHAR(80)?, phone VARCHAR(11)? (01XXXXXXXXX), interests JSON, productId → Product (SET NULL), productName VARCHAR(150)?, status VARCHAR(12) (sold, follow_up, lost since ADR-150), amount INT? (optional Sold sale amount, Taka; ADR-154), advance INT? (optional Sold advance paid, Taka; ADR-154), lostReason VARCHAR(20)?, followUpAt DATE?, source/budget VARCHAR(12)?, details JSON (status block, furniture and curtain fields), note VARCHAR(500)?, createdBy "app" | "admin", createdAt, updatedAt. Indexes: day; salesmanKey+day; status+followUpAt; productId. Option values: `src/lib/showroom-leads.ts`.
- Table `ShowroomLeadEvent` (ADR-112): id, leadId → ShowroomLead (CASCADE), fromStatus?, toStatus, by, at. Status history. Migration `20261226010000_showroom_three_statuses` (ADR-150, data only) deleted the Advance paid leads, turned Hot into Follow-up and Just browsing into Lost, and logged each conversion here with `by = 'system'`.
- Table `ShowroomSalesman` (ADR-116): id, name VARCHAR(60), nameKey VARCHAR(60) unique (normalizeSalesman key), active, createdAt. Salesmen whose phones may log customers; removing one sets active = false and deletes their phones.
- Table `ShowroomDevice` (ADR-116): id, salesmanId → ShowroomSalesman (CASCADE), codeHash CHAR(64)? unique (pending one-time code, SHA-256), codeExpiresAt?, tokenHash CHAR(64)? unique (the phone's token, SHA-256), label VARCHAR(60)?, createdAt, pairedAt?, lastUsedAt?. A row is a pending code until used, then a connected phone.
- Table `ShowroomPairFailure` (ADR-116): id, at (indexed). One row per wrong connect code, for the 10-per-15-minutes limit; rows older than a day are cleared.
- Since ADR-116 a `ShowroomLead` is one customer (visitors = 1): salesman, status, interests (came for), lostReason, details `{ waitingFor }`. The ADR-112 product and date columns are unused and cleared when a lead is edited. Since ADR-144 `name` and `phone` hold the customer of a Sold lead (null for other statuses). Amounts and advances were deleted by migration `20261226020000_showroom_drop_amounts` (ADR-153) and restored as dedicated nullable `amount` and `advance` columns by migration `20261228010000_showroom_lead_amounts` (ADR-154). A Sold lead's `interests` are the products bought.
- Enum `ReviewStatus` (PENDING, APPROVED, REJECTED) + table `Review` (id, name VARCHAR(60), productId → Product SetNull NULL, rating TINYINT 1–5, message VARCHAR(1000), status, isFeatured, source "customer" | "admin", ipHash CHAR(16) NULL (daily-rotating HMAC, never the IP), approvedAt NULL, createdAt = the date shown, updatedAt; indexes status+approvedAt, status+isFeatured, productId+status, ipHash+createdAt, createdAt). Customer reviews start PENDING; only APPROVED ones are public; only approved ones can be featured (max 12) (ADR-104).
- Table `ReviewInvite` (ADR-125): id, tokenHash CHAR(64) unique (SHA-256 of the one-time link token), salesman VARCHAR(60), deviceId → ShowroomDevice (SET NULL), createdAt, expiresAt (7 days), usedAt?, reviewId → Review unique (SET NULL). Index deviceId+createdAt (40 links per phone per day).
- Table `ReviewCoupon` (ADR-125): id, code VARCHAR(16) unique ("AFX-XXXX-XXXX"), percent TINYINT 1–10 (hidden until revealed), inviteId → ReviewInvite unique (CASCADE), createdAt (indexed), revealedAt? (set once: the coupon is used). `SiteSetting.reviewCouponsEnabled` BOOLEAN default true. `Review.source` may also be "invite".

## 4. Business rules enforced in services

- Price type (ADR-076): **fixed** (`regularPrice`, optional `discountPrice`), **range** (`regularPrice` = lowest, `maxPrice` = highest, strictly greater; `discountPrice` null) or **no price** (all null). The service stores only the fields of the chosen type, so `maxPrice` is null unless it is a range.
- `discountPrice` is only allowed when `regularPrice` is set, and it must be strictly less than it. The discount percentage shown is `round((1 - discount/regular) * 100)`.
- Exactly one `isPrimary` image per product. If it's deleted, the next image by `sortOrder` becomes primary. A product can't be published without at least one image.
- `searchText` is recomputed on every product create/update and on category rename (batch update).
- `effectivePrice` (= valid `discountPrice` ?? `regularPrice`) is recomputed on every product create/update (`src/lib/search-text.ts`, ADR-025).
- `publishedAt` is set the first time the status becomes `PUBLISHED`.
- A category can't be deleted while it has products (`onDelete: Restrict`); the admin is told to move the products first.
- `LoginAttempt` rows older than 30 days are pruned opportunistically during login (no cron).
- Saved invoices (ADR-094): the `draft` JSON is checked with `invoiceDraftSchema` (`src/lib/validation/invoice.ts`) and `invoiceProblems()` on save, and checked again when reopened. The header counts use `kind = "invoice"` and `createdAt` in Dhaka calendar months (this and last month). Reopening looks up the latest row by `number`, else by `customerName`/`customerPhone` containing the search (ADR-096). Rows with `updatedAt` older than 60 days are deleted on each save and reopen (no cron).
- Slugs: auto-generated from the title (`slugify`, lowercase ASCII, hyphens) and editable; uniqueness is checked with a `-2`, `-3` suffix.

## 5. Key queries & indexes

| Query | Index used |
|---|---|
| Category page: published products in category, newest first, paginated | `[status, categoryId, createdAt]` |
| Home "New arrivals" / popular ordering | `[status, isNewArrival, createdAt]`, `[status, isPopular, publishedAt]` |
| Sort by price | `[status, effectivePrice]` (nulls last, ADR-025) |
| Search `searchText LIKE %term%` | Prefix index helps little for leading wildcards. This is acceptable below ~2,000 products (see ADR-007); upgrade to FULLTEXT if the catalogue grows. |
| Product detail by slug | `slug` unique |

Use `select` to fetch only needed columns for cards (`id, title, slug, regularPrice, discountPrice, primary image`). Never `include` full relations on listing pages.

## 6. Migrations & seeding

- Dev: `prisma migrate dev`. Production: `prisma migrate deploy` (see 10 §5).
- `prisma/seed.ts` is idempotent (upserts) and creates:
  - the 7 categories,
  - the `SiteSetting` row with placeholders,
  - the `HomeHero` row,
  - the **predefined admin** from `ADMIN_EMAIL` / `ADMIN_INITIAL_PASSWORD` with `mustChangePassword = true` (only if no admin exists, so it never overwrites a changed password),
  - optional demo products/posts when `SEED_DEMO=true`.
