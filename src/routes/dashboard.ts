import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../app";
import { isValidIstDate } from "../domain/dates";
import { IstDateString } from "../schemas/transaction";
import { getCashflow } from "../services/cashflow";
import { getDailySpending, getSummary, reviewCounts } from "../services/dashboard";
import { getMonthly } from "../services/monthly";
import { getNetWorthTrend } from "../services/networth";
import { getSpendByAccount } from "../services/spendByAccount";
import { requestToday } from "../utils/clock";
import { parseQuery } from "../utils/validate";

const Period = z.enum(["7d", "30d", "90d", "this_month", "last_month", "ytd", "cycle"]).default("30d");
const MAX_DAILY_SPAN_DAYS = 62;

export const PeriodQuery = z.object({ period: Period });
/** Spending by account defaults to the person's month so far rather than a rolling 30 days. */
export const SpendQuery = z.object({ period: Period.removeDefault().default("cycle") });
export const CashflowQuery = z.object({
  period: Period,
  groupBy: z.enum(["category", "merchant"]).default("category"),
  categoryId: z.string().min(1).max(100).optional(),
});

export const DailyQuery = z
  .object({
    from: IstDateString.refine(isValidIstDate, "Not a real calendar date"),
    to: IstDateString.refine(isValidIstDate, "Not a real calendar date"),
  })
  .refine((v) => v.from <= v.to, { message: "from must be on or before to", path: ["to"] })
  .refine(
    (v) => Math.round((Date.parse(`${v.to}T00:00:00Z`) - Date.parse(`${v.from}T00:00:00Z`)) / 86_400_000) + 1 <= MAX_DAILY_SPAN_DAYS,
    { message: `Range cannot exceed ${MAX_DAILY_SPAN_DAYS} days`, path: ["to"] },
  );

export const MonthlyQuery = z.object({ months: z.coerce.number().int().min(1).max(12).default(6), startDay: z.coerce.number().int().min(1).max(31).default(1) });
export const NetWorthQuery = z.object({ months: z.coerce.number().int().min(1).max(24).default(12) });

export const dashboardRoutes = new Hono<AppEnv>()
  .get("/summary", async (c) => {
    const { period } = parseQuery(c, PeriodQuery);
    return c.json(await getSummary(c.var.auth.db, c.var.userId, period, requestToday(c.var.auth)));
  })
  .get("/cashflow", async (c) => {
    const { period, groupBy, categoryId } = parseQuery(c, CashflowQuery);
    return c.json(await getCashflow(c.var.auth.db, c.var.userId, period, groupBy, requestToday(c.var.auth), categoryId));
  })
  .get("/daily", async (c) => {
    const { from, to } = parseQuery(c, DailyQuery);
    return c.json(await getDailySpending(c.var.auth.db, c.var.userId, from, to));
  })
  .get("/spend-by-account", async (c) => {
    const { period } = parseQuery(c, SpendQuery);
    return c.json(await getSpendByAccount(c.var.auth.db, c.var.userId, requestToday(c.var.auth), period));
  })
  .get("/networth", async (c) => {
    const { months } = parseQuery(c, NetWorthQuery);
    return c.json(await getNetWorthTrend(c.var.auth.db, c.var.userId, requestToday(c.var.auth), months));
  })
  .get("/monthly", async (c) => {
    const { months, startDay } = parseQuery(c, MonthlyQuery);
    return c.json(await getMonthly(c.var.auth.db, c.var.userId, requestToday(c.var.auth), months, startDay));
  })
  // Small and cheap: drives the badge on the Transactions item in the navigation.
  .get("/review", async (c) => c.json(await reviewCounts(c.var.auth.db, c.var.userId)));
