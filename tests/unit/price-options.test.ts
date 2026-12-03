// Price options (ADR-103): form rules, the cheapest option as the product price, JSON-LD.
import { describe, expect, it } from "vitest";
import { productJsonLd } from "@/lib/seo";
import { cheapestOption, initialPriceType, productSchema } from "@/lib/validation/product";

const FORM = {
  title: "Oslo Sofa Set",
  slug: "",
  categoryId: "1",
  shortDescription: "A deep sofa set.",
  description: "",
  specs: "[]",
  status: "DRAFT",
  keywords: "",
  seoTitle: "",
};

const withOptions = (options: { label: string; price: string; discountPrice: string }[]) =>
  productSchema.safeParse({
    ...FORM,
    priceType: "options",
    priceOptions: JSON.stringify(options),
  });

const errorPaths = (r: ReturnType<typeof withOptions>) =>
  r.success ? [] : r.error.issues.map((i) => i.path.join("."));

describe("price options form", () => {
  it("stores the options and takes the cheapest effective one as the product price", () => {
    const r = withOptions([
      { label: "3+2+1", price: "120,000", discountPrice: "" },
      { label: "2+2+1", price: "110000", discountPrice: "95000" },
      { label: "3+3", price: "100000", discountPrice: "" },
    ]);
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.hasPriceOptions).toBe(true);
    expect(r.data.priceOptions).toHaveLength(3);
    expect(r.data.priceOptions[0]).toEqual({ label: "3+2+1", price: 120000, discountPrice: null });
    // 2+2+1 on sale at 95,000 is cheaper than 3+3 at 100,000.
    expect(r.data.regularPrice).toBe(110000);
    expect(r.data.discountPrice).toBe(95000);
    expect(r.data.maxPrice).toBeNull();
  });

  it("needs two options, unique names, prices and lower sale prices", () => {
    expect(
      errorPaths(withOptions([{ label: "3+2+1", price: "1000", discountPrice: "" }])),
    ).toContain("priceOptions");
    expect(
      errorPaths(
        withOptions([
          { label: "3+2+1", price: "1000", discountPrice: "" },
          { label: "3 + 2 + 1", price: "900", discountPrice: "" },
        ]),
      ),
    ).toContain("priceOptions.1.label");
    const bad = errorPaths(
      withOptions([
        { label: "", price: "", discountPrice: "" },
        { label: "2+2+1", price: "1000", discountPrice: "1200" },
      ]),
    );
    expect(bad).toEqual(
      expect.arrayContaining([
        "priceOptions.0.label",
        "priceOptions.0.price",
        "priceOptions.1.discountPrice",
      ]),
    );
  });

  it("ignores option rows for other price types", () => {
    const r = productSchema.safeParse({
      ...FORM,
      priceType: "fixed",
      regularPrice: "45000",
      priceOptions: JSON.stringify([{ label: "x", price: "1", discountPrice: "" }]),
    });
    expect(r.success && r.data.hasPriceOptions).toBe(false);
    expect(r.success && r.data.priceOptions).toEqual([]);
    expect(r.success && r.data.regularPrice).toBe(45000);
  });

  it("reopens a product with options on the Options type", () => {
    expect(initialPriceType({ regularPrice: 1, maxPrice: null, hasPriceOptions: true })).toBe(
      "options",
    );
    expect(initialPriceType({ regularPrice: 1, maxPrice: null, hasPriceOptions: false })).toBe(
      "fixed",
    );
  });

  it("finds the cheapest option by its effective price", () => {
    expect(
      cheapestOption([
        { label: "a", price: 100, discountPrice: null },
        { label: "b", price: 120, discountPrice: 90 },
      ])?.label,
    ).toBe("b");
    expect(cheapestOption([])).toBeNull();
  });
});

describe("price options JSON-LD", () => {
  it("is one AggregateOffer from the cheapest to the dearest option", () => {
    const data = productJsonLd(
      {
        title: "Oslo Sofa Set",
        description: "A deep sofa set.",
        path: "/products/oslo",
        sku: null,
        categoryName: "Sofas",
        regularPrice: 110000,
        discountPrice: 95000,
        isMadeToOrder: false,
        imagePaths: [],
        options: [
          { price: 120000, discountPrice: null },
          { price: 110000, discountPrice: 95000 },
        ],
      },
      "https://example.com",
    );
    expect(data.offers).toMatchObject({
      "@type": "AggregateOffer",
      lowPrice: 95000,
      highPrice: 120000,
      offerCount: 2,
    });
  });
});
