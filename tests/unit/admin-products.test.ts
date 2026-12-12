import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultSpecRowsFor, defaultSpecsFor, isUntouchedSpecValue } from "@/lib/spec-presets";
import { adminProductQuerySchema, productSchema } from "@/lib/validation/product";

const repo = vi.hoisted(() => ({
  countProductImages: vi.fn(),
  findAdminProducts: vi.fn(),
  findCategoryName: vi.fn(),
  findCategoryOptions: vi.fn(),
  findImageIds: vi.fn(),
  findProductForEdit: vi.fn(),
  findProductIdBySlug: vi.fn(),
  findProductImage: vi.fn(),
  findProductStatus: vi.fn(),
  insertProduct: vi.fn(),
  insertProductImage: vi.fn(),
  makeImagePrimary: vi.fn(),
  removeProduct: vi.fn(),
  removeProductImage: vi.fn(),
  reorderImages: vi.fn(),
  touchProduct: vi.fn(),
  updateImageAlt: vi.fn(),
  writeProduct: vi.fn(),
  writeProductStatus: vi.fn(),
}));
const media = vi.hoisted(() => ({ storeImage: vi.fn(), discardImage: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/server/repositories/product-admin.repo", () => repo);
vi.mock("@/server/services/media.service", () => media);

const service = await import("@/server/services/product-admin.service");

const FORM = {
  title: "Oslo 3-Seater Sofa",
  slug: "",
  categoryId: "1",
  shortDescription: "A deep, comfortable sofa.",
  description: "",
  regularPrice: "45,500",
  discountPrice: "",
  specs: "[]",
  keywords: "",
  status: "DRAFT",
  seoTitle: "",
};

const parse = (over: Record<string, string> = {}) => productSchema.safeParse({ ...FORM, ...over });
const input = (over: Record<string, string> = {}) => {
  const r = parse(over);
  if (!r.success) throw new Error(JSON.stringify(r.error.issues));
  return r.data;
};
const errorPaths = (over: Record<string, string>) => {
  const r = parse(over);
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
};

const editRow = (over: Record<string, unknown> = {}) => ({
  id: 7,
  title: "Oslo 3-Seater Sofa",
  slug: "oslo-3-seater-sofa",
  categoryId: 1,
  shortDescription: "A deep sofa.",
  description: "",
  regularPrice: 45500,
  discountPrice: null,
  maxPrice: null,
  isMadeToOrder: false,
  isPopular: true,
  isNewArrival: false,
  status: "PUBLISHED",
  publishedAt: new Date("2026-11-01T00:00:00Z"),
  keywords: null,
  seoTitle: null,
  youtubeVideoId: null,
  updatedAt: new Date(),
  category: { slug: "sofas", isActive: true },
  images: [],
  specs: [{ label: "Frame", value: "Oak" }],
  ...over,
});

describe("productSchema", () => {
  it("derives the slug, parses prices and reads checkboxes", () => {
    const data = input({ isPopular: "on" });
    expect(data.slug).toBe("oslo-3-seater-sofa");
    expect(data.regularPrice).toBe(45500);
    expect(data.discountPrice).toBeNull();
    expect(data.isPopular).toBe(true);
    expect(data.isNewArrival).toBe(false);
    expect(data.categoryId).toBe(1);
  });

  it("allows Price on request", () => {
    expect(input({ regularPrice: "" }).regularPrice).toBeNull();
    const quote = input({ priceType: "quote", discountPrice: "100" });
    expect(quote.regularPrice).toBeNull();
    expect(quote.discountPrice).toBeNull();
    expect(quote.maxPrice).toBeNull();
  });

  it("parses a price range and drops the discount (ADR-076)", () => {
    const data = input({
      priceType: "range",
      regularPrice: "40,000",
      maxPrice: "60000",
      discountPrice: "1",
    });
    expect(data.regularPrice).toBe(40000);
    expect(data.maxPrice).toBe(60000);
    expect(data.discountPrice).toBeNull();
    // A fixed price never keeps a max price.
    expect(input({ maxPrice: "60000" }).maxPrice).toBeNull();
  });

  it("accepts a form that only sends the fields of the chosen price type", () => {
    // Object.fromEntries(formData) has no key for inputs that were not rendered.
    const without = (...keys: string[]) =>
      Object.fromEntries(Object.entries(FORM).filter(([k]) => !keys.includes(k)));
    const range = productSchema.safeParse({
      ...without("discountPrice"),
      priceType: "range",
      maxPrice: "60000",
    });
    expect(range.success && range.data.maxPrice).toBe(60000);
    const quote = productSchema.safeParse({
      ...without("regularPrice", "discountPrice"),
      priceType: "quote",
    });
    expect(quote.success && quote.data.regularPrice).toBeNull();
  });

  it("requires both ends of a range, high above low", () => {
    expect(errorPaths({ priceType: "range", regularPrice: "", maxPrice: "60000" })).toContain(
      "regularPrice",
    );
    expect(errorPaths({ priceType: "range", maxPrice: "" })).toContain("maxPrice");
    expect(errorPaths({ priceType: "range", regularPrice: "60000", maxPrice: "40000" })).toContain(
      "maxPrice",
    );
    expect(errorPaths({ priceType: "other" })).toContain("priceType");
  });

  it("rejects bad prices", () => {
    expect(errorPaths({ regularPrice: "12.50" })).toContain("regularPrice");
    expect(errorPaths({ discountPrice: "50000" })).toContain("discountPrice");
    expect(errorPaths({ regularPrice: "", discountPrice: "100" })).toContain("discountPrice");
  });

  it("requires a category, title and short description", () => {
    expect(errorPaths({ categoryId: "" })).toContain("categoryId");
    expect(errorPaths({ title: " " })).toContain("title");
    expect(errorPaths({ shortDescription: "" })).toContain("shortDescription");
    expect(errorPaths({ shortDescription: "x".repeat(301) })).toContain("shortDescription");
  });

  it("parses specs with per-row errors", () => {
    const data = input({
      specs: JSON.stringify([{ label: "Frame", value: "Mahogany" }]),
    });
    expect(data.specs).toEqual([{ label: "Frame", value: "Mahogany" }]);
    expect(errorPaths({ specs: JSON.stringify([{ label: "", value: "" }]) })).toEqual(
      expect.arrayContaining(["specs.0.label", "specs.0.value"]),
    );
    expect(errorPaths({ specs: "not json" })).toContain("specs");
  });

  it("only accepts the two statuses", () => {
    expect(errorPaths({ status: "ARCHIVED" })).toContain("status");
  });

  it("reads the sales activity card (ADR-129)", () => {
    const off = input();
    expect(off.showSalesCount).toBe(false);
    expect(off.salesCount).toBe(0);
    const on = input({ showSalesCount: "on", salesCount: " 1,230 " });
    expect(on.showSalesCount).toBe(true);
    expect(on.salesCount).toBe(1230);
    // A count may be kept while the card is off.
    expect(input({ salesCount: "30" }).salesCount).toBe(30);
    expect(errorPaths({ showSalesCount: "on", salesCount: "" })).toContain("salesCount");
    expect(errorPaths({ showSalesCount: "on", salesCount: "0" })).toContain("salesCount");
    expect(errorPaths({ salesCount: "2.5" })).toContain("salesCount");
    expect(errorPaths({ salesCount: "-3" })).toContain("salesCount");
    expect(errorPaths({ salesCount: "100000" })).toContain("salesCount");
  });
});

describe("adminProductQuerySchema", () => {
  it("falls back on invalid values", () => {
    expect(
      adminProductQuerySchema.parse({
        q: "  sofa ",
        status: "nope",
        flag: "no-images",
        sort: "x",
        page: "-2",
        category: "../x",
      }),
    ).toEqual({
      q: "sofa",
      status: undefined,
      flag: "no-images",
      sort: undefined,
      page: 1,
      category: undefined,
    });
  });
});

describe("defaultSpecsFor", () => {
  it("gives dining tables twelve default rows (ADR-059)", () => {
    const dining = defaultSpecsFor("dining-tables");
    expect(dining).toHaveLength(12);
    expect(dining[0]).toBe("Product Name");
    expect(dining).toContain("Number of Chairs");
  });

  it("gives sofas eleven default rows (ADR-075)", () => {
    expect(defaultSpecsFor("sofas")).toEqual([
      "Product Type",
      "Frame Material",
      "Upholstery",
      "Foam",
      "Legs",
      "Seating Configuration",
      "Seater Dimensions",
      "1 Seater Dimensions",
      "Sofa Width",
      "Pillow Filling",
      "Pillow Quantity",
    ]);
  });

  it("prefills the usual sofa values (ADR-100)", () => {
    const rows = defaultSpecRowsFor("sofas");
    expect(rows).toHaveLength(11);
    const value = (label: string) => rows.find((r) => r.label === label)?.value;
    expect(value("Frame Material")).toBe("Gorjon Wood and Board");
    expect(value("Upholstery")).toBe("Premium Artificial Leather");
    expect(value("Foam")).toBe("Super Soft Foam");
    expect(value("Legs")).toBe("Imported Legs");
    expect(value("Pillow Filling")).toBe("Fiber Cotton Pillow");
    expect(value("Product Type")).toBe("");
    expect(defaultSpecRowsFor("dining-tables").every((r) => r.value === "")).toBe(true);
  });

  it("treats empty and preset values as untouched", () => {
    expect(isUntouchedSpecValue("Foam", "")).toBe(true);
    expect(isUntouchedSpecValue("Foam", "Super Soft Foam")).toBe(true);
    expect(isUntouchedSpecValue("Foam", "High density foam")).toBe(false);
    expect(isUntouchedSpecValue("Product Type", "Sofa")).toBe(false);
  });

  it("starts beds with five filled-in rows (ADR-136)", () => {
    expect(defaultSpecRowsFor("beds")).toEqual([
      { label: "Product Type", value: "Master Size Bed" },
      { label: "Frame Material", value: "Mahogany Wood & Garjan Board" },
      { label: "Upholstery", value: "Artificial Leather" },
      { label: "Bed Size", value: "6 × 7 Feet" },
      { label: "Lighting", value: "Integrated Neon Light" },
    ]);
    expect(isUntouchedSpecValue("Bed Size", "6 × 7 Feet")).toBe(true);
    expect(isUntouchedSpecValue("Bed Size", "5 × 7 Feet")).toBe(false);
  });

  it("gives other categories no default rows", () => {
    expect(defaultSpecsFor("chairs")).toEqual([]);
    expect(defaultSpecsFor(null)).toEqual([]);
  });
});

describe("product admin service", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    repo.findCategoryName.mockResolvedValue("Sofas");
    repo.findProductIdBySlug.mockResolvedValue(null);
    repo.insertProduct.mockResolvedValue(42);
  });

  it("creates a product with search text and effective price", async () => {
    const result = await service.createProduct(
      input({ discountPrice: "40000", keywords: "couch", status: "PUBLISHED" }),
    );
    expect(result).toEqual({ ok: true, data: { id: 42, slug: "oslo-3-seater-sofa" } });
    const [data] = repo.insertProduct.mock.calls[0]!;
    expect(data).toMatchObject({
      effectivePrice: 40000,
      searchText: "oslo 3-seater sofa sofas couch",
      status: "PUBLISHED",
    });
    expect(data.publishedAt).toBeInstanceOf(Date);
  });

  it("drafts have no publish date", async () => {
    await service.createProduct(input());
    expect(repo.insertProduct.mock.calls[0]![0].publishedAt).toBeNull();
  });

  it("rejects a taken slug and an unknown category", async () => {
    repo.findProductIdBySlug.mockResolvedValue(3);
    expect(await service.createProduct(input())).toMatchObject({ ok: false, field: "slug" });
    repo.findProductIdBySlug.mockResolvedValue(null);
    repo.findCategoryName.mockResolvedValue(null);
    expect(await service.createProduct(input())).toMatchObject({ ok: false, field: "categoryId" });
  });

  it("maps a unique-constraint race on the slug", async () => {
    repo.insertProduct.mockRejectedValue(
      Object.assign(new Error("dup"), { code: "P2002", meta: { target: ["slug"] } }),
    );
    expect(await service.createProduct(input())).toMatchObject({ field: "slug" });
  });

  it("searches specification values (ADR-059)", async () => {
    await service.createProduct(
      input({ specs: JSON.stringify([{ label: "Material", value: "Solid Mahogany" }]) }),
    );
    const [data] = repo.insertProduct.mock.calls[0]!;
    expect(data.searchText).toContain("solid mahogany");
    expect(data.searchText).not.toContain("material");
  });

  it("keeps the first publish date and its own slug on update", async () => {
    const publishedAt = new Date("2026-11-01T00:00:00Z");
    repo.findProductForEdit.mockResolvedValue(editRow({ publishedAt }));
    repo.findProductIdBySlug.mockResolvedValue(7);
    const result = await service.updateProduct(
      7,
      input({ slug: "oslo-sofa", status: "PUBLISHED" }),
    );
    expect(result).toEqual({
      ok: true,
      data: { oldSlug: "oslo-3-seater-sofa", newSlug: "oslo-sofa" },
    });
    expect(repo.writeProduct.mock.calls[0]![1].publishedAt).toBe(publishedAt);
  });

  it("duplicates as a draft without images, with a free slug", async () => {
    repo.findProductForEdit.mockResolvedValue(editRow());
    repo.findProductIdBySlug.mockImplementation(async (slug: string) =>
      slug === "oslo-3-seater-sofa-copy" ? 99 : null,
    );
    expect(await service.duplicateProduct(7)).toEqual({ ok: true, data: { id: 42 } });
    const [data] = repo.insertProduct.mock.calls[0]!;
    expect(data).toMatchObject({
      slug: "oslo-3-seater-sofa-copy-2",
      title: "Oslo 3-Seater Sofa (copy)",
      status: "DRAFT",
      publishedAt: null,
      isPopular: true,
    });
    expect(repo.insertProductImage).not.toHaveBeenCalled();
  });

  it("deletes a product, then its photos (cleanup errors don't fail the delete)", async () => {
    repo.findProductForEdit.mockResolvedValue(editRow());
    repo.removeProduct.mockResolvedValue([
      "products/2026/11/aaaaaaaaaaaa",
      "products/2026/11/bbbbbbbbbbbb",
    ]);
    media.discardImage.mockRejectedValueOnce(new Error("R2 down"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await service.deleteProduct(7)).toEqual({
      ok: true,
      data: { slug: "oslo-3-seater-sofa" },
    });
    expect(media.discardImage).toHaveBeenCalledTimes(2);
  });

  describe("status shortcut (ADR-056)", () => {
    it("publishes a draft and stamps the first publish date", async () => {
      repo.findProductStatus.mockResolvedValue({
        slug: "oslo",
        status: "DRAFT",
        publishedAt: null,
      });
      expect(await service.setProductStatus(7, "PUBLISHED")).toEqual({
        ok: true,
        data: { slug: "oslo" },
      });
      const [id, status, publishedAt] = repo.writeProductStatus.mock.calls[0]!;
      expect([id, status]).toEqual([7, "PUBLISHED"]);
      expect(publishedAt).toBeInstanceOf(Date);
    });

    it("keeps the publish date when moving back to draft", async () => {
      const first = new Date("2026-11-01T00:00:00Z");
      repo.findProductStatus.mockResolvedValue({
        slug: "oslo",
        status: "PUBLISHED",
        publishedAt: first,
      });
      await service.setProductStatus(7, "DRAFT");
      expect(repo.writeProductStatus).toHaveBeenCalledWith(7, "DRAFT", first);
    });

    it("does nothing when the status is already set, and reports missing products", async () => {
      repo.findProductStatus.mockResolvedValue({
        slug: "oslo",
        status: "DRAFT",
        publishedAt: null,
      });
      await service.setProductStatus(7, "DRAFT");
      expect(repo.writeProductStatus).not.toHaveBeenCalled();
      repo.findProductStatus.mockResolvedValue(null);
      expect(await service.setProductStatus(8, "PUBLISHED")).toMatchObject({ ok: false });
    });
  });

  describe("images", () => {
    const file = new File(["x"], "a.jpg", { type: "image/jpeg" });

    it("refuses a 6th photo (1 main + 4 gallery) before uploading", async () => {
      repo.findProductForEdit.mockResolvedValue(editRow());
      repo.countProductImages.mockResolvedValue(5);
      expect(await service.addProductImage(7, file)).toMatchObject({
        ok: false,
        error: "A product can have up to 5 photos.",
      });
      expect(media.storeImage).not.toHaveBeenCalled();
    });

    it("still accepts the 5th photo", async () => {
      repo.findProductForEdit.mockResolvedValue(editRow());
      repo.countProductImages.mockResolvedValue(4);
      media.storeImage.mockResolvedValue({ ok: false, error: "stop here" });
      await service.addProductImage(7, file);
      expect(media.storeImage).toHaveBeenCalled();
    });

    it("stores a photo with the title as default alt text", async () => {
      repo.findProductForEdit.mockResolvedValue(editRow());
      repo.countProductImages.mockResolvedValue(0);
      media.storeImage.mockResolvedValue({
        ok: true,
        image: { path: "products/2026/11/cccccccccccc", width: 1600, height: 1200 },
      });
      repo.insertProductImage.mockResolvedValue({ id: 1, isPrimary: true });
      const result = await service.addProductImage(7, file);
      expect(result.ok).toBe(true);
      expect(repo.insertProductImage).toHaveBeenCalledWith(
        expect.objectContaining({ productId: 7, alt: "Oslo 3-Seater Sofa", width: 1600 }),
      );
    });

    it("removes the uploaded photo when saving the row fails", async () => {
      repo.findProductForEdit.mockResolvedValue(editRow());
      repo.countProductImages.mockResolvedValue(0);
      media.storeImage.mockResolvedValue({
        ok: true,
        image: { path: "products/2026/11/dddddddddddd", width: 1, height: 1 },
      });
      repo.insertProductImage.mockRejectedValue(new Error("db"));
      await expect(service.addProductImage(7, file)).rejects.toThrow("db");
      expect(media.discardImage).toHaveBeenCalledWith("products/2026/11/dddddddddddd");
    });

    it("moves and deletes photos", async () => {
      const image = {
        id: 2,
        productId: 7,
        path: "products/2026/11/eeeeeeeeeeee",
        isPrimary: true,
        product: { slug: "oslo" },
      };
      repo.findProductImage.mockResolvedValue(image);
      repo.findImageIds.mockResolvedValue([1, 2, 3]);
      await service.moveImage(2, "down");
      expect(repo.reorderImages).toHaveBeenCalledWith([1, 3, 2]);

      expect(await service.deleteImage(2)).toEqual({ ok: true, data: { slug: "oslo" } });
      expect(repo.removeProductImage).toHaveBeenCalledWith(2, 7, true);
      expect(media.discardImage).toHaveBeenCalledWith("products/2026/11/eeeeeeeeeeee");
    });
  });
});
