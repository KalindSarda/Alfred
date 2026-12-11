import { describe, expect, it } from "vitest";
import type { BudgetItem } from "../../web/src/api";
import { bandSegments, freedomProjection, yearAfter, goalRings, budgetTile, daysLeftIn, foundationShow, monthlyOutPaise, monthsFromNow, periodElapsedPct, sortRecurring } from "../../web/src/planModel";

const item = (spentPaise: number, limitPaise: number, name = "Food & Dining"): BudgetItem => ({
  categoryId: "c1",
  categoryName: name,
  limitPaise,
  spentPaise,
  remainingPaise: limitPaise - spentPaise,
  pct: (spentPaise / limitPaise) * 100,
  status: spentPaise > limitPaise ? "over" : "ok",
});

describe("bandSegments", () => {
  it("adds up to 100 and keeps labels inside when every band is wide", () => {
    const s = bandSegments(50, 30, 20);
    expect(s.reduce((n, x) => n + x.width, 0)).toBeCloseTo(100);
    expect(s.every((x) => x.labelInside)).toBe(true);
    expect(s[0]!.width).toBeCloseTo(50);
  });
  it("draws a thin band as a sliver and moves its label under the bar", () => {
    const s = bandSegments(70, 25, 5);
    const saved = s.find((x) => x.key === "saved")!;
    expect(saved.labelInside).toBe(false);
    expect(saved.width).toBe(10);
    expect(s.reduce((n, x) => n + x.width, 0)).toBeCloseTo(100);
    expect(s.filter((x) => x.labelInside).every((x) => x.width >= 20)).toBe(true);
  });
  it("skips empty bands, handles a single band and no data", () => {
    expect(bandSegments(60, 0, 40).map((x) => x.key)).toEqual(["needs", "saved"]);
    expect(bandSegments(100, 0, 0)).toMatchObject([{ key: "needs", width: 100, labelInside: true }]);
    expect(bandSegments(0, 0, 0)).toEqual([]);
  });
  it("normalises when the shares do not add to 100", () => {
    const s = bandSegments(40, 20, 10);
    expect(s.reduce((n, x) => n + x.width, 0)).toBeCloseTo(100);
  });
});

describe("budget tiles", () => {
  const period = { from: "2026-12-01", to: "2026-12-31" };
  it("shows value, what is left and the fill", () => {
    const t = budgetTile(item(9_840_00, 10_000_00), period, "2026-12-26");
    expect(t).toMatchObject({ value: "₹9,840", caption: "₹160 left of ₹10K", fillPct: 98, over: false, overText: null });
  });
  it("turns red with an over pill when spending passes the limit", () => {
    const t = budgetTile(item(7_900_00, 6_000_00, "Shopping"), period, "2026-12-10");
    expect(t).toMatchObject({ over: true, color: "red", fillPct: 100, overText: "₹1,900 over", caption: "of ₹6K" });
  });
  it("places the even-pace line by days gone", () => {
    expect(periodElapsedPct("2026-12-01", "2026-12-31", "2026-12-01")).toBe(3);
    expect(periodElapsedPct("2026-12-01", "2026-12-31", "2026-12-16")).toBe(52);
    expect(periodElapsedPct("2026-12-01", "2026-12-31", "2026-12-31")).toBe(100);
    expect(periodElapsedPct("2026-12-01", "2026-12-31", "2027-01-05")).toBe(100);
    expect(daysLeftIn("2026-12-31", "2026-12-26")).toBe(6);
    expect(daysLeftIn("2026-12-31", "2027-01-02")).toBe(0);
  });
});

describe("recurring", () => {
  const rule = (type: "expense" | "income" | "investment" | "contribution", amountPaise: number, frequency: "weekly" | "monthly" | "yearly" = "monthly", status: "active" | "paused" | "ended" = "active") => ({
    type, amountPaise, frequency, status,
  });
  it("adds up a typical month of money going out", () => {
    expect(monthlyOutPaise([rule("expense", 15_000_00), rule("investment", 5_000_00), rule("income", 90_000_00), rule("contribution", 3_000_00)])).toBe(20_000_00);
    expect(monthlyOutPaise([rule("expense", 12_000_00, "yearly"), rule("expense", 100_00, "weekly")])).toBe(1_000_00 + Math.round((100_00 * 52) / 12));
    expect(monthlyOutPaise([rule("expense", 5_000_00, "monthly", "paused")])).toBe(0);
  });
  it("sorts by amount with paused rules last", () => {
    const sorted = sortRecurring([rule("expense", 500_00), rule("expense", 900_00, "monthly", "paused"), rule("income", 5_000_00), rule("expense", 1_000_00)]);
    expect(sorted.map((r) => r.amountPaise)).toEqual([5_000_00, 1_000_00, 500_00, 900_00]);
  });
});

describe("foundations rows", () => {
  it("ticks only a full bar", () => {
    expect(foundationShow({ pct: 100, status: "ok" })).toMatchObject({ tick: true, text: "✓", fillPct: 100, focus: false });
    expect(foundationShow({ pct: 140, status: "ok" }).fillPct).toBe(100);
    expect(foundationShow({ pct: 62.4, status: "building" })).toMatchObject({ tick: false, text: "62%", fillPct: 62 });
  });
  it("shows a dash, not a tick, when there is nothing to measure (no medical amount)", () => {
    expect(foundationShow({ pct: null, status: "ok" })).toMatchObject({ tick: false, text: "—", fillPct: 0 });
    expect(foundationShow({ pct: 0, status: "ok" })).toMatchObject({ tick: false, text: "0%" });
  });
  it("marks the attention row as the focus", () => {
    expect(foundationShow({ pct: 30, status: "attention" }).focus).toBe(true);
  });
  it("names the month a goal would be reached", () => {
    expect(monthsFromNow("2026-12-03", 5)).toBe("May 2027");
    expect(monthsFromNow("2026-01-15", 4)).toBe("May");
  });
});

describe("goal rings", () => {
  const goal = (id: string, progressPct: number) => ({ id, name: id, progressPct });
  it("makes one ring per goal, outermost first, up to four", () => {
    const rings = goalRings([goal("a", 62), goal("b", 140), goal("c", -3), goal("d", 10), goal("e", 50)]);
    expect(rings.map((r) => r.id)).toEqual(["a", "b", "c", "d"]);
    expect(rings.map((r) => r.pct)).toEqual([62, 100, 0, 10]);
    expect(rings.map((r) => r.r)).toEqual([84, 66, 48, 30]);
    expect(new Set(rings.map((r) => r.color)).size).toBe(4);
    expect(rings.some((r) => r.color === "blue" || r.color === "green")).toBe(false);
  });
  it("is empty without goals", () => {
    expect(goalRings([])).toEqual([]);
  });
});

describe("freedom projection", () => {
  const base = { corpusPaise: 10_00_000_00, monthlySavingPaise: 50_000_00, stepupBp: 0, returnBp: 1000, inflationBp: 600, monthlySpendPaise: 60_000_00, withdrawalRateBp: 350, ageNow: 30, targetAge: 50 };
  it("matches the server's domain functions for the same assumptions", () => {
    const r = freedomProjection(base, "2026-12-03");
    expect(r.numberPaise).toBe(Math.round((60_000_00 * 12 * 10_000) / 350));
    expect(r.months).not.toBeNull();
    expect(r.year).toBe(yearAfter("2026-12-03", r.months as number));
    expect(r.coastPaise).not.toBeNull();
  });
  it("moves the date when saving or spending change", () => {
    const now = freedomProjection(base, "2026-12-03");
    const more = freedomProjection({ ...base, monthlySavingPaise: 100_000_00 }, "2026-12-03");
    const lean = freedomProjection({ ...base, monthlySpendPaise: 40_000_00 }, "2026-12-03");
    expect(more.months as number).toBeLessThan(now.months as number);
    expect(lean.months as number).toBeLessThan(now.months as number);
    expect(lean.numberPaise).toBeLessThan(now.numberPaise);
  });
  it("gives no year when it is out of reach, and no coast number without ages", () => {
    const never = freedomProjection({ ...base, monthlySavingPaise: 0, corpusPaise: 0, returnBp: 0, ageNow: null, targetAge: null }, "2026-12-03");
    expect(never.months).toBeNull();
    expect(never.year).toBeNull();
    expect(never.coastPaise).toBeNull();
  });
  it("counts years across a year end", () => {
    expect(yearAfter("2026-12-03", 1)).toBe(2027);
    expect(yearAfter("2026-12-03", 0)).toBe(2026);
    expect(yearAfter("2026-01-03", 24)).toBe(2028);
  });
});

describe("spreadTileColors", () => {
  it("keeps category colours without repeating in one view, never assigns blue or green, and keeps red only for over-budget tiles", async () => {
    const { spreadTileColors, budgetTile } = await import("../../web/src/planModel");
    const period = { from: "2026-12-01", to: "2026-12-31" };
    const tiles = [
      budgetTile(item(1_000_00, 5_000_00, "Food & Dining"), period, "2026-12-10"),
      budgetTile(item(1_000_00, 5_000_00, "Entertainment"), period, "2026-12-10"),
      budgetTile(item(1_000_00, 5_000_00, "Other"), period, "2026-12-10"), // also mint by default -> reassigned
      budgetTile(item(7_000_00, 5_000_00, "Shopping"), period, "2026-12-10"), // over -> stays red
      budgetTile(item(1_000_00, 5_000_00, "Salary"), period, "2026-12-10"), // blue in map -> never blue
    ];
    const out = spreadTileColors(tiles);
    expect(out[0]!.color).toBe("orange");
    expect(out[1]!.color).toBe("mint");
    expect(out[2]!.color).not.toBe("mint");
    expect(out[3]!.color).toBe("red");
    const nonRed = out.filter((t) => t.color !== "red").map((t) => t.color);
    expect(new Set(nonRed).size).toBe(nonRed.length);
    expect(nonRed.some((c) => c === "blue" || c === "green" || c === "red")).toBe(false);
  });
});

describe("budgetTileInk", () => {
  it("keeps unfilled-band labels on var(--ink) until the liquid safely covers them", async () => {
    const { BUDGET_INK_AT, budgetTileInk } = await import("../../web/src/planModel");
    expect(budgetTileInk(89, BUDGET_INK_AT.top, "blue")).toBe("var(--ink)");
    expect(budgetTileInk(96, BUDGET_INK_AT.top, "blue")).toBe("var(--tile-blue-ink)");
    expect(budgetTileInk(25, BUDGET_INK_AT.bottom, "orange")).toBe("var(--ink)");
    expect(budgetTileInk(40, BUDGET_INK_AT.bottom, "orange")).toBe("var(--tile-orange-ink)");
  });
});
