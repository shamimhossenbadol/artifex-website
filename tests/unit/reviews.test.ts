// Customer reviews (ADR-104): form rules, bot checks, rating maths, and the moderated submit path.
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  adminReviewQuerySchema,
  looksAutomated,
  reviewAdminSchema,
  reviewListQuerySchema,
  reviewSubmitSchema,
  reviewerInitials,
  summarizeRatings,
} from "@/lib/reviews";
import { productJsonLd } from "@/lib/seo";

const repo = vi.hoisted(() => ({
  countReviewsFromIpSince: vi.fn(),
  countCustomerReviewsSince: vi.fn(),
  findPublishedProductId: vi.fn(),
  insertReview: vi.fn(),
  countFeaturedReviews: vi.fn(),
}));
vi.mock("next/cache", () => ({ cacheTag: () => undefined, cacheLife: () => undefined }));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/lib/env", () => ({ serverEnv: () => ({ AUTH_SECRET: "x".repeat(40) }) }));
vi.mock("@/server/repositories/review.repo", () => repo);

const { submitReview, reviewIpHash } = await import("@/server/services/review.service");
const { createAdminReview } = await import("@/server/services/review-admin.service");

const VALID = {
  name: "  Rahim   Uddin ",
  productId: "",
  rating: "5",
  message: "  Beautiful sofa, great finish.  ",
  website: "",
  elapsed: "8000",
};

describe("review form", () => {
  it("cleans the name and message and treats a blank product as a general review", () => {
    const r = reviewSubmitSchema.parse(VALID);
    expect(r).toMatchObject({
      name: "Rahim Uddin",
      productId: null,
      rating: 5,
      message: "Beautiful sofa, great finish.",
      elapsed: 8000,
    });
    expect(reviewSubmitSchema.parse({ ...VALID, productId: "42" }).productId).toBe(42);
  });

  it("refuses a missing rating, a short message and a made-up product", () => {
    const paths = (body: object) => {
      const r = reviewSubmitSchema.safeParse({ ...VALID, ...body });
      return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
    };
    expect(paths({ rating: "" })).toContain("rating");
    expect(paths({ rating: "6" })).toContain("rating");
    expect(paths({ message: "ok" })).toContain("message");
    expect(paths({ name: "A" })).toContain("name");
    expect(paths({ productId: "1; drop" })).toContain("productId");
  });

  it("spots bots: a filled honeypot, or sent faster than a person could", () => {
    expect(looksAutomated({ website: "", elapsed: 8000 })).toBe(false);
    expect(looksAutomated({ website: "http://spam", elapsed: 8000 })).toBe(true);
    expect(looksAutomated({ website: "", elapsed: 900 })).toBe(true);
    expect(looksAutomated({ website: "" })).toBe(true);
  });

  it("admin form: checkbox, status and a valid date", () => {
    const base = { name: "Nadia", rating: "4", message: "Lovely bed frame.", status: "APPROVED" };
    expect(reviewAdminSchema.parse({ ...base, isFeatured: "on" }).isFeatured).toBe(true);
    expect(reviewAdminSchema.parse(base).isFeatured).toBe(false);
    expect(reviewAdminSchema.safeParse({ ...base, status: "LIVE" }).success).toBe(false);
    expect(reviewAdminSchema.safeParse({ ...base, reviewDate: "2026-13-40" }).success).toBe(false);
    expect(reviewAdminSchema.parse({ ...base, reviewDate: "2026-11-20" }).reviewDate).toBe(
      "2026-11-20",
    );
  });

  it("list queries fall back safely", () => {
    expect(reviewListQuerySchema.parse({ page: "x", product: "Bad Slug!" })).toEqual({
      page: 1,
      product: undefined,
    });
    expect(reviewListQuerySchema.parse({ page: "2", product: "oslo-sofa" })).toEqual({
      page: 2,
      product: "oslo-sofa",
    });
    expect(adminReviewQuerySchema.parse({ status: "pending" }).status).toBe("pending");
    expect(adminReviewQuerySchema.parse({ status: "nope" }).status).toBeUndefined();
  });
});

describe("rating maths", () => {
  it("averages to one decimal and fills the 5→1 distribution", () => {
    expect(
      summarizeRatings([
        { rating: 5, count: 3 },
        { rating: 4, count: 1 },
        { rating: 9, count: 4 },
      ]),
    ).toEqual({ count: 4, average: 4.8, distribution: [3, 1, 0, 0, 0] });
    expect(summarizeRatings([])).toEqual({ count: 0, average: 0, distribution: [0, 0, 0, 0, 0] });
  });

  it("initials for the avatar", () => {
    expect(reviewerInitials("rahim uddin khan")).toBe("RK");
    expect(reviewerInitials("Nadia")).toBe("N");
    expect(reviewerInitials("  ")).toBe("?");
  });

  it("product JSON-LD carries the rating only when there are reviews", () => {
    const base = {
      title: "Oslo sofa",
      description: "A sofa",
      path: "/products/oslo-sofa",
      sku: null,
      categoryName: "Sofas",
      regularPrice: 50000,
      discountPrice: null,
      isMadeToOrder: false,
      imagePaths: [],
    };
    expect(productJsonLd(base)).not.toHaveProperty("aggregateRating");
    const ld = productJsonLd({
      ...base,
      reviews: {
        average: 4.5,
        count: 2,
        items: [{ name: "Nadia", rating: 5, message: "Great", isoDate: "2026-11-20" }],
      },
    });
    expect(ld.aggregateRating).toMatchObject({ ratingValue: 4.5, reviewCount: 2 });
    expect(ld.review).toEqual([
      expect.objectContaining({ datePublished: "2026-11-20", reviewBody: "Great" }),
    ]);
  });
});

describe("submitReview", () => {
  const NOW = new Date("2026-12-03T04:00:00Z");
  const input = reviewSubmitSchema.parse({ ...VALID, productId: "7" });

  beforeEach(() => {
    vi.clearAllMocks();
    repo.countReviewsFromIpSince.mockResolvedValue(0);
    repo.countCustomerReviewsSince.mockResolvedValue(0);
    repo.findPublishedProductId.mockResolvedValue(7);
    repo.insertReview.mockResolvedValue({ id: 1, slug: "oslo-sofa" });
  });

  it("stores the review as PENDING with a hashed visitor key, never the IP", async () => {
    await expect(submitReview(input, "203.0.113.9", NOW)).resolves.toEqual({ ok: true });
    const saved = repo.insertReview.mock.calls[0]?.[0];
    expect(saved).toMatchObject({
      name: "Rahim Uddin",
      productId: 7,
      rating: 5,
      status: "PENDING",
      isFeatured: false,
      source: "customer",
      approvedAt: null,
    });
    expect(saved.ipHash).toBe(reviewIpHash("203.0.113.9", NOW, "x".repeat(40)));
    expect(JSON.stringify(saved)).not.toContain("203.0.113.9");
  });

  it("drops bots silently with the same thank-you", async () => {
    const bot = { ...input, website: "spam" };
    await expect(submitReview(bot, "1.1.1.1", NOW)).resolves.toEqual({ ok: true });
    expect(repo.insertReview).not.toHaveBeenCalled();
  });

  it("limits each visitor and the whole day", async () => {
    repo.countReviewsFromIpSince.mockResolvedValue(3);
    expect((await submitReview(input, "1.1.1.1", NOW)).ok).toBe(false);
    repo.countReviewsFromIpSince.mockResolvedValue(0);
    repo.countCustomerReviewsSince.mockResolvedValue(100);
    expect((await submitReview(input, "1.1.1.1", NOW)).ok).toBe(false);
    expect(repo.insertReview).not.toHaveBeenCalled();
  });

  it("keeps the review but drops a product that isn't live", async () => {
    repo.findPublishedProductId.mockResolvedValue(null);
    await submitReview(input, "1.1.1.1", NOW);
    expect(repo.insertReview.mock.calls[0]?.[0].productId).toBeNull();
  });
});

describe("createAdminReview", () => {
  const input = reviewAdminSchema.parse({
    name: "Nadia",
    productId: "7",
    rating: "5",
    message: "Lovely bed frame.",
    status: "APPROVED",
    isFeatured: "on",
  });

  beforeEach(() => {
    vi.clearAllMocks();
    repo.countFeaturedReviews.mockResolvedValue(0);
    repo.insertReview.mockResolvedValue({ id: 9, slug: "oslo-sofa" });
  });

  it("returns the product slug so its page is refreshed", async () => {
    await expect(createAdminReview(input)).resolves.toEqual({
      ok: true,
      id: 9,
      slugs: ["oslo-sofa"],
    });
    expect(repo.insertReview.mock.calls[0]?.[0]).toMatchObject({
      source: "admin",
      status: "APPROVED",
      isFeatured: true,
    });
  });

  it("refuses to feature a pending review or more than 12", async () => {
    expect((await createAdminReview({ ...input, status: "PENDING" })).ok).toBe(false);
    repo.countFeaturedReviews.mockResolvedValue(12);
    const r = await createAdminReview(input);
    expect(r).toMatchObject({ ok: false, field: "isFeatured" });
    expect(repo.insertReview).not.toHaveBeenCalled();
  });
});
