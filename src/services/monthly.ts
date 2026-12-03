import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { categories, transactions } from "../db/schema";
import { type IstDate, monthRange, parseIstDate, shiftMonth } from "../domain/dates";
import { FLOW_TYPES } from "../domain/txnTypes";

export interface MonthlyPoint {
  /** "2026-10" */
  month: string;
  incomePaise: number;
  expensePaise: number;
}

export interface MovedRow {
  categoryId: string | null;
  name: string;
  /** Spent in the first `days` days of this month. */
  currentPaise: number;
  /** Spent in the first `days` days of the month before. */
  previousPaise: number;
}

export interface MonthlyDto {
  /** Calendar months, oldest first, ending with the one that holds today. */
  months: MonthlyPoint[];
  moved: { month: string; previousMonth: string; days: number; rows: MovedRow[] };
}

const key = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;

/**
 * Income and spending for each of the last `count` calendar months, and which categories changed most against the month
 * before over the same days. Confirmed income and expense only. Two queries, both grouped in SQL.
 */
export async function getMonthly(db: Db, userId: string, today: IstDate, count: number): Promise<MonthlyDto> {
  const { year, month, day } = parseIstDate(today);
  const keys = Array.from({ length: count }, (_, i) => {
    const m = shiftMonth(year, month, -(count - 1 - i));
    return key(m.year, m.month);
  });
  const thisKey = keys[keys.length - 1]!;
  const prev = shiftMonth(year, month, -1);
  const prevKey = key(prev.year, prev.month);
  const from = monthRange(keys[0]!).from;
  const monthOf = sql<string>`substr(${transactions.txnDate}, 1, 7)`;
  const dayOf = sql<number>`CAST(substr(${transactions.txnDate}, 9, 2) AS INTEGER)`;
  const total = sql<number>`SUM(${transactions.amountPaise})`;
  const mine = and(
    eq(transactions.userId, userId),
    eq(transactions.status, "confirmed"),
    isNull(transactions.deletedAt),
    inArray(transactions.type, [...FLOW_TYPES]),
  );

  const [byMonth, byCategory] = await Promise.all([
    db
      .select({ month: monthOf, type: transactions.type, total })
      .from(transactions)
      .where(and(mine, sql`${transactions.txnDate} >= ${from}`, sql`${transactions.txnDate} <= ${today}`))
      .groupBy(monthOf, transactions.type),
    db
      .select({ month: monthOf, categoryId: transactions.categoryId, name: categories.name, total })
      .from(transactions)
      .leftJoin(categories, eq(categories.id, transactions.categoryId))
      .where(and(mine, eq(transactions.type, "expense"), inArray(monthOf, [thisKey, prevKey]), sql`${dayOf} <= ${day}`))
      .groupBy(monthOf, transactions.categoryId),
  ]);

  const months = keys.map((k): MonthlyPoint => {
    const sum = (type: string) => Number(byMonth.find((r) => r.month === k && r.type === type)?.total ?? 0);
    return { month: k, incomePaise: sum("income"), expensePaise: sum("expense") };
  });

  const rows = new Map<string, MovedRow>();
  for (const r of byCategory) {
    const id = r.categoryId ?? "none";
    const row = rows.get(id) ?? { categoryId: r.categoryId, name: r.name ?? "Uncategorized", currentPaise: 0, previousPaise: 0 };
    if (r.month === thisKey) row.currentPaise = Number(r.total);
    else row.previousPaise = Number(r.total);
    rows.set(id, row);
  }
  const moved = [...rows.values()].sort((a, b) => Math.abs(b.currentPaise - b.previousPaise) - Math.abs(a.currentPaise - a.previousPaise));
  return { months, moved: { month: thisKey, previousMonth: prevKey, days: day, rows: moved } };
}
