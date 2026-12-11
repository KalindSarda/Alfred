import { and, eq, isNull, max, sql } from "drizzle-orm";
import { buildInsightLines, median } from "../alfred/insight";
import type { BriefingLine } from "../alfred/voice";
import type { Db } from "../db/client";
import { transactions } from "../db/schema";
import { addDays, type IstDate, parseIstDate } from "../domain/dates";
import { balanceOverview } from "./accounts";
import { getCommitments } from "./commitments";
import { getDailySpending } from "./dashboard";
import { listHoldings } from "./holdings";
import { listAccountsWithFigures } from "./ledger";
import { getMonthly } from "./monthly";
import { listRules } from "./recurring";
import { getRunway } from "./runway";
import { getSettings } from "./settings";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDate = (date: IstDate) => {
  const { month, day } = parseIstDate(date);
  return `${day} ${MONTHS[month - 1]}`;
};
const QUIET_AFTER_DAYS = 30;

/**
 * The lines of Alfred's full brief that come from working things out rather than listing what is due: the month so far, the
 * cushion, and a few things worth a look. Queries (roughly): months 2, runway 3, accounts (shared with the runway), settings 1,
 * commitments (the same as Home's), holdings, daily spend 2, last entry per account 1. Well under 50.
 */
export async function getInsightLines(db: Db, userId: string, today: IstDate, money: (paise: number) => string): Promise<BriefingLine[]> {
  const settings = await getSettings(db, userId);
  const [monthly, runway, figures, commitments, holdings, daily, rules, lastEntries] = await Promise.all([
    getMonthly(db, userId, today, 4, settings.periodStartDay),
    getRunway(db, userId, today),
    listAccountsWithFigures(db, userId, today),
    getCommitments(db, userId, today),
    listHoldings(db, userId, today, "active"),
    getDailySpending(db, userId, addDays(today, -30), today),
    listRules(db, userId, today),
    db
      .select({ accountId: transactions.accountId, last: max(transactions.txnDate) })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), isNull(transactions.deletedAt), eq(transactions.status, "confirmed"), sql`${transactions.txnDate} <= ${today}`))
      .groupBy(transactions.accountId),
  ]);
  const fixedCategoryIds = new Set(rules.filter((r) => r.status === "active" && r.type === "expense" && r.categoryId).map((r) => r.categoryId as string));

  const overview = balanceOverview(figures);
  const inHandPaise = overview.countedPaise - overview.blockedPaise;
  const fundPaise = figures.reduce((sum, a) => (a.kind === "bank" && !a.archivedAt && a.isEmergency ? sum + a.balancePaise : sum), 0);
  const weekEnd = addDays(today, 7);
  const soon = commitments.items.filter((i) => !i.counted && i.date <= weekEnd);

  const spendDays = daily.days.filter((d) => d.date < today && d.spendPaise > 0).map((d) => d.spendPaise);
  const yesterday = daily.days.find((d) => d.date === addDays(today, -1));
  const lastBy = new Map(lastEntries.map((r) => [r.accountId, r.last as string | null]));

  const quietAccounts = figures
    .filter((a) => a.kind === "bank" && !a.archivedAt && a.balancePaise > 0)
    .flatMap((a) => {
      const last = lastBy.get(a.id) ?? null;
      const days = last === null ? null : Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${last}T00:00:00Z`)) / 86_400_000);
      return days === null || days >= QUIET_AFTER_DAYS ? [{ name: a.name, days }] : [];
    });

  return buildInsightLines(
    {
      today,
      months: monthly.months,
      moved: monthly.moved.rows,
      fixedCategoryIds,
      runway: { months: runway.months, burnPaise: runway.burnPaise, liquidPaise: runway.liquidPaise, solid: runway.solid, basedOnDays: runway.basedOnDays },
      investmentsPaise: holdings.holdings.reduce((sum, h) => sum + h.valuePaise, 0),
      emergency: fundPaise > 0 ? { fundPaise, targetMonths: settings.emergencyMonths } : null,
      inHandPaise,
      billsSoon: { count: soon.length, totalPaise: soon.reduce((sum, i) => sum + i.amountPaise, 0) },
      cards: figures.flatMap((a) =>
        a.kind === "card" && !a.archivedAt
          ? [{ name: a.name, limitPaise: a.creditLimitPaise ?? 0, owedPaise: a.summary.owedPaise, statementOutstandingPaise: a.summary.statementOutstandingPaise, dueDate: a.summary.nextDueDate }]
          : [],
      ),
      daily: { typicalPaise: median(spendDays), lastDay: yesterday ? { date: yesterday.date, spendPaise: yesterday.spendPaise } : null },
      quietAccounts,
    },
    shortDate,
    money,
  );
}
