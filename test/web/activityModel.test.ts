import { describe, expect, it } from "vitest";
import { activityDayLabel, dayNetPaise, netText } from "../../web/src/activityModel";

describe("activityDayLabel", () => {
  it("names today and yesterday, then the weekday and date", () => {
    expect(activityDayLabel("2026-12-04", "2026-12-04")).toBe("Today");
    expect(activityDayLabel("2026-12-03", "2026-12-04")).toBe("Yesterday");
    expect(activityDayLabel("2026-11-25", "2026-12-04")).toBe("Wed, 25 Nov");
  });
});

describe("dayNetPaise", () => {
  it("is income minus spending and ignores movements", () => {
    expect(
      dayNetPaise([
        { type: "expense", amountPaise: 55_200 },
        { type: "income", amountPaise: 10_000 },
        { type: "transfer", amountPaise: 999_999 },
        { type: "investment", amountPaise: 500_000 },
      ]),
    ).toBe(-45_200);
  });
});

describe("netText", () => {
  const f = (p: number) => `₹${p / 100}`;
  it("signs the figure and hides zero", () => {
    expect(netText(-55_200, f)).toBe("−₹552");
    expect(netText(699_400, f)).toBe("+₹6994");
    expect(netText(0, f)).toBe("");
  });
});
