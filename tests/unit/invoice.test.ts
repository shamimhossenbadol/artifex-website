import { describe, expect, it } from "vitest";
import {
  INVOICE_OVERFLOW_PROBLEM,
  formatAmount,
  invoicePrintProblems,
  nextSignaturePlacement,
  INVOICE_TERMS,
  advanceMethodLabel,
  selectedInvoiceTerms,
  signatureLayout,
  formatInvoiceNumber,
  invoiceNumberInput,
  INVOICE_UNITS,
  invoiceFieldErrors,
  invoiceProblems,
  itemField,
  reAdvanceField,
  invoiceTotals,
  lineTotal,
  parseAmount,
  reAdvanceLabel,
  roundMoney,
  dhakaMonthStarts,
  type InvoiceDraft,
  type InvoiceItem,
  type InvoiceReAdvance,
} from "@/lib/invoice";
import { invoiceDraftSchema, savedInvoiceSearchSchema } from "@/lib/validation/invoice";

const item = (over: Partial<InvoiceItem> = {}): InvoiceItem => ({
  key: 1,
  description: "Mk-1 Fabrics",
  quantity: "27",
  unit: "yds",
  unitPrice: "1500",
  ...over,
});

const draft = (over: Partial<InvoiceDraft> = {}): InvoiceDraft => ({
  kind: "invoice",
  date: "2026-11-15",
  invoiceNumber: "",
  customerName: "Abu Kashem",
  customerPhone: "01878077889",
  customerAddress: "House 30, Road 03, Sector 03, Uttara",
  items: [item()],
  discount: "",
  advance: "",
  advanceMethod: "",
  reAdvances: [],
  signatureSide: "left",
  signaturePosition: "auto",
  signatureLift: 0,
  termsGap: 0,
  salesman: "",
  terms: [],
  ...over,
});

describe("parseAmount", () => {
  it("reads whole numbers, decimals and lakh commas", () => {
    expect(parseAmount("1500")).toBe(1500);
    expect(parseAmount("2.5")).toBe(2.5);
    expect(parseAmount("1,25,000.50")).toBe(125000.5);
    expect(parseAmount(" ৳ 300 ")).toBe(300);
  });

  it("is null when empty and NaN when invalid or too large", () => {
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("abc")).toBeNaN();
    expect(parseAmount("1.234")).toBeNaN();
    expect(parseAmount("-5")).toBeNaN();
    expect(parseAmount("200000000")).toBeNaN();
  });
});

describe("totals", () => {
  it("multiplies quantity by unit price per row", () => {
    expect(lineTotal(item())).toBe(40500);
    expect(lineTotal(item({ quantity: "2.5", unitPrice: "380" }))).toBe(950);
    expect(lineTotal(item({ unitPrice: "" }))).toBeNull();
    expect(roundMoney(1.005 * 1000)).toBe(1005);
  });

  it("matches the shop's sample bill: total, advance and due", () => {
    const rows: [string, string, string][] = [
      ["Mk -1 Fabrics", "27", "1500"],
      ["Hd Sheres", "42", "850"],
      ["Laice", "33", "380"],
      ["Curtain Making", "162", "80"],
      ["Reebon", "81", "30"],
      ["Eyelet", "144", "40"],
      ["Hard Paper", "162", "50"],
      ["Pelmet Making", "27", "250"],
      ["Belt Making", "6", "200"],
      ["A/B SS Pipe", "27", "280"],
      ["A/B Siling Clump", "9", "380"],
      ["A/B Andt", "5", "650"],
    ];
    const totals = invoiceTotals(
      draft({
        items: rows.map(([description, quantity, unitPrice], key) =>
          item({ key, description, quantity, unitPrice }),
        ),
        advance: "10000",
      }),
    );
    expect(totals).toEqual({
      subtotal: 140170,
      discount: 0,
      advance: 10000,
      reAdvance: 0,
      due: 130170,
    });
  });

  it("ignores blank rows and subtracts a discount", () => {
    const totals = invoiceTotals(
      draft({ items: [item(), item({ key: 2, description: " " })], discount: "500" }),
    );
    expect(totals).toMatchObject({ subtotal: 40500, discount: 500, due: 40000 });
  });
});

describe("formatAmount", () => {
  it("uses lakh grouping and shows decimals only when needed", () => {
    expect(formatAmount(140170)).toBe("1,40,170");
    expect(formatAmount(1250.5)).toBe("1,250.50");
  });
});

describe("invoiceProblems", () => {
  it("is empty for a complete invoice", () => {
    expect(invoiceProblems(draft())).toEqual([]);
  });

  it("asks for a name, an item with quantity and price, valid amounts and a date", () => {
    const problems = invoiceProblems(
      draft({
        customerName: " ",
        items: [item({ quantity: "0", unitPrice: "x" })],
        advance: "abc",
        date: "2026-02-31",
      }),
    );
    expect(problems).toEqual([
      "Add the customer's name.",
      "Every item needs a quantity above 0 (up to two decimals, e.g. 2.5).",
      "Every item needs a unit price (up to two decimals).",
      "The advance isn't a valid amount.",
      "Choose the date.",
    ]);
    expect(invoiceProblems(draft({ items: [] }))).toContain("Add at least one item.");
    expect(invoiceProblems(draft({ discount: "50000" }))).toContain(
      "The discount is more than the subtotal.",
    );
  });
});

describe("invoicePrintProblems (ADR-077)", () => {
  it("blocks printing only when the measured sheet overflows one A4 page", () => {
    const full = draft({
      items: Array.from({ length: 20 }, (_, i) => item({ key: i + 1 })),
    });
    expect(invoicePrintProblems(full, false)).toEqual([]);
    expect(invoicePrintProblems(full, true)).toEqual([INVOICE_OVERFLOW_PROBLEM]);
  });

  it("lists the form problems first, then the overflow", () => {
    expect(invoicePrintProblems(draft({ customerName: "" }), true)).toEqual([
      "Add the customer's name.",
      INVOICE_OVERFLOW_PROBLEM,
    ]);
  });
});

describe("nextSignaturePlacement (ADR-080)", () => {
  const fits = { overflows: false, freeSpace: 300, bottomRoom: 100 };
  it("keeps the signature at the bottom while the page has room", () => {
    expect(nextSignaturePlacement("bottom", fits)).toBe("bottom");
  });
  it("moves it beside the totals when the page overflows", () => {
    expect(nextSignaturePlacement("bottom", { ...fits, overflows: true })).toBe("beside");
    expect(nextSignaturePlacement("beside", { ...fits, overflows: true })).toBe("beside");
  });
  it("moves back to the bottom only when the bottom block fits with a buffer", () => {
    expect(nextSignaturePlacement("beside", fits)).toBe("bottom");
    expect(nextSignaturePlacement("beside", { ...fits, freeSpace: 104 })).toBe("beside");
    expect(nextSignaturePlacement("beside", { ...fits, freeSpace: 108 })).toBe("bottom");
  });
});

describe("signature, payment method and terms (ADR-081)", () => {
  it("uses fixed positions as chosen, and Auto's measurement only on the left", () => {
    expect(signatureLayout("bottom", "left", "beside")).toBe("bottom");
    expect(signatureLayout("up", "right", "bottom")).toBe("beside");
    expect(signatureLayout("auto", "left", "beside")).toBe("beside");
    expect(signatureLayout("auto", "left", "bottom")).toBe("bottom");
    expect(signatureLayout("auto", "right", "beside")).toBe("bottom");
  });

  it("labels the advance payment method", () => {
    expect(advanceMethodLabel("cash")).toBe("Cash");
    expect(advanceMethodLabel("card")).toBe("Card");
    expect(advanceMethodLabel("bank")).toBe("Bank");
    expect(advanceMethodLabel("")).toBe("");
  });

  it("prints the selected terms in the standard order", () => {
    expect(INVOICE_TERMS.map((t) => t.title)).toEqual([
      "Advance Payment",
      "Product Collection",
      "No Return or Exchange",
      "Remaining Payment",
      "Delivery & Labor",
    ]);
    expect(selectedInvoiceTerms(["remaining", "advance"]).map((t) => t.id)).toEqual([
      "advance",
      "remaining",
    ]);
    expect(selectedInvoiceTerms([])).toEqual([]);
  });

  it("doesn't add form problems for the new options", () => {
    expect(
      invoiceProblems(
        draft({ advanceMethod: "bank", signatureSide: "right", terms: ["no-return"] }),
      ),
    ).toEqual([]);
  });
});

describe("invoice number and units (ADR-082)", () => {
  it("keeps digits only, at most 6, and pads to 6 digits", () => {
    expect(invoiceNumberInput("INV-88")).toBe("88");
    expect(invoiceNumberInput("12345678")).toBe("123456");
    expect(formatInvoiceNumber("88")).toBe("000088");
    expect(formatInvoiceNumber("123456")).toBe("123456");
    expect(formatInvoiceNumber("000001")).toBe("000001");
    expect(formatInvoiceNumber("")).toBe("");
  });

  it("offers a fixed unit list starting with pcs", () => {
    expect(INVOICE_UNITS[0]).toBe("pcs");
    expect(INVOICE_UNITS).toEqual(
      expect.arrayContaining(["set", "feet", "inch", "yds", "meter", "pleat"]),
    );
  });
});

describe("re-advances (ADR-086)", () => {
  const row = (over: Partial<InvoiceReAdvance> = {}): InvoiceReAdvance => ({
    key: 1,
    amount: "5000",
    date: "2026-11-25",
    method: "bank",
    ...over,
  });

  it("deducts every re-advance from the amount due and ignores empty rows", () => {
    const totals = invoiceTotals(
      draft({
        advance: "10000",
        reAdvances: [row(), row({ key: 2, amount: "2,500.50" }), row({ key: 3, amount: "" })],
      }),
    );
    expect(totals).toMatchObject({ subtotal: 40500, advance: 10000, reAdvance: 7500.5 });
    expect(totals.due).toBe(22999.5);
  });

  it("labels each payment with its method and date", () => {
    expect(reAdvanceLabel(row())).toBe("Re-advance (Bank, 25 Nov 2026)");
    expect(reAdvanceLabel(row({ method: "" }))).toBe("Re-advance (25 Nov 2026)");
    expect(reAdvanceLabel(row({ method: "", date: "" }))).toBe("Re-advance");
  });

  it("needs a valid amount and a date before printing", () => {
    expect(invoiceProblems(draft({ reAdvances: [row()] }))).toEqual([]);
    expect(invoiceProblems(draft({ reAdvances: [row({ amount: "abc" })] }))).toContain(
      "Every re-advance needs a valid amount above 0.",
    );
    expect(invoiceProblems(draft({ reAdvances: [row({ date: "" })] }))).toContain(
      "Every re-advance needs a date.",
    );
  });
});

// --- ADR-094: saved invoices. -------------------------------------------------------------------

describe("saved invoice form", () => {
  it("accepts the form as the maker builds it, quotations included", () => {
    expect(invoiceDraftSchema.safeParse(draft()).success).toBe(true);
    expect(invoiceDraftSchema.safeParse(draft({ kind: "quotation" })).success).toBe(true);
  });

  it("rejects values the form can't produce", () => {
    expect(invoiceDraftSchema.safeParse({ ...draft(), kind: "receipt" }).success).toBe(false);
    expect(invoiceDraftSchema.safeParse(draft({ items: [item({ unit: "tons" })] })).success).toBe(
      false,
    );
    expect(invoiceDraftSchema.safeParse(draft({ invoiceNumber: "INV-1" })).success).toBe(false);
    expect(invoiceDraftSchema.safeParse(draft({ customerName: "x".repeat(81) })).success).toBe(
      false,
    );
    expect(invoiceDraftSchema.safeParse(draft({ items: [] })).success).toBe(false);
  });
});

describe("dhakaMonthStarts", () => {
  it("uses Dhaka calendar months (UTC+6)", () => {
    // 1 Dec 2026, 02:00 in Dhaka is still 30 Nov in UTC.
    const { thisMonth, lastMonth } = dhakaMonthStarts(new Date("2026-11-30T20:00:00Z"));
    expect(thisMonth.toISOString()).toBe("2026-11-30T18:00:00.000Z");
    expect(lastMonth.toISOString()).toBe("2026-10-31T18:00:00.000Z");
  });

  it("rolls back across the new year", () => {
    const { thisMonth, lastMonth } = dhakaMonthStarts(new Date("2027-01-15T06:00:00Z"));
    expect(thisMonth.toISOString()).toBe("2026-12-31T18:00:00.000Z");
    expect(lastMonth.toISOString()).toBe("2026-11-30T18:00:00.000Z");
  });
});

describe("saved invoice search (ADR-096)", () => {
  it("takes a number, name or phone, not an empty box", () => {
    expect(savedInvoiceSearchSchema.safeParse("88").success).toBe(true);
    expect(savedInvoiceSearchSchema.safeParse(" Abu Kashem ").success).toBe(true);
    expect(savedInvoiceSearchSchema.safeParse("01878077889").success).toBe(true);
    expect(savedInvoiceSearchSchema.safeParse("   ").success).toBe(false);
    expect(savedInvoiceSearchSchema.safeParse("x".repeat(81)).success).toBe(false);
  });
});

describe("invoiceFieldErrors (ADR-128)", () => {
  const reAdvance = (over: Partial<InvoiceReAdvance> = {}): InvoiceReAdvance => ({
    key: 7,
    amount: "5000",
    date: "2026-12-01",
    method: "cash",
    ...over,
  });

  it("is empty when the invoice can print", () => {
    expect(invoiceFieldErrors(draft())).toEqual({});
  });

  it("puts each error on its own field", () => {
    const errors = invoiceFieldErrors(
      draft({
        customerName: "",
        items: [item({ quantity: "0", unitPrice: "" })],
        discount: "abc",
        reAdvances: [reAdvance({ amount: "x", date: "" })],
      }),
    );
    expect(errors).toEqual({
      customerName: "Enter the customer's name.",
      [itemField(1, "quantity")]: "Above 0 (e.g. 2.5).",
      [itemField(1, "unitPrice")]: "Enter the unit price.",
      discount: "Not a valid amount.",
      [reAdvanceField(7, "amount")]: "Enter an amount above 0.",
      [reAdvanceField(7, "date")]: "Choose the date.",
    });
  });

  it("flags a discount above the subtotal on the discount field", () => {
    expect(invoiceFieldErrors(draft({ discount: "999999" })).discount).toBe(
      "More than the subtotal.",
    );
  });

  it("blocks printing exactly when invoiceProblems does", () => {
    const drafts = [
      draft(),
      draft({ customerName: "" }),
      draft({ items: [] }),
      draft({ advance: "1.234" }),
      draft({ reAdvances: [reAdvance({ date: "" })] }),
    ];
    for (const d of drafts) {
      expect(Object.keys(invoiceFieldErrors(d)).length > 0).toBe(invoiceProblems(d).length > 0);
    }
  });
});
