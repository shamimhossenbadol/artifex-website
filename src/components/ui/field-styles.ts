// Shared Input/Textarea/Select styling (03 §5): 1 px line border, 2 px radius, walnut focus ring.
// Phones: 16 px text, because iOS Safari zooms the page into any field under 16 px (ADR-126).
export const FIELD_CLASSES =
  "w-full rounded-sm border border-line bg-surface px-3 text-base md:text-body text-ink placeholder:text-muted " +
  "transition-colors duration-150 focus:border-walnut focus:outline-2 focus:outline-offset-0 focus:outline-walnut " +
  "disabled:cursor-not-allowed disabled:bg-sand aria-invalid:border-danger";
