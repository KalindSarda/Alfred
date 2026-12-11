import { describe, expect, it } from "vitest";
import { buildInsightLines, type InsightFacts, median, monthsText } from "../src/alfred/insight";
import { formatRupeesBrief } from "../src/domain/money";

const facts = (over: Partial<InsightFacts> = {}): InsightFacts => ({
  today: "2026-10-27",
  months: [
    { incomePaise: 80_000_00, expensePaise: 50_000_00 },
    { incomePaise: 80_000_00, expensePaise: 52_000_00 },
    { incomePaise: 80_000_00, expensePaise: 40_000_00 },
  ],
  moved: [],
  runway: { months: 4.2, burnPaise: 30_000_00, liquidPaise: 126_000_00, solid: true, basedOnDays: 90 },
  investmentsPaise: 0,
  emergency: null,
  inHandPaise: 60_000_00,
  billsSoon: { count: 0, totalPaise: 0 },
  cards: [],
  daily: { typicalPaise: 800_00, lastDay: null },
  quietAccounts: [],
  ...over,
});
const lines = (over: Partial<InsightFacts> = {}) => buildInsightLines(facts(over), (d) => d, formatRupeesBrief);
const find = (key: string, over: Partial<InsightFacts> = {}) => lines(over).find((l) => l.key === key);

describe("how the month is going", () => {
  it("says what was earned, spent and kept, with the savings rate", () => {
    expect(find("month")?.text).toBe("You have brought in ₹80K this month and spent ₹40K, which leaves ₹40K. That is 50% put away.");
  });
  it("says so when more went out than came in", () => {
    const text = find("month", { months: [{ incomePaise: 10_000_00, expensePaise: 25_000_00 }] })?.text;
    expect(text).toContain("you are ₹15K behind");
  });
  it("compares the savings rate with the months before only when it differs by ten points or more", () => {
    expect(find("rate")?.text).toContain("saving 50% this month against a usual 37%");
    expect(find("rate", { months: [{ incomePaise: 80_000_00, expensePaise: 50_000_00 }, { incomePaise: 80_000_00, expensePaise: 52_000_00 }, { incomePaise: 80_000_00, expensePaise: 49_000_00 }] })).toBeUndefined();
  });
  it("names the category that rose most, with the yearly sum, and no button", () => {
    const line = find("riser", { moved: [{ categoryId: "c1", name: "Dining", currentPaise: 6_000_00, previousPaise: 2_000_00 }] });
    expect(line?.text).toContain("Dining is what has grown most: ₹4,000 more");
    expect(line?.text).toContain("₹48K a year saved");
    expect(line?.action).toBeUndefined();
  });
  it("stays quiet about a small rise", () => {
    expect(find("riser", { moved: [{ categoryId: "c1", name: "Dining", currentPaise: 2_300_00, previousPaise: 2_000_00 }] })).toBeUndefined();
  });
  it("skips Rent and other fixed or recurring costs when picking the top riser", () => {
    const withRentTop = find("riser", {
      moved: [
        { categoryId: "c-rent", name: "Rent", currentPaise: 22_000_00, previousPaise: 15_000_00 },
        { categoryId: "c-dining", name: "Dining", currentPaise: 6_000_00, previousPaise: 2_000_00 },
      ],
    });
    expect(withRentTop?.text).toContain("Dining is what has grown most");
    expect(withRentTop?.text).not.toContain("Rent");

    const onlyFixed = find("riser", {
      moved: [
        { categoryId: "c-rent", name: "Rent", currentPaise: 22_000_00, previousPaise: 15_000_00 },
        { categoryId: "c-rec", name: "Gym", currentPaise: 5_000_00, previousPaise: 1_000_00 },
      ],
      fixedCategoryIds: new Set(["c-rec"]),
    });
    expect(onlyFixed).toBeUndefined();
  });
});

describe("the cushion", () => {
  it("says how long the banks would last, and adds the investments version only when there are some", () => {
    const plain = find("runway")?.text ?? "";
    expect(plain).toContain("about 4.2 months");
    expect(plain).not.toContain("investments");
    const withInv = find("runway", { investmentsPaise: 60_000_00 })?.text ?? "";
    expect(withInv).toContain("closer to 6.2 months");
  });
  it("calls an early estimate an early estimate", () => {
    expect(find("runway", { runway: { months: 2, burnPaise: 30_000_00, liquidPaise: 60_000_00, solid: false, basedOnDays: 20 } })?.text).toContain("early guess, since I have only seen 20 days");
  });
  it("asks for what it needs when it cannot work the runway out", () => {
    const line = find("runway", { runway: { months: null, burnPaise: null, liquidPaise: 0, solid: false, basedOnDays: 3 } });
    expect(line?.action).toBe("Mark essentials");
  });
  it("measures the emergency fund in months against the aim, and says what closes the gap", () => {
    const line = find("emergency-months", { emergency: { fundPaise: 90_000_00, targetMonths: 6 } });
    expect(line?.text).toContain("covers 3 months of essentials and your goal is 6");
    expect(line?.text).toContain("About ₹90K more gets you there");
    expect(find("emergency-months", { emergency: { fundPaise: 190_000_00, targetMonths: 6 } })?.text).toContain("past your 6-month goal");
  });
});

describe("worth a look", () => {
  it("compares the week's payments with what is in hand, and moves to Needs you when short", () => {
    const ok = find("bills", { billsSoon: { count: 2, totalPaise: 20_000_00 } });
    expect(ok?.section).toBe("coming");
    expect(ok?.text).toContain("₹40K is left after");
    const short = find("bills", { billsSoon: { count: 1, totalPaise: 70_000_00 } });
    expect(short?.section).toBe("needs");
    expect(short?.text).toContain("₹10K short");
  });
  it("flags a card above half its limit with the amount that brings it under thirty percent, and the interest-free date", () => {
    const line = find("card-use", { cards: [{ name: "HDFC", limitPaise: 100_000_00, owedPaise: 60_000_00, statementOutstandingPaise: 40_000_00, dueDate: "2026-11-05" }] });
    expect(line?.text).toContain("is at 60% of its limit");
    expect(line?.text).toContain("paying down ₹30K");
    expect(line?.text).toContain("in full by 2026-11-05 and you will not pay interest");
    expect(find("card-use", { cards: [{ name: "HDFC", limitPaise: 100_000_00, owedPaise: 20_000_00, statementOutstandingPaise: 0, dueDate: "2026-11-05" }] })).toBeUndefined();
  });
  it("notices a day far above a usual day, not an ordinary one", () => {
    expect(find("unusual", { daily: { typicalPaise: 800_00, lastDay: { date: "2026-10-26", spendPaise: 5_000_00 } } })?.text).toContain("₹5,000");
    expect(find("unusual", { daily: { typicalPaise: 800_00, lastDay: { date: "2026-10-26", spendPaise: 1_500_00 } } })).toBeUndefined();
  });
  it("mentions idle cash only above two months of spending plus a floor", () => {
    expect(find("idle", { inHandPaise: 3_00_000_00 })?.text).toContain("just sitting there");
    expect(find("idle")).toBeUndefined();
  });
  it("names an account with no recent entries, and one with none at all", () => {
    expect(find("quiet-HDFC", { quietAccounts: [{ name: "HDFC", days: 45 }] })?.text).toContain("not had an entry in 45 days");
    expect(find("quiet-ICICI", { quietAccounts: [{ name: "ICICI", days: null }] })?.text).toContain("no entries");
  });
});

describe("median", () => {
  it("is the middle, and zero for nothing", () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(3);
    expect(median([])).toBe(0);
  });
});

describe("how it is said", () => {
  it("gives months, then years and months, then years", () => {
    expect(monthsText(4.2)).toBe("4.2 months");
    expect(monthsText(1)).toBe("1 month");
    expect(monthsText(12)).toBe("1 year");
    expect(monthsText(34.5)).toBe("2 years 10 months");
    expect(monthsText(95.1)).toBe("7.9 years");
  });
  it("puts amounts in thousands, lakhs and crores without paise", () => {
    expect(formatRupeesBrief(5_330_93)).toBe("₹5,331");
    expect(formatRupeesBrief(45_830_93)).toBe("₹45.8K");
    expect(formatRupeesBrief(10_000_00)).toBe("₹10K");
    expect(formatRupeesBrief(1_54_000_00)).toBe("₹1.5L");
    expect(formatRupeesBrief(2_50_00_000_00)).toBe("₹2.5Cr");
  });
  it("gives a button only to the lines that ask something of you", () => {
    const quiet = ["month", "riser", "runway", "unusual"];
    const all = lines({
      moved: [{ categoryId: "c1", name: "Dining", currentPaise: 6_000_00, previousPaise: 2_000_00 }],
      daily: { typicalPaise: 800_00, lastDay: { date: "2026-10-26", spendPaise: 5_000_00 } },
    });
    for (const key of quiet) expect(all.find((l) => l.key === key)?.action, key).toBeUndefined();
    expect(find("card-use", { cards: [{ name: "HDFC", limitPaise: 100_000_00, owedPaise: 60_000_00, statementOutstandingPaise: 0, dueDate: "2026-11-05" }] })?.action).toBe("Open card");
  });
});
