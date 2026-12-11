import type { BriefingLine } from "./voice";

/**
 * What Alfred can work out from the ledger beyond the day's to-do list: how the month is going, how long the money would
 * last, and a few things worth a look. Sums over the person's own entries, said the way a person would say them. A line says
 * so when it is a guess. Only a line that asks something of you carries a button; the rest are just things to know.
 */

export interface InsightFacts {
  today: string;
  /** Income and spending per month (the person's own months), oldest first; the last is the month in progress. */
  months: { incomePaise: number; expensePaise: number }[];
  /** The categories that changed most against the same days of last month. */
  moved: { categoryId: string | null; name: string; currentPaise: number; previousPaise: number }[];
  /** Categories tied to active recurring expense rules, skipped when suggesting what to cut. */
  fixedCategoryIds?: ReadonlySet<string>;
  /** What must be spent in a month (essentials and instalments) and how long the bank money lasts at that. */
  runway: { months: number | null; burnPaise: number | null; liquidPaise: number; solid: boolean; basedOnDays: number };
  investmentsPaise: number;
  /** Bank money marked as the emergency fund, and the number of months the person aims to cover. */
  emergency: { fundPaise: number; targetMonths: number } | null;
  /** Bank money counted toward spending, less what is blocked: what is in hand. */
  inHandPaise: number;
  /** Payments still to leave in the next seven days. */
  billsSoon: { count: number; totalPaise: number };
  cards: { name: string; limitPaise: number; owedPaise: number; statementOutstandingPaise: number; dueDate: string }[];
  /** What a typical day costs (the middle of the days something was spent, last 30 days), and the most recent complete day. */
  daily: { typicalPaise: number; lastDay: { date: string; spendPaise: number } | null };
  /** Bank accounts holding money with no entry for a long time; null days means never. */
  quietAccounts: { name: string; days: number | null }[];
}

const MONTHS_IN_YEAR = 12;

/** The middle value; zero for an empty list. */
export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted[mid] as number) : Math.round(((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2);
}

const rate = (m: { incomePaise: number; expensePaise: number }) => (m.incomePaise > 0 ? Math.round(((m.incomePaise - m.expensePaise) / m.incomePaise) * 100) : null);
const oneDecimal = (n: number) => Math.round(n * 10) / 10;

/** A stretch of months the way it is said: "4.2 months", "2 years 10 months", "7.9 years". */
export function monthsText(months: number): string {
  if (months < 12) {
    const n = oneDecimal(months);
    return `${n} ${n === 1 ? "month" : "months"}`;
  }
  if (months >= 60) return `${oneDecimal(months / 12)} years`;
  const whole = Math.floor(months);
  const years = Math.floor(whole / 12);
  const rest = whole % 12;
  return `${years} ${years === 1 ? "year" : "years"}${rest > 0 ? ` ${rest} ${rest === 1 ? "month" : "months"}` : ""}`;
}

const FIXED_COST_NAMES = new Set(["rent", "insurance", "emi", "emis", "loan", "loans", "loan payment", "loan payments", "mortgage", "subscriptions"]);

function isFixedCost(r: { categoryId: string | null; name: string }, fixedCategoryIds?: ReadonlySet<string>): boolean {
  if (r.categoryId && fixedCategoryIds?.has(r.categoryId)) return true;
  const key = r.name.trim().toLowerCase();
  return FIXED_COST_NAMES.has(key) || /\b(emi|loan|rent|insurance)\b/.test(key);
}

export function buildInsightLines(facts: InsightFacts, formatDate: (date: string) => string, m: (paise: number) => string): BriefingLine[] {
  const lines: BriefingLine[] = [];
  const add = (line: BriefingLine) => lines.push(line);
  const now = facts.months[facts.months.length - 1];
  const before = facts.months.slice(0, -1);

  // How this month is going.
  if (now && (now.incomePaise > 0 || now.expensePaise > 0)) {
    const kept = now.incomePaise - now.expensePaise;
    const r = rate(now);
    const text =
      now.incomePaise === 0
        ? `Nothing has come in yet this month, and ${m(now.expensePaise)} has gone out.`
        : kept >= 0
          ? `You have brought in ${m(now.incomePaise)} this month and spent ${m(now.expensePaise)}, which leaves ${m(kept)}${r !== null ? `. That is ${r}% put away` : ""}.`
          : `You have brought in ${m(now.incomePaise)} this month but spent ${m(now.expensePaise)}, so you are ${m(-kept)} behind.`;
    add({ key: "month", text, section: "month", importance: 45 });
  }

  const rates = before.map(rate).filter((x): x is number => x !== null);
  const nowRate = now ? rate(now) : null;
  if (nowRate !== null && rates.length >= 2) {
    const average = Math.round(rates.reduce((a, b) => a + b, 0) / rates.length);
    const gap = nowRate - average;
    if (Math.abs(gap) >= 10) {
      add({
        key: "rate",
        text: `By my calculations you are saving ${nowRate}% this month against a usual ${average}%, so ${gap > 0 ? "a better month than most" : "a leaner month than most"}. Income lands in lumps, so give it another month before reading much into it.`,
        section: "month",
        importance: gap < 0 ? 42 : 30,
        ...(gap > 0 ? { event: "saving" } : {}),
      });
    }
  }

  const riser = [...facts.moved]
    .filter((r) => r.currentPaise > r.previousPaise && !isFixedCost(r, facts.fixedCategoryIds))
    .sort((a, b) => b.currentPaise - b.previousPaise - (a.currentPaise - a.previousPaise))[0];
  if (riser) {
    const extra = riser.currentPaise - riser.previousPaise;
    if (extra >= 500_00) {
      add({
        key: "riser",
        text: `${riser.name} is what has grown most: ${m(extra)} more than at this point last month. Bring it back to last month's level and that is about ${m(extra * MONTHS_IN_YEAR)} a year saved.`,
        section: "month",
        importance: 40,
      });
    }
  }

  // Your cushion: how long the money lasts.
  const { runway } = facts;
  if (runway.months !== null && runway.burnPaise !== null && runway.burnPaise > 0) {
    const early = runway.solid ? "" : ` That is an early guess, since I have only seen ${runway.basedOnDays} days of your spending.`;
    const withInvestments = facts.investmentsPaise > 0 ? ` Count your investments as well and it is closer to ${monthsText((runway.liquidPaise + facts.investmentsPaise) / runway.burnPaise)}, though selling takes time and prices move.` : "";
    add({
      key: "runway",
      text: `If your income stopped today, your bank balance would carry you about ${monthsText(runway.months)} on the ${m(runway.burnPaise)} a month you cannot avoid (essentials and EMIs).${withInvestments}${early}`,
      section: "cushion",
      importance: runway.months < 3 ? 62 : 38,
    });
  } else {
    add({
      key: "runway",
      text: "I cannot tell yet how long your money would last. Give me a couple of weeks of entries and mark which categories are essential, and I will work it out.",
      to: "/categories",
      action: "Mark essentials",
      section: "cushion",
      importance: 30,
    });
  }

  if (facts.emergency && runway.burnPaise !== null && runway.burnPaise > 0) {
    const covered = facts.emergency.fundPaise / runway.burnPaise;
    const target = facts.emergency.targetMonths;
    const short = target - covered;
    add({
      key: "emergency-months",
      text:
        short <= 0
          ? `Your emergency fund covers ${monthsText(covered)} of essentials, so you are past your ${target}-month goal.`
          : `Your emergency fund covers ${monthsText(covered)} of essentials and your goal is ${target}. About ${m(Math.ceil(short * runway.burnPaise))} more gets you there.`,
      ...(short > 0 ? { to: "/plan?view=safety", action: "Top it up" } : {}),
      section: "cushion",
      importance: short <= 0 ? 25 : 50,
      ...(short <= 0 ? { event: "emergency-fund" } : {}),
    });
  }

  // Worth a look.
  if (facts.billsSoon.count > 0) {
    const left = facts.inHandPaise - facts.billsSoon.totalPaise;
    const things = `${facts.billsSoon.count} ${facts.billsSoon.count === 1 ? "payment" : "payments"}`;
    add({
      key: "bills",
      text:
        left >= 0
          ? `${things} totalling ${m(facts.billsSoon.totalPaise)} go out this week. You have ${m(facts.inHandPaise)} to hand, so ${m(left)} is left after.`
          : `${things} totalling ${m(facts.billsSoon.totalPaise)} go out this week and you have ${m(facts.inHandPaise)} to hand, so you are ${m(-left)} short. A transfer before then keeps them from bouncing.`,
      ...(left < 0 ? { to: "/money?view=commitments", action: "See what is due" } : {}),
      section: left >= 0 ? "coming" : "needs",
      importance: left >= 0 ? 44 : 85,
    });
  }

  const heavy = [...facts.cards].filter((c) => c.limitPaise > 0 && Math.round((c.owedPaise / c.limitPaise) * 100) >= 50).sort((a, b) => b.owedPaise / b.limitPaise - a.owedPaise / a.limitPaise)[0];
  if (heavy) {
    const pct = Math.round((heavy.owedPaise / heavy.limitPaise) * 100);
    const toThirty = heavy.owedPaise - Math.floor(heavy.limitPaise * 0.3);
    const interest = heavy.statementOutstandingPaise > 0 ? ` Pay the ${m(heavy.statementOutstandingPaise)} statement in full by ${formatDate(heavy.dueDate)} and you will not pay interest on it.` : "";
    add({
      key: "card-use",
      text: `${heavy.name} is at ${pct}% of its limit. Getting it under 30% means paying down ${m(toThirty)}, which helps your credit score.${interest}`,
      to: "/money",
      action: "Open card",
      section: "watch",
      importance: pct >= 80 ? 56 : 40,
    });
  }

  const typical = facts.daily.typicalPaise;
  const last = facts.daily.lastDay;
  if (last && typical > 0 && last.spendPaise >= typical * 3 && last.spendPaise >= 2_000_00) {
    add({
      key: "unusual",
      text: `You spent ${m(last.spendPaise)} on ${formatDate(last.date)}; a normal day is closer to ${m(typical)}. If that was planned, fine. If not, it is worth a look.`,
      section: "watch",
      importance: 46,
    });
  }

  const average = now ? [...before, now].reduce((s, x) => s + x.expensePaise, 0) / (before.length + 1) : 0;
  const idle = facts.inHandPaise - Math.round(average * 2);
  if (average > 0 && idle >= Math.max(25_000_00, Math.round(average))) {
    add({
      key: "idle",
      text: `You are holding ${m(facts.inHandPaise)} in everyday accounts, about ${m(idle)} more than two months of spending needs (${m(Math.round(average * 2))}). That cash is just sitting there; a goal or a savings account would put it to work.`,
      to: "/plan?view=future",
      action: "Make a goal",
      section: "watch",
      importance: 34,
    });
  }

  for (const q of facts.quietAccounts.slice(0, 2)) {
    add({
      key: `quiet-${q.name}`,
      text: q.days === null ? `${q.name} has no entries, so I am going by the balance you typed in.` : `${q.name} has not had an entry in ${q.days} days. If its balance has moved, my numbers will be off, so it is worth a quick check.`,
      to: "/money",
      action: "Check balance",
      section: "watch",
      importance: 32,
    });
  }

  return lines;
}
