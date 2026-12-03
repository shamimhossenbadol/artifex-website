// Daily showroom visitors for a month (ADR-105): an inline SVG bar chart, no library. Each bar is
// a link that opens that day; the month's average (days with visitors) is a dashed hairline.
// Server component.

const W = 28; // slot per day
const H = 180; // plot height
const TOP = 12;
const BOTTOM = 22;

const number = new Intl.NumberFormat("en-US");

/** A "nice" axis maximum above the highest bar. */
function niceMax(value: number): number {
  if (value <= 5) return 5;
  const step = 10 ** Math.floor(Math.log10(value));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * step >= value) return m * step;
  return 10 * step;
}

export function ShowroomMonthChart({
  days,
  average,
  selected,
  today,
  hrefFor,
}: {
  days: { day: string; visitors: number }[];
  average: number;
  selected: string;
  today: string;
  hrefFor: (day: string) => string;
}) {
  const max = niceMax(Math.max(0, ...days.map((d) => d.visitors)));
  const width = days.length * W;
  const y = (v: number) => TOP + H - (v / max) * H;
  const ticks = [0, max / 2, max];

  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`-32 0 ${width + 36} ${TOP + H + BOTTOM}`}
        className="h-auto w-full min-w-[36rem]"
        role="group"
        aria-label="Visitors per day"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={0}
              x2={width}
              y1={y(t)}
              y2={y(t)}
              className="stroke-line"
              strokeWidth={1}
              aria-hidden
            />
            <text
              x={-8}
              y={y(t) + 4}
              textAnchor="end"
              className="fill-muted text-[10px] tabular-nums"
              aria-hidden
            >
              {number.format(Math.round(t))}
            </text>
          </g>
        ))}

        {days.map((d, i) => {
          const h = d.visitors > 0 ? Math.max(2, (d.visitors / max) * H) : 0;
          const isSelected = d.day === selected;
          const future = d.day > today;
          const date = Number(d.day.slice(8, 10));
          return (
            <a
              key={d.day}
              href={hrefFor(d.day)}
              aria-label={`${date}: ${number.format(d.visitors)} visitors`}
              aria-current={isSelected ? "date" : undefined}
              className="group outline-none"
            >
              <title>{`${date}: ${number.format(d.visitors)} visitors`}</title>
              {/* Full-height hit area, tinted on hover and keyboard focus. */}
              <rect
                x={i * W + 2}
                y={TOP}
                width={W - 4}
                height={H}
                rx={4}
                className="group-hover:fill-sand group-focus-visible:fill-sand fill-transparent"
              />
              {h > 0 && (
                <rect
                  x={i * W + 6}
                  y={y(d.visitors)}
                  width={W - 12}
                  height={h}
                  rx={3}
                  className={isSelected ? "fill-espresso" : "fill-gold"}
                />
              )}
              {(date === 1 || date % 5 === 0 || isSelected) && (
                <text
                  x={i * W + W / 2}
                  y={TOP + H + 15}
                  textAnchor="middle"
                  className={
                    isSelected
                      ? "fill-ink text-[10px] font-semibold"
                      : future
                        ? "fill-line text-[10px]"
                        : "fill-muted text-[10px]"
                  }
                >
                  {date}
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
