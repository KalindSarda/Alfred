import { describe, expect, it } from "vitest";
import { buildInsightLines, type InsightFacts, median } from "../src/alfred/insight";
import { formatRupeesCompact } from "../src/domain/money";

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
const lines = (over: Partial<InsightFacts> = {}) => buildInsightLines(facts(over), (d) => d, formatRupeesCompact);
const find = (key: string, over: Partial<InsightFacts> = {}) => lines(over).find((l) => l.key === key);

describe("how the month is going", () => {
  it("says what was earned, spent and kept, with the savings rate", () => {
    expect(find("month")?.text).toBe("This month you have earned ₹80,000 and spent ₹40,000, so ₹40,000 is kept: a savings rate of 50%.");
  });
  it("says so when more went out than came in", () => {
    const text = find("month", { months: [{ incomePaise: 10_000_00, expensePaise: 25_000_00 }] })?.text;
    expect(text).toContain("₹15,000 more going out than coming in");
  });
  it("compares the savings rate with the months before only when it differs by ten points or more", () => {
    expect(find("rate")?.text).toContain("50% against an average of 37%");
    expect(find("rate", { months: [{ incomePaise: 80_000_00, expensePaise: 50_000_00 }, { incomePaise: 80_000_00, expensePaise: 52_000_00 }, { incomePaise: 80_000_00, expensePaise: 49_000_00 }] })).toBeUndefined();
  });
  it("points at the category that rose most, with the yearly arithmetic and a button for it", () => {
    const line = find("riser", { moved: [{ categoryId: "c1", name: "Dining", currentPaise: 6_000_00, previousPaise: 2_000_00 }] });
    expect(line?.text).toContain("Dining: ₹4,000 more");
    expect(line?.text).toContain("₹48,000 over a year");
    expect(line?.to).toBe("/activity?category=c1");
    expect(line?.action).toBe("See Dining");
  });
  it("stays quiet about a small rise", () => {
    expect(find("riser", { moved: [{ categoryId: "c1", name: "Dining", currentPaise: 2_300_00, previousPaise: 2_000_00 }] })).toBeUndefined();
  });
});

describe("the cushion", () => {
  it("says how long the banks would last, and adds the investments version only when there are some", () => {
    const plain = find("runway")?.text ?? "";
    expect(plain).toContain("about 4.2 months");
    expect(plain).not.toContain("investments");
    const withInv = find("runway", { investmentsPaise: 60_000_00 })?.text ?? "";
    expect(withInv).toContain("about 6.2 months");
  });
  it("calls an early estimate an early estimate", () => {
    expect(find("runway", { runway: { months: 2, burnPaise: 30_000_00, liquidPaise: 60_000_00, solid: false, basedOnDays: 20 } })?.text).toContain("early estimate: I have only 20 days");
  });
  it("asks for what it needs when it cannot work the runway out", () => {
    const line = find("runway", { runway: { months: null, burnPaise: null, liquidPaise: 0, solid: false, basedOnDays: 3 } });
    expect(line?.action).toBe("Mark essentials");
  });
  it("measures the emergency fund in months against the aim, and says what closes the gap", () => {
    const line = find("emergency-months", { emergency: { fundPaise: 90_000_00, targetMonths: 6 } });
    expect(line?.text).toContain("covers 3 months of essentials against the 6 you aim for");
    expect(line?.text).toContain("₹90,000 would close the gap");
    expect(find("emergency-months", { emergency: { fundPaise: 190_000_00, targetMonths: 6 } })?.text).toContain("meets the 6");
  });
});

describe("worth a look", () => {
  it("compares the week's payments with what is in hand, and moves to Needs you when short", () => {
    const ok = find("bills", { billsSoon: { count: 2, totalPaise: 20_000_00 } });
    expect(ok?.section).toBe("coming");
    expect(ok?.text).toContain("₹40,000 remains afterwards");
    const short = find("bills", { billsSoon: { count: 1, totalPaise: 70_000_00 } });
    expect(short?.section).toBe("needs");
    expect(short?.text).toContain("₹10,000 short");
  });
  it("flags a card above half its limit with the amount that brings it under thirty percent, and the interest-free date", () => {
    const line = find("card-use", { cards: [{ name: "HDFC", limitPaise: 100_000_00, owedPaise: 60_000_00, statementOutstandingPaise: 40_000_00, dueDate: "2026-11-05" }] });
    expect(line?.text).toContain("using 60% of its limit");
    expect(line?.text).toContain("₹30,000 off");
    expect(line?.text).toContain("in full by 2026-11-05 avoids interest");
    expect(find("card-use", { cards: [{ name: "HDFC", limitPaise: 100_000_00, owedPaise: 20_000_00, statementOutstandingPaise: 0, dueDate: "2026-11-05" }] })).toBeUndefined();
  });
  it("notices a day far above a usual day, not an ordinary one", () => {
    expect(find("unusual", { daily: { typicalPaise: 800_00, lastDay: { date: "2026-10-26", spendPaise: 5_000_00 } } })?.text).toContain("₹5,000");
    expect(find("unusual", { daily: { typicalPaise: 800_00, lastDay: { date: "2026-10-26", spendPaise: 1_500_00 } } })).toBeUndefined();
  });
  it("mentions idle cash only above two months of spending plus a floor", () => {
    expect(find("idle", { inHandPaise: 3_00_000_00 })?.text).toContain("sitting idle");
    expect(find("idle")).toBeUndefined();
  });
  it("names an account with no recent entries, and one with none at all", () => {
    expect(find("quiet-HDFC", { quietAccounts: [{ name: "HDFC", days: 45 }] })?.text).toContain("no entry for 45 days");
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
