import { describe, expect, it } from "vitest";
import {
  buildInMosaicItems,
  buildOutMosaicItems,
  buildWaterfallSteps,
  buildWeekStrip,
  categoryColor,
  heatmapOpacity,
  needsSentence,
  twoWeekHeatmapRange,
} from "../../web/src/homeModel";
import type { BudgetItem, Cashflow, Commitment } from "../../web/src/api";

const sampleCashflow: Cashflow = {
  period: { key: "cycle", from: "2026-11-01", to: "2026-11-30" },
  groupBy: "category",
  incomePaise: 100_000_00,
  expensePaise: 60_000_00,
  surplusPaise: 40_000_00,
  income: [
    { key: "sal", categoryId: "sal", name: "Salary", amountPaise: 95_000_00, pctOfIncome: 95 },
    { key: "int", categoryId: "int", name: "Interest", amountPaise: 5_000_00, pctOfIncome: 5 },
  ],
  expenses: [
    { key: "rent", categoryId: "rent", name: "Rent", amountPaise: 25_000_00, pctOfIncome: 25 },
    { key: "food", categoryId: "food", name: "Food & Dining", amountPaise: 12_000_00, pctOfIncome: 12 },
    { key: "groc", categoryId: "groc", name: "Groceries", amountPaise: 10_000_00, pctOfIncome: 10 },
    { key: "shop", categoryId: "shop", name: "Shopping", amountPaise: 8_000_00, pctOfIncome: 8 },
    { key: "subs", categoryId: "subs", name: "Subscriptions", amountPaise: 3_000_00, pctOfIncome: 3 },
    { key: "none", categoryId: null, name: "Uncategorized", amountPaise: 2_000_00, pctOfIncome: 2 },
  ],
};

describe("homeModel", () => {
  it("maps design system category colours and falls back deterministically", () => {
    expect(categoryColor("Rent")).toBe("indigo");
    expect(categoryColor("Food & Dining")).toBe("orange");
    expect(categoryColor("Groceries")).toBe("lime");
    expect(categoryColor("Cashback")).toBe("mint");
    expect(categoryColor("Custom Bucket")).toBe(categoryColor("custom bucket"));
  });

  it("keeps blue, red and green for meaning and never repeats a colour in one view", () => {
    const out = buildOutMosaicItems(sampleCashflow).filter((i) => i.key !== "kept");
    const colours = out.map((i) => i.color);
    expect(new Set(colours).size).toBe(colours.length);
    for (const c of colours) expect(["blue", "red", "green"]).not.toContain(c);
    expect(buildOutMosaicItems(sampleCashflow).at(-1)?.color).toBe("green");
  });

  it("builds Out mosaic items with a solid Left to spend tile when surplus > 0", () => {
    const out = buildOutMosaicItems(sampleCashflow);
    expect(out.at(-1)).toMatchObject({ key: "kept", label: "Left to spend", paise: 40_000_00, variant: "kept" });
    expect(out.find((x) => x.key === "none")?.categoryId).toBe("none");

    const inItems = buildInMosaicItems(sampleCashflow);
    expect(inItems.map((i) => i.label)).toEqual(["Salary", "Interest"]);
  });

  it("captions tiles: budget share, Over pill, else share of what came in", () => {
    const budget = (categoryId: string, limitPaise: number): BudgetItem => ({
      categoryId, categoryName: categoryId, limitPaise, spentPaise: 0, remainingPaise: 0, pct: 0, status: "ok",
    });
    const out = buildOutMosaicItems(sampleCashflow, [budget("rent", 25_500_00), budget("food", 9_000_00)]);
    expect(out.find((x) => x.key === "rent")).toMatchObject({ sub: "98% of budget" });
    expect(out.find((x) => x.key === "rent")?.subTone).toBeUndefined();
    expect(out.find((x) => x.key === "food")).toMatchObject({ sub: "Over · 133%", subTone: "over" });
    expect(out.find((x) => x.key === "groc")?.sub).toBe("10% of what came in");
    expect(out.find((x) => x.key === "kept")?.sub).toBe("40% of what came in");
    // no budgets, no income: no caption (the tile falls back to its own percentage)
    expect(buildOutMosaicItems({ ...sampleCashflow, incomePaise: 0, surplusPaise: 0 }).every((x) => x.sub === undefined)).toBe(true);
  });

  it("spells the count of things that need you", () => {
    expect(needsSentence(0)).toBe("Nothing needs you");
    expect(needsSentence(1)).toBe("One thing needs you");
    expect(needsSentence(2)).toBe("Two things need you");
    expect(needsSentence(10)).toBe("Ten things need you");
    expect(needsSentence(11)).toBe("11 things need you");
  });

  it("builds Waterfall steps: Came in -> top 4 + Rest -> Kept", () => {
    const wf = buildWaterfallSteps(sampleCashflow);
    expect(wf.steps.map((s) => s.label)).toEqual([
      "Came in",
      "Rent",
      "Food & Dining",
      "Groceries",
      "Shopping",
      "Rest",
      "Kept",
    ]);
    expect(wf.steps[0]).toMatchObject({ fromPaise: 0, toPaise: 100_000_00 });
    expect(wf.steps[5]).toMatchObject({ label: "Rest", amountPaise: 5_000_00, fromPaise: 45_000_00, toPaise: 40_000_00 });
    expect(wf.steps[6]).toMatchObject({ label: "Kept", amountPaise: 40_000_00, kind: "kept" });
  });

  it("builds 7-day Week strip with salary day highlighted", () => {
    const commitments: Commitment[] = [
      { key: "r1", date: "2026-12-01", title: "Netflix", amountPaise: 649_00, source: "recurring", accountId: null, accountName: null, accountKind: null, counted: false },
      { key: "l1", date: "2026-12-03", title: "Car EMI", amountPaise: 14_820_00, source: "loan", accountId: null, accountName: null, accountKind: null, counted: false },
    ];
    const strip = buildWeekStrip(commitments, "2026-12-01", "2026-12-05", "salary");
    expect(strip).toHaveLength(7);
    expect(strip[0]).toMatchObject({ date: "2026-12-01", weekday: "Tue", dayNum: 1, outPaise: 649_00, isSalaryDay: false });
    expect(strip[2]).toMatchObject({ date: "2026-12-03", outPaise: 14_820_00 });
    expect(strip[4]).toMatchObject({ date: "2026-12-05", isSalaryDay: true });
  });

  it("computes Monday-first 2-week heatmap range and opacity scaling", () => {
    // 2026-12-01 is Tuesday -> this week Mon is 2026-11-30, Sun is 2026-12-06; previous Mon is 2026-11-23
    expect(twoWeekHeatmapRange("2026-12-01")).toEqual({ from: "2026-11-23", to: "2026-12-06" });
    expect(heatmapOpacity(0, 1000)).toBe(0);
    expect(heatmapOpacity(1000, 1000)).toBe(1);
    expect(heatmapOpacity(200, 1000)).toBeGreaterThan(0.2);
  });
});
