import type { MonthlyView } from "./api";

export interface InOutPoint {
  month: string;
  x: number;
  inY: number;
  outY: number;
  inPaise: number;
  outPaise: number;
  /** Share of what came in that was kept, whole percent; null when nothing came in. */
  ratePct: number | null;
}

export interface InOutBand {
  /** Polygon points for the gap between the lines for one stretch. */
  points: string;
  kept: boolean;
}

export interface InOutChart {
  points: InOutPoint[];
  inPath: string;
  outPath: string;
  bands: InOutBand[];
  /** The gap, in paise, over all months shown (income less spending), for the "kept" label. */
  keptPaise: number;
}

/**
 * Lays out the "In and out" lines in a `width` by `height` box: the In and Out lines share one scale, and the gap between
 * them is filled per stretch (kept where In is above Out, short where it is below). A stretch where the lines cross is
 * left unfilled rather than guessed at.
 */
export function inOutChart(months: MonthlyView["months"], width: number, height: number, pad = { left: 16, right: 16, top: 16, bottom: 8 }): InOutChart {
  const n = months.length;
  const maxPaise = Math.max(1, ...months.flatMap((m) => [m.incomePaise, m.expensePaise]));
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const xOf = (i: number) => pad.left + (n === 1 ? plotW / 2 : (plotW * i) / (n - 1));
  const yOf = (paise: number) => pad.top + plotH - (paise / maxPaise) * plotH;
  const round = (v: number) => Math.round(v * 10) / 10;

  const points: InOutPoint[] = months.map((m, i) => ({
    month: m.month,
    x: round(xOf(i)),
    inY: round(yOf(m.incomePaise)),
    outY: round(yOf(m.expensePaise)),
    inPaise: m.incomePaise,
    outPaise: m.expensePaise,
    ratePct: m.incomePaise > 0 ? Math.round(((m.incomePaise - m.expensePaise) / m.incomePaise) * 100) : null,
  }));

  const path = (key: "inY" | "outY") => points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p[key]}`).join(" ");

  const bands: InOutBand[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const aKept = a.inPaise >= a.outPaise;
    const bKept = b.inPaise >= b.outPaise;
    if (aKept !== bKept) continue;
    bands.push({ points: `${a.x},${a.inY} ${b.x},${b.inY} ${b.x},${b.outY} ${a.x},${a.outY}`, kept: aKept });
  }

  return { points, inPath: path("inY"), outPath: path("outY"), bands, keptPaise: months.reduce((s, m) => s + m.incomePaise - m.expensePaise, 0) };
}

export interface MovedItem {
  name: string;
  deltaPaise: number;
  currentPaise: number;
  previousPaise: number;
}

/** The categories whose spending changed most, biggest change first, ignoring changes of nothing. */
export function movedItems(moved: MonthlyView["moved"], limit = 6): MovedItem[] {
  return moved.rows
    .map((r) => ({ name: r.name, deltaPaise: r.currentPaise - r.previousPaise, currentPaise: r.currentPaise, previousPaise: r.previousPaise }))
    .filter((r) => r.deltaPaise !== 0)
    .sort((a, b) => Math.abs(b.deltaPaise) - Math.abs(a.deltaPaise))
    .slice(0, limit);
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

/** "October" for "2026-10". */
export function monthName(key: string): string {
  return MONTH_NAMES[Number(key.slice(5, 7)) - 1] ?? key;
}
