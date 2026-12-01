import { useState } from "react";
import type { CommitmentsView } from "../api";
import { rupees, rupeesCompact, shortDate } from "../format";
import { buildWeekStrip, type WeekStripDay } from "../homeModel";
import { Link } from "../router";
import { Card, Sheet } from "./ui";

/**
 * Before salary week strip (design system §5.10): 7 day cells starting today.
 * Outgoing amounts in blue; salary day highlighted green; tapping a day opens its commitments sheet.
 */
export function WeekStrip({ commitments, today }: { commitments: CommitmentsView; today: string }) {
  const [selected, setSelected] = useState<WeekStripDay | null>(null);
  const days = buildWeekStrip(commitments.items, today, commitments.until, commitments.basis);
  const lastDay = days[days.length - 1];
  const freePositive = commitments.freeToSpendPaise >= 0;

  return (
    <Card>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-extrabold">Before {commitments.basis === "salary" ? "salary" : "month end"}</h2>
        <Link to="/money#commitments" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">
          Timeline ›
        </Link>
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-1.5" role="group" aria-label="Upcoming 7 days">
        {days.map((d) => {
          const isToday = d.date === today;
          const hasOut = d.outPaise > 0;
          return (
            <button
              key={d.date}
              type="button"
              onClick={() => setSelected(d)}
              aria-label={`${d.weekday} ${d.dayNum}${d.isSalaryDay ? ", salary day" : ""}${hasOut ? `, ${rupeesCompact(d.outPaise)} due` : ", nothing due"}`}
              className={`flex min-h-[72px] min-w-0 flex-col items-center justify-between overflow-hidden rounded-2xl border px-0.5 py-2 text-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:px-1 ${
                d.isSalaryDay
                  ? "border-good/40 bg-field"
                  : isToday
                    ? "border-accent bg-field"
                    : "border-line bg-card hover:bg-field"
              }`}
            >
              <span className={`text-[10px] font-bold sm:text-[11px] ${d.isSalaryDay ? "text-good" : "text-soft"}`}>{d.weekday}</span>
              <span className={`text-sm font-extrabold ${d.isSalaryDay ? "text-good" : "text-ink"}`}>{d.dayNum}</span>
              <span className={`amt max-w-full truncate text-[10px] font-bold sm:text-[11px] ${hasOut ? "text-accent" : d.isSalaryDay ? "text-good" : "text-soft"}`}>
                {hasOut ? rupeesCompact(d.outPaise) : d.isSalaryDay ? "Pay" : "—"}
              </span>
            </button>
          );
        })}
      </div>

      <p className="mt-3 text-sm text-soft">
        {freePositive ? "Free after " : "Short by "}
        {freePositive ? `${lastDay?.weekday ?? "week"}: ` : ""}
        <strong className={`amt font-bold ${freePositive ? "text-ink" : "text-bad"}`}>
          {rupees(Math.abs(commitments.freeToSpendPaise))}
        </strong>
      </p>

      {selected && (
        <Sheet title={`${selected.weekday} ${shortDate(selected.date)}`} onClose={() => setSelected(null)} guard={false}>
          {selected.items.length === 0 ? (
            <p className="text-sm text-soft">
              {selected.isSalaryDay ? "Salary day — no bills due." : "No scheduled bills or EMIs on this day."}
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {selected.items.map((item) => (
                <li key={`${item.key}:${item.date}`} className="flex min-h-12 items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{item.title}</p>
                    <p className="text-xs text-soft">
                      {item.source}
                      {item.accountName ? ` · ${item.accountName}` : ""}
                    </p>
                  </div>
                  <span className="amt shrink-0 font-bold text-accent">{rupees(item.amountPaise)}</span>
                </li>
              ))}
            </ul>
          )}
        </Sheet>
      )}
    </Card>
  );
}
