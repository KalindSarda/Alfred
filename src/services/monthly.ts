import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { categories, transactions } from "../db/schema";
import { addDays, cycleRange, type IstDate, previousCycleSameDays } from "../domain/dates";
import { FLOW_TYPES } from "../domain/txnTypes";

export interface MonthlyPoint {
  /** "2026-10": the month it starts in. */
  month: string;
  /** First and last day of the month, so "25 Oct to 24 Nov" can be shown as it is. */
  from: string;
  to: string;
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
  /** The person's months (starting on `startDay`, or the 1st), oldest first, ending with the one that holds today. Each is named by the month it starts in. */
  months: MonthlyPoint[];
  moved: { month: string; previousMonth: string; from: string; previousFrom: string; previousTo: string; days: number; rows: MovedRow[] };
}

/**
 * Income and spending for each of the last `count` months, and which categories changed most against the month before over
 * the same days. A month runs from `startDay` (1 = calendar months). Confirmed income and expense only. Two queries, both
 * grouped in SQL: each row is tagged with its month by a CASE over the month boundaries.
 */
export async function getMonthly(db: Db, userId: string, today: IstDate, count: number, startDay = 1): Promise<MonthlyDto> {
  const ranges = [cycleRange(today, startDay)];
  while (ranges.length < count) ranges.unshift(cycleRange(addDays(ranges[0]!.from, -1), startDay));
  const current = ranges[ranges.length - 1]!;
  const previous = cycleRange(addDays(current.from, -1), startDay);
  const sameDays = previousCycleSameDays(today, startDay);
  const elapsed = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${current.from}T00:00:00Z`)) / 86_400_000);

  const date = transactions.txnDate;
  const total = sql<number>`SUM(${transactions.amountPaise})`;
  const slot = sql<number>`CASE ${sql.join(
    ranges.map((r, i) => sql`WHEN ${date} >= ${r.from} AND ${date} <= ${r.to} THEN ${i}`),
    sql` `,
  )} END`;
  const side = sql<string>`CASE WHEN ${date} >= ${current.from} AND ${date} <= ${today} THEN 'now' ELSE 'before' END`;
  const mine = and(
    eq(transactions.userId, userId),
    eq(transactions.status, "confirmed"),
    isNull(transactions.deletedAt),
    inArray(transactions.type, [...FLOW_TYPES]),
  );

  const [byMonth, byCategory] = await Promise.all([
    db
      .select({ slot, type: transactions.type, total })
      .from(transactions)
      .where(and(mine, sql`${date} >= ${ranges[0]!.from}`, sql`${date} <= ${today}`))
      .groupBy(slot, transactions.type),
    db
      .select({ side, categoryId: transactions.categoryId, name: categories.name, total })
      .from(transactions)
      .leftJoin(categories, eq(categories.id, transactions.categoryId))
      .where(
        and(
          mine,
          eq(transactions.type, "expense"),
          sql`((${date} >= ${current.from} AND ${date} <= ${today}) OR (${date} >= ${sameDays.from} AND ${date} <= ${sameDays.to}))`,
        ),
      )
      .groupBy(side, transactions.categoryId),
  ]);

  const months = ranges.map((r, i): MonthlyPoint => {
    const sum = (type: string) => Number(byMonth.find((x) => Number(x.slot) === i && x.type === type)?.total ?? 0);
    return { month: r.from.slice(0, 7), from: r.from, to: r.to, incomePaise: sum("income"), expensePaise: sum("expense") };
  });

  const rows = new Map<string, MovedRow>();
  for (const r of byCategory) {
    const id = r.categoryId ?? "none";
    const row = rows.get(id) ?? { categoryId: r.categoryId, name: r.name ?? "Uncategorized", currentPaise: 0, previousPaise: 0 };
    if (r.side === "now") row.currentPaise = Number(r.total);
    else row.previousPaise = Number(r.total);
    rows.set(id, row);
  }
  const moved = [...rows.values()].sort((a, b) => Math.abs(b.currentPaise - b.previousPaise) - Math.abs(a.currentPaise - a.previousPaise));
  return { months, moved: { month: current.from.slice(0, 7), previousMonth: previous.from.slice(0, 7), from: current.from, previousFrom: previous.from, previousTo: previous.to, days: elapsed + 1, rows: moved } };
}
