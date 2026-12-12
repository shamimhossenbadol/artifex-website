// Default specification rows per category (07 §3.2, ADR-059), keyed by category slug. Mostly labels
// only, for the admin to fill in; a few sofa rows come with the usual value already filled in
// (ADR-100), which the admin can still change. A new product in that category starts with these rows (or gets
// them when switching to it while the rows are still empty). They're ordinary rows: remove any you
// don't need, but every row that stays needs a value before the product can be saved. There are no
// Quick add buttons (ADR-062): other rows are added with "Add specification".
const DINING_TABLE_SPECS = [
  "Product Name",
  "Product Type",
  "Material",
  "Tabletop",
  "Seating Capacity",
  "Number of Chairs",
  "Chair Upholstery",
  "Surface Finish",
  "Color & Design",
  "Style",
  "Room Type",
  "Usage",
];

const SOFA_SPECS = [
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
];

/** Values the usual sofa is made with (ADR-100); other sofa rows start empty. */
const SOFA_VALUES: Record<string, string> = {
  "Frame Material": "Gorjon Wood and Board",
  Upholstery: "Premium Artificial Leather",
  Foam: "Super Soft Foam",
  Legs: "Imported Legs",
  "Pillow Filling": "Fiber Cotton Pillow",
};

/** Bed rows (ADR-136), every one with the usual value filled in; the admin changes what differs. */
const BED_VALUES: Record<string, string> = {
  "Product Type": "Master Size Bed",
  "Frame Material": "Mahogany Wood & Garjan Board",
  Upholstery: "Artificial Leather",
  "Bed Size": "6 × 7 Feet",
  Lighting: "Integrated Neon Light",
};
const BED_SPECS = Object.keys(BED_VALUES);

const VALUES: Record<string, Record<string, string>> = { sofas: SOFA_VALUES, beds: BED_VALUES };

const DEFAULTS: Record<string, string[]> = {
  sofas: SOFA_SPECS, // ADR-075
  "dining-tables": DINING_TABLE_SPECS, // ADR-059
  beds: BED_SPECS, // ADR-136
};

/** Row labels a new product in this category starts with. */
export function defaultSpecsFor(categorySlug: string | null | undefined): string[] {
  return (categorySlug && DEFAULTS[categorySlug]) || [];
}

/** The starting rows with their preset values ("" where the admin fills it in). */
export function defaultSpecRowsFor(
  categorySlug: string | null | undefined,
): { label: string; value: string }[] {
  const values = (categorySlug && VALUES[categorySlug]) || {};
  return defaultSpecsFor(categorySlug).map((label) => ({ label, value: values[label] ?? "" }));
}

/** True when a row's value is empty or still a preset value: an untouched default, safe to replace. */
export function isUntouchedSpecValue(label: string, value: string): boolean {
  const v = value.trim();
  return v === "" || Object.values(VALUES).some((preset) => preset[label] === v);
}
