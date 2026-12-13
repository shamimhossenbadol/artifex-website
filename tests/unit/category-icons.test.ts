import { Armchair, BedDouble, Blinds, Sofa } from "lucide-react";
import { describe, expect, it } from "vitest";
import {
  BedroomSetIcon,
  CategoryIcon,
  ChandelierIcon,
  DiningTableIcon,
} from "@/components/site/category-icons";

const iconFor = (slug: string) => CategoryIcon({ slug }).type;

describe("category icons match by keyword (ADR-142)", () => {
  it.each([
    ["chandelier", ChandelierIcon],
    ["chandeliers", ChandelierIcon],
    ["crystal-chandeliers", ChandelierIcon],
    ["lighting", ChandelierIcon],
    ["bedroom-set", BedroomSetIcon],
    ["bedroom-sets", BedroomSetIcon],
    ["beds", BedDouble],
    ["sofa-cum-bed", Sofa],
    ["sofas", Sofa],
    ["dining-tables", DiningTableIcon],
    ["curtains", Blinds],
    ["chairs", Armchair],
    ["something-else", Sofa],
  ])("%s", (slug, icon) => {
    expect(iconFor(slug)).toBe(icon);
  });
});
