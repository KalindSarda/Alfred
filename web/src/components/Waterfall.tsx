import { formatRupeesCompact } from "../../../src/domain/money";
import type { Cashflow } from "../api";
import { buildWaterfallSteps } from "../homeModel";

const TOP_PAD = 26;
const BOTTOM_PAD = 28;
const PLOT_H = 148;
const VIEW_H = TOP_PAD + PLOT_H + BOTTOM_PAD;

/**
 * Month Flow waterfall (design system §5.7): Came in (blue) -> top 4 categories + Rest stepping down -> Kept (green).
 * Values sit above each step; labels sit below; a plain-English summary is set as the SVG's aria-label.
 */
export function Waterfall({ cashflow }: { cashflow: Cashflow }) {
  const { steps, maxPaise, summary } = buildWaterfallSteps(cashflow);
  if (steps.length === 0) {
    return <p className="py-12 text-center text-sm text-soft">No confirmed income or spending in this month yet.</p>;
  }

  const colW = 76;
  const gap = 12;
  const viewW = Math.max(320, steps.length * colW + (steps.length - 1) * gap + 16);
  const yOf = (paise: number) => TOP_PAD + PLOT_H - (paise / maxPaise) * PLOT_H;

  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 ${viewW} ${VIEW_H}`}
        className="h-56 w-full min-w-[320px]"
        role="img"
        aria-label={summary}
      >
        <line x1={8} x2={viewW - 8} y1={TOP_PAD + PLOT_H} y2={TOP_PAD + PLOT_H} stroke="var(--line)" strokeWidth={1} />
        {steps.map((s, i) => {
          const x = 8 + i * (colW + gap);
          const y1 = yOf(s.fromPaise);
          const y2 = yOf(s.toPaise);
          const topY = Math.min(y1, y2);
          const barH = Math.max(4, Math.abs(y1 - y2));
          const shortLabel = s.label.length > 10 ? `${s.label.slice(0, 9)}…` : s.label;

          return (
            <g key={s.id}>
              {i > 0 && s.kind === "out" && (
                <line
                  x1={x - gap}
                  x2={x}
                  y1={y1}
                  y2={y1}
                  stroke="var(--line)"
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
              )}
              <rect
                x={x}
                y={topY}
                width={colW}
                height={barH}
                rx={8}
                fill={`var(--d-${s.color})`}
                fillOpacity={s.kind === "kept" ? 0.85 : 1}
              />
              <text
                x={x + colW / 2}
                y={Math.max(14, topY - 6)}
                textAnchor="middle"
                className="amt fill-ink text-[11px] font-bold"
              >
                {formatRupeesCompact(s.amountPaise)}
              </text>
              <text
                x={x + colW / 2}
                y={TOP_PAD + PLOT_H + 17}
                textAnchor="middle"
                className="fill-soft text-[11px] font-semibold"
              >
                {shortLabel}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
