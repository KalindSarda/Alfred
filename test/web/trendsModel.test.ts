import { describe, expect, it } from "vitest";
import { inOutChart, monthName, movedItems } from "../../web/src/trendsModel";

const month = (m: string, i: number, e: number) => ({ month: m, from: `${m}-01`, to: `${m}-28`, incomePaise: i, expensePaise: e });

describe("inOutChart", () => {
  it("scales both lines on one axis and gives each month a savings rate", () => {
    const c = inOutChart([month("2026-09", 100_00, 60_00), month("2026-10", 100_00, 40_00)], 200, 100, { left: 0, right: 0, top: 0, bottom: 0 });
    expect(c.points[0]).toMatchObject({ x: 0, inY: 0, outY: 40, ratePct: 40 });
    expect(c.points[1]).toMatchObject({ x: 200, inY: 0, outY: 60, ratePct: 60 });
    expect(c.bands).toHaveLength(1);
    expect(c.bands[0]!.kept).toBe(true);
    expect(c.keptPaise).toBe(100_00);
  });

  it("has no rate for a month with no income and leaves a crossing stretch unfilled", () => {
    const c = inOutChart([month("2026-08", 0, 50_00), month("2026-09", 100_00, 60_00)], 200, 100);
    expect(c.points[0]!.ratePct).toBeNull();
    expect(c.bands).toHaveLength(0);
  });
});

describe("movedItems", () => {
  it("lists the biggest changes first and skips unchanged categories", () => {
    const items = movedItems({
      month: "2026-10",
      previousMonth: "2026-09",
      from: "2026-10-01",
      previousFrom: "2026-09-01",
      previousTo: "2026-09-30",
      days: 27,
      rows: [
        { categoryId: "a", name: "Food", currentPaise: 500_00, previousPaise: 400_00 },
        { categoryId: "b", name: "Fuel", currentPaise: 100_00, previousPaise: 900_00 },
        { categoryId: "c", name: "Rent", currentPaise: 1_000_00, previousPaise: 1_000_00 },
      ],
    });
    expect(items.map((i) => [i.name, i.deltaPaise])).toEqual([["Fuel", -800_00], ["Food", 100_00]]);
  });
});

describe("monthName", () => {
  it("names the month", () => {
    expect(monthName("2026-10")).toBe("October");
  });
});
