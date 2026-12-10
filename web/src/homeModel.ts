import { addDays, parseIstDate } from "../../src/domain/dates";
import { glance } from "./format";
import type { BudgetItem, Cashflow, CashflowRow, Commitment, DailySpendDay } from "./api";
import type { DataColor, MosaicItem } from "./mosaic";

const CATEGORY_COLORS: Record<string, DataColor> = {
  "bills & utilities": "teal",
  "rent": "indigo",
  "transport": "purple",
  "fuel": "coral",
  "shopping": "pink",
  "personal care": "purple",
  "food & dining": "orange",
  "entertainment": "mint",
  "travel": "yellow",
  "groceries": "lime",
  "education": "indigo",
  "health": "coral",
  "insurance": "teal",
  "subscriptions": "brown",
  "home & maintenance": "brown",
  "gifts & donations": "pink",
  "fees & charges": "yellow",
  "other": "mint",
  "uncategorized": "brown",
  "salary": "blue",
  "freelance": "purple",
  "other income": "indigo",
  "interest": "lime",
  "dividends": "lime",
  "cashback": "mint",
  "refunds": "teal",
  "repaid by others": "teal",
  "gifts received": "yellow",
};

/**
 * The category colours, in the order a free one is looked for. Blue (money in), red (over, owed) and green (left to spend)
 * are kept out on purpose, so a category never looks like a signal.
 */
export const CATEGORY_SET: readonly DataColor[] = ["coral", "orange", "yellow", "lime", "mint", "teal", "indigo", "purple", "pink", "brown"];
const PALETTE = CATEGORY_SET;

/** Gives each tile in a view its own colour: a category keeps its usual one unless a bigger tile already has it. */
export function spreadColors<T extends { color: DataColor; paise: number; variant?: string }>(items: T[]): T[] {
  const used = new Set<DataColor>();
  const bySize = [...items].filter((i) => i.variant !== "kept").sort((a, b) => b.paise - a.paise);
  for (const item of bySize) {
    if (CATEGORY_SET.includes(item.color) && used.has(item.color)) {
      const start = CATEGORY_SET.indexOf(item.color);
      for (let step = 1; step < CATEGORY_SET.length; step++) {
        const next = CATEGORY_SET[(start + step) % CATEGORY_SET.length]!;
        if (!used.has(next)) {
          item.color = next;
          break;
        }
      }
    }
    used.add(item.color);
  }
  return items;
}

/** Maps a category name to its Daylight data colour (design system §2.2), with deterministic fallback. */
export function categoryColor(name: string): DataColor {
  const key = name.trim().toLowerCase();
  if (CATEGORY_COLORS[key]) return CATEGORY_COLORS[key];
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length]!;
}

export interface HomeMosaicItem extends MosaicItem {
  categoryId: string | null;
  pctOfIncome: number;
}

/** Tile caption: "98% of budget" or "Over · 132%" when the category has a budget, else its share of income. */
function captionFor(
  r: CashflowRow,
  budgetOf: Map<string, BudgetItem>,
  ofIncome: (pct: number) => string | undefined,
): { sub?: string; subTone?: "over" } {
  const budget = r.categoryId ? budgetOf.get(r.categoryId) : undefined;
  if (budget && budget.limitPaise > 0) {
    const pct = Math.round((r.amountPaise / budget.limitPaise) * 100);
    return pct > 100 ? { sub: `Over · ${pct}%`, subTone: "over" } : { sub: `${pct}% of budget` };
  }
  const sub = ofIncome(r.pctOfIncome);
  return sub ? { sub } : {};
}

/** Builds Home's "Out" mosaic items: expense categories + a solid green "Left to spend" tile when surplus > 0. */
export function buildOutMosaicItems(cashflow: Cashflow, budgets: readonly BudgetItem[] = []): HomeMosaicItem[] {
  const budgetOf = new Map(budgets.map((b) => [b.categoryId, b]));
  const ofIncome = (pct: number) => (cashflow.incomePaise > 0 && pct > 0 ? `${Math.round(pct)}% of what came in` : undefined);
  const items: HomeMosaicItem[] = spreadColors(cashflow.expenses
    .filter((r) => r.amountPaise > 0)
    .map((r) => ({
      key: r.key,
      label: r.name,
      paise: r.amountPaise,
      color: categoryColor(r.name),
      categoryId: r.categoryId ?? "none",
      pctOfIncome: r.pctOfIncome,
      ...captionFor(r, budgetOf, ofIncome),
    })));

  if (cashflow.surplusPaise > 0) {
    const keptSub = ofIncome(cashflow.incomePaise > 0 ? (cashflow.surplusPaise / cashflow.incomePaise) * 100 : 0);
    const keptCaption = keptSub ? { sub: keptSub } : {};
    items.push({
      key: "kept",
      label: "Left to spend",
      paise: cashflow.surplusPaise,
      color: "green",
      variant: "kept",
      categoryId: null,
      pctOfIncome: cashflow.incomePaise > 0 ? Math.round((cashflow.surplusPaise / cashflow.incomePaise) * 1000) / 10 : 0,
      ...keptCaption,
    });
  }
  return items;
}

/** Builds Home's "In" mosaic items: income sources. */
export function buildInMosaicItems(cashflow: Cashflow): HomeMosaicItem[] {
  return spreadColors(cashflow.income
    .filter((r) => r.amountPaise > 0)
    .map((r) => ({
      key: r.key,
      label: r.name,
      paise: r.amountPaise,
      color: categoryColor(r.name),
      categoryId: r.categoryId ?? "none",
      pctOfIncome: r.pctOfIncome,
    })));
}

export interface WaterfallStep {
  id: string;
  label: string;
  amountPaise: number;
  /** Baseline-relative start and end in paise (for bar height & vertical position). */
  fromPaise: number;
  toPaise: number;
  kind: "in" | "out" | "kept";
  color: DataColor;
}

/**
 * Computes the month Waterfall ("Flow" switch, design system §5.7):
 * Came in (blue) -> top 4 expense categories + Rest stepping down -> Left to spend (green) if surplus > 0.
 */
export function buildWaterfallSteps(cashflow: Cashflow): { steps: WaterfallStep[]; maxPaise: number; summary: string } {
  const steps: WaterfallStep[] = [];
  const income = cashflow.incomePaise;
  if (income > 0) {
    steps.push({ id: "in", label: "Came in", amountPaise: income, fromPaise: 0, toPaise: income, kind: "in", color: "blue" });
  }

  const positive = cashflow.expenses.filter((r) => r.amountPaise > 0);
  const top = positive.slice(0, 4);
  const restTotal = positive.slice(4).reduce((s, r) => s + r.amountPaise, 0);

  let cursor = income;
  const rows: { id: string; label: string; amountPaise: number; color: DataColor }[] = top.map((r: CashflowRow) => ({
    id: r.key,
    label: r.name,
    amountPaise: r.amountPaise,
    color: categoryColor(r.name),
  }));
  if (restTotal > 0) {
    rows.push({ id: "rest", label: "Rest", amountPaise: restTotal, color: "gray" });
  }

  for (const r of rows) {
    const next = Math.max(0, cursor - r.amountPaise);
    steps.push({
      id: r.id,
      label: r.label,
      amountPaise: r.amountPaise,
      fromPaise: cursor,
      toPaise: next,
      kind: "out",
      color: r.color,
    });
    cursor = next;
  }

  if (cashflow.surplusPaise > 0) {
    steps.push({
      id: "kept",
      label: "Kept",
      amountPaise: cashflow.surplusPaise,
      fromPaise: 0,
      toPaise: cashflow.surplusPaise,
      kind: "kept",
      color: "green",
    });
  }

  const maxPaise = Math.max(1, income, cashflow.expensePaise);
  const summary =
    income > 0
      ? `Came in ${glance(income)}, spent ${glance(cashflow.expensePaise)}, ${
          cashflow.surplusPaise >= 0 ? `kept ${glance(cashflow.surplusPaise)}` : `short by ${glance(-cashflow.surplusPaise)}`
        }.`
      : `Spent ${glance(cashflow.expensePaise)} this month.`;

  return { steps, maxPaise, summary };
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function weekdayOf(date: string): string {
  const { year, month, day } = parseIstDate(date);
  const idx = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return WEEKDAYS[idx]!;
}

export interface WeekStripDay {
  date: string;
  weekday: string;
  dayNum: number;
  outPaise: number;
  items: Commitment[];
  isSalaryDay: boolean;
}

/** Builds the 7-day "Before salary" strip starting today (design system §5.10). */
export function buildWeekStrip(
  items: readonly Commitment[],
  today: string,
  untilDate: string,
  basis: "salary" | "month",
): WeekStripDay[] {
  const byDate = new Map<string, Commitment[]>();
  for (const item of items) {
    const list = byDate.get(item.date) ?? [];
    list.push(item);
    byDate.set(item.date, list);
  }

  const days: WeekStripDay[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(today, i);
    const dayItems = byDate.get(date) ?? [];
    const outPaise = dayItems.reduce((s, c) => s + c.amountPaise, 0);
    days.push({
      date,
      weekday: weekdayOf(date),
      dayNum: parseIstDate(date).day,
      outPaise,
      items: dayItems,
      isSalaryDay: basis === "salary" && date === untilDate,
    });
  }
  return days;
}

/**
 * Returns the Monday-first 14-day window ending on the Sunday of today's week
 * (so the 2-week compact heatmap on Home always aligns cleanly Mon–Sun).
 */
export function twoWeekHeatmapRange(today: string): { from: string; to: string } {
  const { year, month, day } = parseIstDate(today);
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Sun..6=Sat
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  const thisMonday = addDays(today, mondayOffset);
  return {
    from: addDays(thisMonday, -7),
    to: addDays(thisMonday, 6),
  };
}

/** Orange opacity for a daily spend cell in the calendar heatmap (0 for zero-spend days). */
export function heatmapOpacity(spendPaise: number, maxSpendPaise: number): number {
  if (spendPaise <= 0 || maxSpendPaise <= 0) return 0;
  return Math.round((0.22 + 0.78 * Math.min(1, spendPaise / maxSpendPaise)) * 100) / 100;
}

export function heatmapSummary(days: readonly DailySpendDay[], today: string): string {
  const pastOrToday = days.filter((d) => d.date <= today);
  const zeroDays = pastOrToday.filter((d) => d.spendPaise === 0).length;
  return `Last 14 days: ${zeroDays} no-spend ${zeroDays === 1 ? "day" : "days"} out of ${pastOrToday.length}.`;
}

const NUMBER_WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"] as const;

/** "Two things need you", spelled to ten, digits above. No trailing full stop. */
export function needsSentence(n: number): string {
  if (n <= 0) return "Nothing needs you";
  if (n === 1) return "One thing needs you";
  return `${NUMBER_WORDS[n] ?? n} things need you`;
}
