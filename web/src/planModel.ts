import { addDays, parseIstDate, shiftMonth } from "../../src/domain/dates";
import { coastNumber, fireNumber, monthsToFire, progressPct, requiredSaving } from "../../src/domain/fire";
import type { BudgetItem, FoundationRow, Goal, RecurringRule } from "./api";
import { glance, rupees } from "./format";
import { CATEGORY_SET, categoryColor } from "./homeModel";
import type { DataColor } from "./mosaic";

export interface BandSegment {
  key: "needs" | "wants" | "saved";
  label: string;
  /** The real share, in percent of income. */
  pct: number;
  /** The drawn share of the bar, in percent. Widths of all segments add up to 100. */
  width: number;
  /** True when the segment is wide enough to carry its own label; otherwise the label goes under the bar. */
  labelInside: boolean;
}

const FIT_PCT = 20;
const SLIVER_PCT = 10;

/**
 * Widths for the Needs / Wants / Saved bar. They add up to 100. A segment narrower than FIT_PCT cannot hold its label, so it is
 * drawn as a sliver and its label is shown under the bar instead of being clipped.
 */
export function bandSegments(needs: number, wants: number, saved: number): BandSegment[] {
  const raw = [
    { key: "needs" as const, label: "Needs", pct: Math.max(0, needs) },
    { key: "wants" as const, label: "Wants", pct: Math.max(0, wants) },
    { key: "saved" as const, label: "Saved", pct: Math.max(0, saved) },
  ].filter((s) => s.pct > 0);
  const total = raw.reduce((sum, s) => sum + s.pct, 0);
  if (total === 0) return [];

  const slivers = new Set<string>();
  let widths = new Map<string, number>();
  for (let pass = 0; pass < 3; pass++) {
    const fixed = slivers.size * SLIVER_PCT;
    const rest = raw.filter((s) => !slivers.has(s.key));
    const restTotal = rest.reduce((sum, s) => sum + s.pct, 0);
    widths = new Map();
    for (const s of raw) widths.set(s.key, slivers.has(s.key) ? SLIVER_PCT : ((100 - fixed) * s.pct) / restTotal);
    const narrow = rest.filter((s) => (widths.get(s.key) ?? 0) < FIT_PCT && rest.length > 1);
    if (narrow.length === 0) break;
    for (const s of narrow) slivers.add(s.key);
  }
  return raw.map((s) => ({ ...s, width: widths.get(s.key) ?? 0, labelInside: !slivers.has(s.key) }));
}

/** Whole rupees below `capPaise` (so ₹9,840 stays readable), the compact form above it. */
function plain(paise: number, capPaise: number): string {
  return Math.abs(paise) < capPaise ? rupees(Math.round(paise / 100) * 100) : glance(paise);
}

export interface BudgetTile {
  categoryId: string;
  name: string;
  color: DataColor;
  /** How full the tile is, 0 to 100. */
  fillPct: number;
  /** Where an even pace would be today, 0 to 100 (from the bottom). */
  pacePct: number;
  over: boolean;
  value: string;
  /** "₹160 left of ₹10K", or "of ₹10K" after the over pill when over. */
  caption: string;
  overText: string | null;
}

/** Whole days from `from` to `to`, counting both ends. */
function daysInclusive(from: string, to: string): number {
  let n = 1;
  for (let d = from; d < to && n < 400; d = addDays(d, 1)) n++;
  return n;
}

/** Share of the budget period that has gone by today, 0 to 100, counting today as used. */
export function periodElapsedPct(from: string, to: string, today: string): number {
  if (today <= from) return Math.round((1 / daysInclusive(from, to)) * 100);
  if (today >= to) return 100;
  return Math.round((daysInclusive(from, today) / daysInclusive(from, to)) * 100);
}

/** Days left in the period including today; 0 once it is over. */
export function daysLeftIn(to: string, today: string): number {
  if (today > to) return 0;
  return daysInclusive(today, to);
}

export const BUDGET_INK_AT = { top: 95, mid: 55, bottom: 28 } as const;

/** Picks the budget tile text colour: the category's ink only once the liquid safely covers that band. */
export const budgetTileInk = (fillPct: number, coveredFrom: number, color: DataColor): string =>
  fillPct >= coveredFrom ? `var(--tile-${color}-ink)` : "var(--ink)";

export function budgetTile(item: BudgetItem, period: { from: string; to: string }, today: string): BudgetTile {
  const over = item.spentPaise > item.limitPaise;
  const limit = item.limitPaise > 0 ? item.limitPaise : 1;
  return {
    categoryId: item.categoryId,
    name: item.categoryName,
    color: over ? "red" : categoryColor(item.categoryName),
    fillPct: Math.min(100, Math.round((item.spentPaise / limit) * 100)),
    pacePct: periodElapsedPct(period.from, period.to, today),
    over,
    value: plain(item.spentPaise, 1_00_000_00),
    caption: over ? `of ${glance(item.limitPaise)}` : `${plain(item.remainingPaise, 10_000_00)} left of ${glance(item.limitPaise)}`,
    overText: over ? `${plain(item.spentPaise - item.limitPaise, 10_000_00)} over` : null,
  };
}

/** What active recurring rules take out of the bank in a typical month (expenses and investments; weekly x 52/12, yearly / 12). */
export function monthlyOutPaise(rules: readonly Pick<RecurringRule, "type" | "status" | "frequency" | "amountPaise">[]): number {
  let total = 0;
  for (const r of rules) {
    if (r.status !== "active" || (r.type !== "expense" && r.type !== "investment")) continue;
    total += r.frequency === "weekly" ? (r.amountPaise * 52) / 12 : r.frequency === "yearly" ? r.amountPaise / 12 : r.amountPaise;
  }
  return Math.round(total);
}

/** Biggest first; paused and ended rules after the active ones. */
export function sortRecurring<T extends Pick<RecurringRule, "status" | "amountPaise">>(rules: readonly T[]): T[] {
  const rank = (r: T) => (r.status === "active" ? 0 : 1);
  return [...rules].sort((a, b) => rank(a) - rank(b) || b.amountPaise - a.amountPaise);
}

export interface FoundationShow {
  /** A tick: only when the step is done and its bar is full. */
  tick: boolean;
  /** The text on the right when there is no tick: the percentage, or a dash when there is nothing to measure. */
  text: string;
  /** Bar fill, 0 to 100. */
  fillPct: number;
  focus: boolean;
}

/** What a foundations row shows. A step that is "ok" with nothing to measure (no medical amount set) gets a dash, not a tick. */
export function foundationShow(r: Pick<FoundationRow, "pct" | "status">): FoundationShow {
  const fillPct = r.pct === null ? 0 : Math.max(0, Math.min(100, Math.round(r.pct)));
  const tick = r.status === "ok" && r.pct !== null && fillPct >= 100;
  return { tick, text: tick ? "✓" : r.pct === null ? "—" : `${fillPct}%`, fillPct, focus: r.status === "attention" };
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

/** "May" for a month this year, "May 2027" later, for a date `months` months after `today`. */
export function monthsFromNow(today: string, months: number): string {
  const { year, month } = parseIstDate(today);
  const t = shiftMonth(year, month, months);
  const name = MONTH_NAMES[t.month - 1] ?? "";
  return t.year === year ? name : `${name} ${t.year}`;
}

export const GOAL_RING_COLORS: readonly DataColor[] = ["teal", "orange", "purple", "coral"];
const RING_START = 84;
const RING_STEP = 18;

export interface GoalRing {
  id: string;
  name: string;
  color: DataColor;
  /** 0 to 100. */
  pct: number;
  /** Radius in a 200 x 200 box, outermost first. */
  r: number;
}

/** One ring per active goal, up to four, each in its own data colour; further goals are only listed. */
export function goalRings(goals: readonly Pick<Goal, "id" | "name" | "progressPct">[]): GoalRing[] {
  return goals.slice(0, GOAL_RING_COLORS.length).map((g, i) => ({
    id: g.id,
    name: g.name,
    color: GOAL_RING_COLORS[i] ?? "gray",
    pct: Math.max(0, Math.min(100, Math.round(g.progressPct))),
    r: RING_START - i * RING_STEP,
  }));
}

export interface FreedomInput {
  corpusPaise: number;
  monthlySavingPaise: number;
  stepupBp: number;
  returnBp: number;
  inflationBp: number;
  monthlySpendPaise: number;
  withdrawalRateBp: number;
  ageNow: number | null;
  targetAge: number | null;
}

export interface FreedomResult {
  numberPaise: number;
  /** Months until the number is reached; 0 when already there; null when not within 60 years. */
  months: number | null;
  /** The calendar year it happens in. */
  year: number | null;
  progressPct: number | null;
  /** Enough today to stop saving and still get there by the target age; null without both ages. */
  coastPaise: number | null;
  /** The monthly saving that gets you there in 20 years; null when out of reach. */
  saving20Paise: number | null;
}

/** The calendar year `months` months after `today`. */
export function yearAfter(today: string, months: number): number {
  const { year, month } = parseIstDate(today);
  return shiftMonth(year, month, months).year;
}

/** The Future tab's live figures, from the same domain maths the server uses, so a slider moves them without a request. */
export function freedomProjection(i: FreedomInput, today: string): FreedomResult {
  const input = {
    corpusPaise: i.corpusPaise,
    monthlySavingPaise: i.monthlySavingPaise,
    stepupBp: i.stepupBp,
    returnBp: i.returnBp,
    inflationBp: i.inflationBp,
    monthlySpendPaise: i.monthlySpendPaise,
    withdrawalRateBp: i.withdrawalRateBp,
  };
  const numberPaise = fireNumber(i.monthlySpendPaise, i.withdrawalRateBp);
  const months = monthsToFire(input);
  const toTarget = i.ageNow !== null && i.targetAge !== null ? (i.targetAge - i.ageNow) * 12 : null;
  return {
    numberPaise,
    months,
    year: months === null ? null : yearAfter(today, months),
    progressPct: progressPct(i.corpusPaise, numberPaise),
    coastPaise: coastNumber(input, toTarget),
    saving20Paise: requiredSaving(input, 240),
  };
}

/** Gives each budget tile its own category colour without repeating in one view; an over-budget tile stays red. */
export function spreadTileColors<T extends { color: DataColor }>(tiles: readonly T[]): T[] {
  const used = new Set<DataColor>();
  return tiles.map((t) => {
    if (t.color === "red") return t;
    let color = CATEGORY_SET.includes(t.color) ? t.color : CATEGORY_SET[0]!;
    if (used.has(color)) {
      const start = CATEGORY_SET.indexOf(color);
      for (let step = 1; step < CATEGORY_SET.length; step++) {
        const next = CATEGORY_SET[(start + step) % CATEGORY_SET.length]!;
        if (!used.has(next)) {
          color = next;
          break;
        }
      }
    }
    used.add(color);
    return color === t.color ? t : { ...t, color };
  });
}
