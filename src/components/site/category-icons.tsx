// Line icons for categories without a photo (ADR-029), shared by the homepage tiles and the mobile
// menu. Lucide has no dining-table, chandelier or bedroom-set icon (its "table" icons are
// spreadsheets, its ceiling lamp is a single pendant), so matching ones are drawn here in the same
// 24 px, round-cap line style (ADR-029, ADR-140).
import { Armchair, BedDouble, Blinds, Sofa } from "lucide-react";
import type { SVGProps } from "react";

type IconProps = Pick<SVGProps<SVGSVGElement>, "className" | "aria-hidden"> & {
  strokeWidth?: number;
};

/** A dining table with a chair on each side. */
export function DiningTableIcon({ className, strokeWidth = 2, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      {/* Tabletop and legs */}
      <path d="M6 10h12" />
      <path d="M8.5 10v9" />
      <path d="M15.5 10v9" />
      {/* Left chair: back, seat, front leg */}
      <path d="M2.5 7v12" />
      <path d="M2.5 14.5h3" />
      <path d="M5.5 14.5V19" />
      {/* Right chair */}
      <path d="M21.5 7v12" />
      <path d="M18.5 14.5h3" />
      <path d="M18.5 14.5V19" />
    </svg>
  );
}

/** A chandelier: ceiling plate and chain, curved arms with candles (flames on the outer two), and a crystal drop. */
export function ChandelierIcon({ className, strokeWidth = 2, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      {/* Ceiling plate, chain and centre stem */}
      <path d="M10 2h4" />
      <path d="M12 2v13" />
      {/* Curved arms rising from the centre */}
      <path d="M12 13c-3.5 0-7-1.2-8-4.5" />
      <path d="M12 13c3.5 0 7-1.2 8-4.5" />
      <path d="M12 11c-1.8 0-3.6-.6-4.5-2.5" />
      <path d="M12 11c1.8 0 3.6-.6 4.5-2.5" />
      {/* Candle cups, candles and flames */}
      <path d="M2.5 8.5h3" />
      <path d="M18.5 8.5h3" />
      <path d="M4 8.5V6" />
      <path d="M20 8.5V6" />
      <path d="M7.5 8.5V6.5" />
      <path d="M16.5 8.5V6.5" />
      <path d="M4 3.8h.01" />
      <path d="M20 3.8h.01" />
      {/* Crystal drop */}
      <path d="m12 15-1.4 2.2L12 20l1.4-2.8Z" />
    </svg>
  );
}

/** A bedroom set: a two-door wardrobe beside a bed with a pillow. */
export function BedroomSetIcon({ className, strokeWidth = 2, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      {/* Wardrobe: body, door split, handles */}
      <rect x="2" y="4" width="6.5" height="17" rx="1" />
      <path d="M5.25 4v17" />
      <path d="M4 12.5h.01" />
      <path d="M6.5 12.5h.01" />
      {/* Bed: headboard, mattress, base, foot */}
      <path d="M10.5 8.5V21" />
      <path d="M10.5 14.5H22" />
      <path d="M10.5 18H22" />
      <path d="M22 14.5V21" />
      {/* Pillow */}
      <rect x="12" y="11" width="4.5" height="3.5" rx="1" />
    </svg>
  );
}

/**
 * The line icon for a category slug, with the sofa as the fallback. Matches keywords, not exact
 * slugs, so singular/plural and longer names work ("chandelier", "crystal-chandeliers",
 * "bedroom-set"); "bedroom" and "sofa" are checked before "bed" ("sofa-cum-bed" is a sofa), ADR-142.
 */
export function CategoryIcon({ slug, ...props }: IconProps & { slug: string }) {
  const s = slug.toLowerCase();
  if (s.includes("chandelier") || s.includes("light") || s.includes("lamp")) {
    return <ChandelierIcon {...props} />;
  }
  if (s.includes("bedroom")) return <BedroomSetIcon {...props} />;
  if (s.includes("sofa")) return <Sofa {...props} />;
  if (s.includes("dining") || s.includes("table")) return <DiningTableIcon {...props} />;
  if (s.includes("bed")) return <BedDouble {...props} />;
  if (s.includes("curtain") || s.includes("blind")) return <Blinds {...props} />;
  if (s.includes("chair")) return <Armchair {...props} />;
  return <Sofa {...props} />;
}
