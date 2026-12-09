// Delivery challan helpers (ADR-046, ADR-098): dates, quantities, units, the title and the
// "ready to print" checks.
import { describe, expect, it } from "vitest";
import {
  challanDateInput,
  challanFieldErrors,
  challanProblems,
  challanTitle,
  commonUnit,
  filledItems,
  formatChallanDate,
  itemField,
  parseQuantity,
  totalQuantity,
  type ChallanDraft,
  type ChallanItem,
} from "@/lib/challan";

const item = (description: string, quantity = "1", note = "", unit = "pcs"): ChallanItem => ({
  key: Math.random(),
  description,
  quantity,
  note,
  unit,
});

const ready: ChallanDraft = {
  kind: "challan",
  date: "2026-11-14",
  customerName: "Rahim Uddin",
  customerPhone: "01711-223344",
  customerAddress: "House 12, Uttara",
  salesmanName: "Karim",
  items: [item("Signature L-Shape Sofa", "1"), item("Dining chair", "6")],
  driverEnabled: false,
  driverName: "",
  driverPhone: "",
  vehicleNumber: "",
};

describe("challan dates", () => {
  it("uses the Dhaka calendar day", () => {
    // 21:32 UTC on 13 Nov is 03:32 on 14 Nov in Dhaka.
    expect(challanDateInput(new Date("2026-11-13T21:32:00Z"))).toBe("2026-11-14");
  });

  it("formats the printed date and rejects bad input", () => {
    expect(formatChallanDate("2026-11-14")).toBe("14 Nov 2026");
    expect(formatChallanDate("2026-09-05")).toBe("5 Sep 2026");
    expect(formatChallanDate("2026-02-31")).toBe("");
    expect(formatChallanDate("")).toBe("");
    expect(formatChallanDate("14/11/2026")).toBe("");
  });
});

describe("title (ADR-098)", () => {
  it("prints Delivery Challan or Gate Pass", () => {
    expect(challanTitle("challan")).toBe("Delivery Challan");
    expect(challanTitle("gatepass")).toBe("Gate Pass");
  });
});

describe("items", () => {
  it("parses quantities above 0 up to 999, with up to two decimals (ADR-098)", () => {
    expect(parseQuantity("1")).toBe(1);
    expect(parseQuantity("999")).toBe(999);
    expect(parseQuantity("2.5")).toBe(2.5);
    expect(parseQuantity("27.75")).toBe(27.75);
    for (const bad of ["0", "0.00", "1000", "", "2.555", "-1", "abc", "1."]) {
      expect(parseQuantity(bad)).toBeNull();
    }
  });

  it("ignores blank rows and totals the quantities", () => {
    const items = [item("Sofa", "2"), item("   ", "5"), item("Chair", "6")];
    expect(filledItems(items)).toHaveLength(2);
    expect(totalQuantity(items)).toBe(8);
    expect(totalQuantity([item("Fabric", "27.5"), item("Fabric", "0.25")])).toBe(27.75);
  });

  it("only has a common unit when every filled item shares it", () => {
    expect(commonUnit([item("Sofa"), item("Chair")])).toBe("pcs");
    expect(commonUnit([item("Sofa"), item("Fabric", "10", "", "yds")])).toBeNull();
    expect(commonUnit([item("Fabric", "10", "", "yds"), item("  ", "1", "", "pcs")])).toBe("yds");
    expect(commonUnit([])).toBeNull();
  });
});

describe("ready to print", () => {
  it("has no problems when everything is filled in", () => {
    expect(challanProblems(ready)).toEqual([]);
  });

  it("lists what's missing", () => {
    const problems = challanProblems({
      ...ready,
      customerName: " ",
      customerAddress: "",
      items: [item("Sofa", "0")],
      date: "",
    });
    expect(problems).toEqual([
      "Add the customer's name.",
      "Add the delivery address.",
      "Every item needs a quantity above 0, up to 999 (two decimals at most).",
      "Choose the date.",
    ]);
    expect(challanProblems({ ...ready, items: [item("")] })).toContain("Add at least one item.");
  });
});

describe("challanFieldErrors (ADR-128)", () => {
  it("is empty when the challan can print", () => {
    expect(challanFieldErrors(ready)).toEqual({});
  });

  it("puts each error on its own field", () => {
    const sofa = item("Sofa", "0");
    const errors = challanFieldErrors({ ...ready, customerName: " ", date: "", items: [sofa] });
    expect(Object.keys(errors).sort()).toEqual(
      ["customerName", "date", itemField(sofa.key, "quantity")].sort(),
    );
  });

  it("asks for an item on the first row when none is filled", () => {
    const blank = item("");
    expect(challanFieldErrors({ ...ready, items: [blank] })).toEqual({
      [itemField(blank.key, "description")]: "Enter at least one item.",
    });
  });

  it("blocks printing exactly when challanProblems does", () => {
    const drafts = [
      ready,
      { ...ready, customerPhone: "" },
      { ...ready, items: [item("A", "1000")] },
    ];
    for (const draft of drafts) {
      expect(Object.keys(challanFieldErrors(draft)).length > 0).toBe(
        challanProblems(draft).length > 0,
      );
    }
  });
});
