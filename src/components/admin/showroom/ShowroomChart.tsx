// Showroom visitors over any period (ADR-105, ADR-107, ADR-109): an inline SVG bar chart, no
// library. The drawing has a fixed width (wider only for very many bars), so a period with three
// bars doesn't blow up to giant bars and text: bars get slimmer, never fatter than MAX_BAR.
// Every bar is a link (a day opens it in the Day panel; a week, month or year zooms in). With
// "compare", a pale bar behind each one shows the same slot of the previous period. The average of
// bars with visitors is a dashed line. Server component.

const H = 180; // plot height
const TOP = 12;
const BOTTOM = 22;
const MAX_TICKS = 16;
const PLOT = 760; // drawing width in viewBox units (about 1 px each in the panel)
const MAX_BAR = 34;

const number = new Intl.NumberFormat("en-US");

/** A "nice" axis maximum above the highest bar. */
function niceMax(value: number): number {
  if (value <= 5) return 5;
  const step = 10 ** Math.floor(Math.log10(value));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * step >= value) return m * step;
  return 10 * step;
}

export type ShowroomChartBar = {
  key: string;
  /** Axis label (shown on some bars when there are many). */
  tick: string;
  /** Full label for the tooltip and screen readers. */
  label: string;
  visitors: number;
  previous: number | null;
  href: string;
  selected?: boolean;
};

export function ShowroomChart({ bars, label }: { bars: ShowroomChartBar[]; label: string }) {
  // Each bar's slot; above ~190 bars the drawing grows and scrolls sideways.
  const width = Math.max(PLOT, bars.length * 4);
  const W = width / Math.max(1, bars.length);
  const bar = Math.min(MAX_BAR, Math.max(1, W * 0.72));
  const ghost = Math.min(MAX_BAR + 8, Math.max(1, W * 0.9));
  const radius = bar >= 10 ? 4 : bar >= 4 ? 1.5 : 0.5;
  const max = niceMax(Math.max(0, ...bars.flatMap((b) => [b.visitors, b.previous ?? 0])));
  const y = (v: number) => TOP + H - (v / max) * H;
  const ticks = [0, max / 2, max];
  const withVisitors = bars.filter((b) => b.visitors > 0);
  const average =
    withVisitors.length > 0
      ? Math.round(withVisitors.reduce((n, b) => n + b.visitors, 0) / withVisitors.length)
      : 0;
  const step = Math.max(1, Math.ceil(bars.length / MAX_TICKS));

  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`-36 0 ${width + 40} ${TOP + H + BOTTOM}`}
        className="h-auto w-full min-w-[36rem]"
        style={width > PLOT ? { minWidth: `${width / 16}rem` } : undefined}
        role="group"
        aria-label={label}
      >
        {ticks.map((t) => (
          <g key={t} aria-hidden>
            <line x1={0} x2={width} y1={y(t)} y2={y(t)} className="stroke-line" strokeWidth={1} />
            <text
              x={-8}
              y={y(t) + 4}
              textAnchor="end"
              className="fill-muted text-[10px] tabular-nums"
            >
              {number.format(Math.round(t))}
            </text>
          </g>
        ))}

        {bars.map((b, i) => {
          const h = b.visitors > 0 ? Math.max(2, (b.visitors / max) * H) : 0;
          const ph = b.previous ? Math.max(2, (b.previous / max) * H) : 0;
          const text = `${b.label}: ${number.format(b.visitors)} visitors${
            b.previous !== null ? ` (previous ${number.format(b.previous)})` : ""
          }`;
          return (
            <a
              key={b.key}
              href={b.href}
              data-soft
              aria-label={text}
              aria-current={b.selected ? "date" : undefined}
              className="group outline-none"
            >
              <title>{text}</title>
              {/* Full-height hit area, tinted on hover and keyboard focus. */}
              <rect
                x={i * W + Math.min(1, W * 0.05)}
                y={TOP}
                width={Math.max(0.5, W - Math.min(2, W * 0.1))}
                height={H}
                rx={radius}
                className="group-hover:fill-sand group-focus-visible:fill-sand fill-transparent"
              />
              {ph > 0 && (
                <rect
                  x={i * W + (W - ghost) / 2}
                  y={y(b.previous ?? 0)}
                  width={ghost}
                  height={ph}
                  rx={radius}
                  className="fill-line"
                />
              )}
              {h > 0 && (
                <rect
                  x={i * W + (W - bar) / 2}
                  y={y(b.visitors)}
                  width={bar}
                  height={h}
                  rx={radius}
                  className={b.selected ? "fill-espresso" : "fill-gold"}
                />
              )}
              {(i % step === 0 || b.selected) && (
                <text
                  x={i * W + W / 2}
                  y={TOP + H + 15}
                  textAnchor="middle"
                  className={
                    b.selected ? "fill-ink text-[10px] font-semibold" : "fill-muted text-[10px]"
                  }
                >
                  {b.tick}
                </text>
              )}
            </a>
          );
        })}

        {average > 0 && (
          <g aria-hidden>
            <line
              x1={0}
              x2={width}
              y1={y(average)}
              y2={y(average)}
              className="stroke-ink-soft"
              strokeWidth={1}
              strokeDasharray="4 4"
            />
            <text
              x={width}
              y={y(average) - 5}
              textAnchor="end"
              className="fill-ink-soft text-[10px] font-medium"
            >
              avg {number.format(average)}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
