import type { BriefingLine } from "./voice";

/**
 * What Alfred can work out from the ledger beyond the day's to-do list: how the month is going, how long the money would
 * last, and a few things worth a look. Pure arithmetic over verified figures. Alfred speaks in the first person ("by my
 * arithmetic", "from what I can see") because that is what it is: sums over the person's own entries. A line says how sure it is
 * (an early estimate, or what it rests on), and a line that suggests something carries a button for it.
 */

export interface InsightFacts {
  today: string;
  /** Income and spending per month (the person's own months), oldest first; the last is the month in progress. */
  months: { incomePaise: number; expensePaise: number }[];
  /** The categories that changed most against the same days of last month. */
  moved: { categoryId: string | null; name: string; currentPaise: number; previousPaise: number }[];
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
const monthsText = (n: number) => `${oneDecimal(n)} ${oneDecimal(n) === 1 ? "month" : "months"}`;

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
        ? `No income is recorded yet this month, and you have spent ${m(now.expensePaise)}.`
        : kept >= 0
          ? `This month you have earned ${m(now.incomePaise)} and spent ${m(now.expensePaise)}, so ${m(kept)} is kept${r !== null ? `: a savings rate of ${r}%` : ""}.`
          : `This month you have earned ${m(now.incomePaise)} and spent ${m(now.expensePaise)}. That is ${m(-kept)} more going out than coming in.`;
    add({ key: "month", text, to: "/activity", action: "See entries", section: "month", importance: 45 });
  }

  const rates = before.map(rate).filter((x): x is number => x !== null);
  const nowRate = now ? rate(now) : null;
  if (nowRate !== null && rates.length >= 2) {
    const average = Math.round(rates.reduce((a, b) => a + b, 0) / rates.length);
    const gap = nowRate - average;
    if (Math.abs(gap) >= 10) {
      add({
        key: "rate",
        text: `By my arithmetic your savings rate is ${nowRate}% against an average of ${average}% over your last ${rates.length} months, ${gap > 0 ? "so you are keeping more than usual" : "so you are keeping less than usual"}. A month in progress swings with when income lands, so I would read this alongside the next one.`,
        to: "/trends",
        action: "See trends",
        section: "month",
        importance: gap < 0 ? 42 : 30,
      });
    }
  }

  const riser = [...facts.moved].filter((r) => r.currentPaise > r.previousPaise).sort((a, b) => b.currentPaise - b.previousPaise - (a.currentPaise - a.previousPaise))[0];
  if (riser) {
    const extra = riser.currentPaise - riser.previousPaise;
    if (extra >= 500_00) {
      add({
        key: "riser",
        text: `The biggest change from this point last month is ${riser.name}: ${m(extra)} more. Holding it to last month's level would keep ${m(extra)} this month, which is ${m(extra * MONTHS_IN_YEAR)} over a year if it repeats.`,
        to: riser.categoryId ? `/activity?category=${riser.categoryId}` : "/activity",
        action: `See ${riser.name}`,
        section: "month",
        importance: 40,
      });
    }
  }

  // Your cushion: how long the money lasts.
  const { runway } = facts;
  if (runway.months !== null && runway.burnPaise !== null && runway.burnPaise > 0) {
    const early = runway.solid ? "" : ` That is an early estimate: I have only ${runway.basedOnDays} days of entries to go on.`;
    const withInvestments = facts.investmentsPaise > 0 ? ` Counting your investments too (${m(facts.investmentsPaise)}) it stretches to about ${monthsText((runway.liquidPaise + facts.investmentsPaise) / runway.burnPaise)}, though selling takes time and prices move.` : "";
    add({
      key: "runway",
      text: `If income stopped today, the money in your banks would cover about ${monthsText(runway.months)} of what you must spend (${m(runway.burnPaise)} a month on essentials and instalments).${withInvestments}${early}`,
      to: "/money",
      action: "See net worth",
      section: "cushion",
      importance: runway.months < 3 ? 62 : 38,
    });
  } else {
    add({
      key: "runway",
      text: "I cannot yet say how long your money would last: I need at least two weeks of entries and your essential categories marked, so I know what must be spent.",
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
          ? `Your emergency fund covers ${monthsText(covered)} of essentials, which meets the ${target} you aim for.`
          : `Your emergency fund covers ${monthsText(covered)} of essentials against the ${target} you aim for. Another ${m(Math.ceil(short * runway.burnPaise))} would close the gap.`,
      to: "/plan?view=safety",
      action: short <= 0 ? "See safety net" : "Top it up",
      section: "cushion",
      importance: short <= 0 ? 25 : 50,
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
          ? `${things} totalling ${m(facts.billsSoon.totalPaise)} leave within a week. You have ${m(facts.inHandPaise)} in hand, so ${m(left)} remains afterwards.`
          : `${things} totalling ${m(facts.billsSoon.totalPaise)} leave within a week, and you have ${m(facts.inHandPaise)} in hand. You are ${m(-left)} short, so a transfer before then would save a bounced payment.`,
      to: "/money?view=commitments",
      action: "See what is due",
      section: left >= 0 ? "coming" : "needs",
      importance: left >= 0 ? 44 : 85,
    });
  }

  const heavy = [...facts.cards].filter((c) => c.limitPaise > 0 && Math.round((c.owedPaise / c.limitPaise) * 100) >= 50).sort((a, b) => b.owedPaise / b.limitPaise - a.owedPaise / a.limitPaise)[0];
  if (heavy) {
    const pct = Math.round((heavy.owedPaise / heavy.limitPaise) * 100);
    const toThirty = heavy.owedPaise - Math.floor(heavy.limitPaise * 0.3);
    const interest = heavy.statementOutstandingPaise > 0 ? ` Paying the ${m(heavy.statementOutstandingPaise)} statement in full by ${formatDate(heavy.dueDate)} avoids interest on it.` : "";
    add({
      key: "card-use",
      text: `${heavy.name} is using ${pct}% of its limit. Bringing it under 30% would take ${m(toThirty)} off what it owes, which is easier on your credit score.${interest}`,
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
      text: `On ${formatDate(last.date)} you spent ${m(last.spendPaise)}. A usual day for you is about ${m(typical)}, so that stands out. If it was planned, ignore me; if not, it is worth a look.`,
      to: `/activity?from=${last.date}&to=${last.date}`,
      action: "See that day",
      section: "watch",
      importance: 46,
    });
  }

  const average = now ? [...before, now].reduce((s, x) => s + x.expensePaise, 0) / (before.length + 1) : 0;
  const idle = facts.inHandPaise - Math.round(average * 2);
  if (average > 0 && idle >= Math.max(25_000_00, Math.round(average))) {
    add({
      key: "idle",
      text: `You keep ${m(facts.inHandPaise)} in everyday accounts, and two months of your spending is about ${m(Math.round(average * 2))}. The ${m(idle)} above that is sitting idle. A savings account or a goal could put it to work.`,
      to: "/plan?view=future",
      action: "Make a goal",
      section: "watch",
      importance: 34,
    });
  }

  for (const q of facts.quietAccounts.slice(0, 2)) {
    add({
      key: `quiet-${q.name}`,
      text: q.days === null ? `${q.name} holds money but has no entries, so I am relying on the balance you typed.` : `${q.name} has had no entry for ${q.days} days. If its balance has moved, my numbers are off by that much. A quick check keeps them honest.`,
      to: "/money",
      action: "Check balance",
      section: "watch",
      importance: 32,
    });
  }

  return lines;
}
