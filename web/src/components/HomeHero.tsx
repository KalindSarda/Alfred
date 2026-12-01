import { useEffect, useState } from "react";
import { api, type Allowance, type CommitmentsView, type DailySpendDay } from "../api";
import { emptyFilters } from "../filters";
import { rupees, rupeesCompact, shortDate } from "../format";
import { heatmapOpacity, heatmapSummary, twoWeekHeatmapRange } from "../homeModel";
import { useDailySpending, useRefreshMoney, useTransactions } from "../queries";
import { useToast } from "./toast";
import { Card, Sheet, Spinner } from "./ui";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Animates a paise number over 900 ms ease-out quart (design system §4), unless reduced motion is requested. */
function useNumberRoll(target: number): number {
  const [shown, setShown] = useState(target);
  useEffect(() => {
    if (reduced()) {
      setShown(target);
      return;
    }
    const start = shown;
    if (start === target) return;
    const t0 = performance.now();
    const dur = 900;
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - (1 - p) ** 4;
      setShown(Math.round(start + (target - start) * eased));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return shown;
}

const HEATMAP_HEADERS = ["M", "T", "W", "T", "F", "S", "S"] as const;

function DayExpensesSheet({ day, onClose }: { day: DailySpendDay; onClose: () => void }) {
  const txns = useTransactions({ ...emptyFilters, from: day.date, to: day.date, type: "expense", status: "confirmed" });
  const items = txns.data?.pages[0]?.items ?? [];

  return (
    <Sheet title={`Spent on ${shortDate(day.date)}`} onClose={onClose} guard={false}>
      {txns.isPending ? (
        <Spinner label="Loading entries" />
      ) : items.length === 0 ? (
        <p className="text-sm text-soft">
          {day.nothingToday ? "Marked as nothing spent today." : "No confirmed expenses on this day."}
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((t) => (
            <li key={t.id} className="flex min-h-12 items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate font-semibold">{t.merchant || t.note || "Expense"}</p>
                {t.note && t.merchant && <p className="truncate text-xs text-soft">{t.note}</p>}
              </div>
              <span className="amt shrink-0 font-bold text-ink">{rupees(t.amountPaise)}</span>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

export function HomeHero({
  commitments,
  allowance,
  today,
}: {
  commitments: CommitmentsView;
  allowance: Allowance | undefined;
  today: string;
}) {
  const [view, setView] = useState<"free" | "week">("free");
  const [selectedDay, setSelectedDay] = useState<DailySpendDay | null>(null);
  const [busyNothing, setBusyNothing] = useState(false);
  const refresh = useRefreshMoney();
  const toast = useToast();

  const { from, to } = twoWeekHeatmapRange(today);
  const daily = useDailySpending(from, to);

  const freePaise = commitments.freeToSpendPaise;
  const weekPaise = allowance?.week
    ? allowance.week.overPaise > 0
      ? -allowance.week.overPaise
      : allowance.week.leftPaise
    : freePaise;
  const displayPaise = useNumberRoll(view === "free" ? freePaise : weekPaise);

  const markNothing = async () => {
    setBusyNothing(true);
    try {
      await api.post("/api/allowance/nothing-today", {});
      await refresh();
      toast.show("No-spend day logged");
    } finally {
      setBusyNothing(false);
    }
  };

  const days = daily.data?.days ?? [];
  const maxSpend = Math.max(0, ...days.map((d) => d.spendPaise));

  return (
    <Card pad="p-5 md:p-6">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold tracking-wide text-soft uppercase">
          {view === "free" ? "Free to spend" : "This week"}
        </p>

        <div className="inline-flex shrink-0 rounded-xl bg-chip p-1" role="group" aria-label="Hero view">
          <button
            type="button"
            onClick={() => setView("free")}
            aria-pressed={view === "free"}
            className={`min-h-9 rounded-lg px-2.5 text-xs font-bold transition-colors ${
              view === "free" ? "bg-brand text-white" : "text-soft hover:text-ink"
            }`}
          >
            Free
          </button>
          <button
            type="button"
            onClick={() => setView("week")}
            aria-pressed={view === "week"}
            className={`min-h-9 rounded-lg px-2.5 text-xs font-bold transition-colors ${
              view === "week" ? "bg-brand text-white" : "text-soft hover:text-ink"
            }`}
          >
            Week
          </button>
        </div>
      </div>

      <p
        aria-live="polite"
        className={`font-display amt mt-1.5 whitespace-nowrap text-[36px] leading-[1.05] font-extrabold tracking-tight sm:text-[42px] lg:text-[50px] ${
          displayPaise < 0 ? "text-bad" : "text-ink"
        }`}
      >
        {rupees(displayPaise)}
      </p>

      {view === "free" ? (
        <p className="mt-2.5 text-sm text-soft">
          {commitments.basis === "salary" ? `Until salary (${shortDate(commitments.until)})` : `Until ${shortDate(commitments.until)}`}
          {commitments.commitmentsPaise > 0 ? (
            <>
              {" · after "}
              <span className="amt font-semibold text-ink">{rupeesCompact(commitments.commitmentsPaise)}</span>
              {" due"}
            </>
          ) : (
            " · no unpaid bills due before then"
          )}
        </p>
      ) : (
        <div className="mt-4 space-y-3 border-t border-line pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm">
              <span className="font-bold text-ink">
                {allowance?.streak.current ?? 0}d
              </span>{" "}
              <span className="text-soft">no-spend streak</span>
              {allowance?.pace && (
                <span className="text-soft">
                  {" · "}
                  {allowance.pace.aheadPaise >= 0
                    ? `${rupeesCompact(allowance.pace.aheadPaise)} under pace`
                    : `${rupeesCompact(-allowance.pace.aheadPaise)} ahead of pace`}
                </span>
              )}
            </div>
            {!allowance?.nothingToday && (
              <button
                type="button"
                disabled={busyNothing}
                onClick={markNothing}
                className="min-h-9 rounded-xl bg-chip px-3 text-xs font-bold text-accent hover:bg-field disabled:opacity-50"
              >
                {busyNothing ? "Saving…" : "Nothing today"}
              </button>
            )}
          </div>

          {days.length > 0 && (
            <div>
              <div className="mb-1 grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-soft" aria-hidden="true">
                {HEATMAP_HEADERS.map((h, i) => (
                  <span key={`${h}-${i}`}>{h}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5" role="group" aria-label={heatmapSummary(days, today)}>
                {days.map((d) => {
                  const future = d.date > today;
                  const zero = !future && d.spendPaise === 0;
                  const opacity = heatmapOpacity(d.spendPaise, maxSpend);
                  return (
                    <button
                      key={d.date}
                      type="button"
                      disabled={future}
                      onClick={() => setSelectedDay(d)}
                      aria-label={`${shortDate(d.date)}: ${future ? "upcoming" : zero ? "no spend" : rupees(d.spendPaise)}`}
                      className={`flex h-9 items-center justify-center rounded-lg text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        future
                          ? "bg-field/50 text-soft/40"
                          : zero
                            ? "bg-chip text-good"
                            : "text-ink"
                      }`}
                      style={!future && !zero ? { backgroundColor: `color-mix(in oklab, var(--d-orange) ${Math.round(opacity * 100)}%, var(--field))` } : undefined}
                    >
                      {future ? "" : zero ? "✓" : ""}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {selectedDay && <DayExpensesSheet day={selectedDay} onClose={() => setSelectedDay(null)} />}
    </Card>
  );
}
