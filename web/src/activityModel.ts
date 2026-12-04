import { addDays } from "../../src/domain/dates";
import { longDate } from "./format";
import type { Transaction } from "./api";

/** "Today", "Yesterday", else "Wed, 25 Nov". */
export function activityDayLabel(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  return longDate(date);
}

/** What a day came to: income in, spending out. Transfers, bill payments and investments move money without spending it, so they are left out. */
export function dayNetPaise(txns: readonly Pick<Transaction, "type" | "amountPaise">[]): number {
  let net = 0;
  for (const t of txns) {
    if (t.type === "income") net += t.amountPaise;
    else if (t.type === "expense") net -= t.amountPaise;
  }
  return net;
}

/** "−₹552" or "+₹6,994", in whole rupees; empty when the day has no net. */
export function netText(paise: number, format: (p: number) => string): string {
  if (paise === 0) return "";
  return `${paise < 0 ? "−" : "+"}${format(Math.abs(paise))}`;
}
