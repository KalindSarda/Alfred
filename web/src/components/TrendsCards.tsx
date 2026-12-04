import { useState } from "react";
import { addDays } from "../../../src/domain/dates";
import type { DailySpendDay } from "../api";
import { glance, rupees, today as istToday } from "../format";
import { heatmapOpacity, heatmapSummary } from "../homeModel";
import { useLocalPref } from "../localPref";
import { Link } from "../router";
import { useDailySpending, useMonthly, useSettings } from "../queries";
import { inOutChart, monthName, movedItems } from "../trendsModel";
import { DayExpensesSheet } from "./HomeHero";
import { Card, Spinner } from "./ui";

const WEEK_HEADS = ["M", "T", "W", "T", "F", "S", "S"] as const;
const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const WEEK_CHOICES = ["4", "8", "12"] as const;

/** How the months in In and out and What moved are cut: from the person's own start day, or calendar months. */
function useMonthBasis() {
  const settings = useSettings();
  const startDay = settings.data?.periodStartDay ?? 1;
  const [basis, setBasis] = useLocalPref("alfred.monthBasis", "own", ["own", "calendar"] as const);
  const own = startDay > 1 && basis === "own";
  return { startDay: own ? startDay : 1, ownDay: startDay, basis, setBasis, canChoose: startDay > 1 };
}

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;

/** "25 Oct" from "2026-10-25". */
const dayMonth = (date: string) => `${Number(date.slice(8, 10))} ${MONTH_ABBR[Number(date.slice(5, 7)) - 1]}`;

function BasisToggle({ b }: { b: ReturnType<typeof useMonthBasis> }) {
  if (!b.canChoose) {
    return (
      <p className="text-xs text-soft">
        Months run from the 1st. <Link to="/settings#month" className="font-semibold text-accent">Start on your salary day</Link>
      </p>
    );
  }
  return (
    <div role="group" aria-label="Month starts" className="grid grid-cols-2 gap-1 rounded-xl bg-chip p-1">
      {(
        [
          ["own", `From the ${ordinal(b.ownDay)}`],
          ["calendar", "1st of month"],
        ] as const
      ).map(([value, label]) => (
        <button key={value} type="button" aria-pressed={b.basis === value} onClick={() => b.setBasis(value)} className={`min-h-11 rounded-lg px-3 text-xs font-bold ${b.basis === value ? "bg-surface text-ink shadow-sm" : "text-soft hover:text-ink"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

function mondayOf(date: string): string {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, d === 0 ? -6 : 1 - d);
}

/** The last eight weeks as a calendar, Monday first; a darker cell is a bigger day, a tick is a no-spend day. */
export function SpendCalendar() {
  const [weeksChoice, setWeeks] = useLocalPref("alfred.heatmapWeeks", "4", WEEK_CHOICES);
  const WEEKS = Number(weeksChoice);
  const todayDate = istToday();
  const from = addDays(mondayOf(todayDate), -7 * (WEEKS - 1));
  const to = addDays(mondayOf(todayDate), 6);
  const daily = useDailySpending(from, to);
  const [selected, setSelected] = useState<DailySpendDay | null>(null);
  const days = daily.data?.days ?? [];
  const max = Math.max(0, ...days.map((d) => d.spendPaise));
  const weeks = Array.from({ length: WEEKS }, (_, w) => days.slice(w * 7, w * 7 + 7));

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold">Every day, last {WEEKS} weeks</h2>
        <div role="group" aria-label="Weeks shown" className="flex gap-1 rounded-lg bg-chip p-0.5">
          {WEEK_CHOICES.map((w) => (
            <button key={w} type="button" aria-pressed={weeksChoice === w} onClick={() => setWeeks(w)} className={`min-h-10 rounded-md px-3 text-xs font-bold ${weeksChoice === w ? "bg-surface text-ink shadow-sm" : "text-soft hover:text-ink"}`}>
              {w}w
            </button>
          ))}
        </div>
      </div>
      <Card className="space-y-2 p-4">
        {daily.isPending ? (
          <Spinner />
        ) : (
          <>
            <div className="grid grid-cols-[2rem_repeat(7,1fr)] gap-1.5 text-center text-[11px] font-bold text-soft" aria-hidden="true">
              <span />
              {WEEK_HEADS.map((h, i) => (
                <span key={`${h}-${i}`}>{h}</span>
              ))}
            </div>
            <div role="group" aria-label={heatmapSummary(days, todayDate).replace("Last 14 days", `Last ${WEEKS} weeks`)} className="space-y-1.5">
              {weeks.map((week, w) => {
                const first = week[0];
                const label = first && (w === 0 || first.date.slice(5, 7) !== weeks[w - 1]?.[0]?.date.slice(5, 7)) ? MONTH_ABBR[Number(first.date.slice(5, 7)) - 1] : "";
                return (
                  <div key={first?.date ?? w} className="grid grid-cols-[2rem_repeat(7,1fr)] items-center gap-1.5">
                    <span className="text-[11px] font-bold text-soft">{label}</span>
                    {week.map((d) => {
                      const future = d.date > todayDate;
                      const zero = !future && d.spendPaise === 0;
                      const opacity = heatmapOpacity(d.spendPaise, max);
                      return (
                        <button
                          key={d.date}
                          type="button"
                          disabled={future}
                          onClick={() => setSelected(d)}
                          aria-label={`${d.date}: ${future ? "upcoming" : zero ? "no spend" : rupees(d.spendPaise)}`}
                          className={`flex h-10 items-center justify-center rounded-lg text-[11px] font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${future ? "bg-field/50 text-soft/40" : zero ? "bg-chip text-good" : "text-ink"}`}
                          style={!future && !zero ? { backgroundColor: `color-mix(in oklab, var(--d-orange) ${Math.round(opacity * 100)}%, var(--field))` } : undefined}
                        >
                          {future ? "" : zero ? "✓" : Number(d.date.slice(8, 10))}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
            <p className="pt-1 text-xs text-soft">{heatmapSummary(days, todayDate).replace("Last 14 days", `Last ${WEEKS} weeks`)}</p>
          </>
        )}
      </Card>
      {selected && <DayExpensesSheet day={selected} onClose={() => setSelected(null)} />}
    </section>
  );
}

const W = 360;
const H = 150;

/** Six months of In and Out as two lines; the gap between them is what was kept. */
export function InOutCard() {
  const b = useMonthBasis();
  const q = useMonthly(6, b.startDay);
  const months = q.data?.months ?? [];
  const chart = months.length > 1 ? inOutChart(months, W, H, { left: 12, right: 12, top: 18, bottom: 12 }) : null;
  const last = months[months.length - 1];

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold">In and out, 6 months</h2>
        <span className="text-xs font-semibold text-soft">savings rate</span>
      </div>
      <BasisToggle b={b} />
      <Card className="p-4">
        {q.isPending ? (
          <Spinner />
        ) : q.isError || !chart || !last ? (
          <p className="py-6 text-center text-sm text-soft">Not enough months to draw yet.</p>
        ) : (
          <>
            <div className="mb-1 flex justify-between text-xs font-bold">
              <span className="text-accent">In {glance(last.incomePaise)}</span>
              <span style={{ color: "var(--d-orange)" }}>Out {glance(last.expensePaise)}</span>
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`In and out for the last ${months.length} months. This month: in ${glance(last.incomePaise)}, out ${glance(last.expensePaise)}.`}>
              {chart.bands.map((b, i) => (
                <polygon key={i} points={b.points} style={{ fill: b.kept ? "color-mix(in oklab, var(--d-green) 28%, transparent)" : "color-mix(in oklab, var(--d-red) 22%, transparent)" }} />
              ))}
              <path d={chart.inPath} fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
              <path d={chart.outPath} fill="none" stroke="var(--d-orange)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
              {chart.points.map((p) => (
                <g key={p.month}>
                  <circle cx={p.x} cy={p.inY} r={3} fill="var(--accent)" />
                  <circle cx={p.x} cy={p.outY} r={3} fill="var(--d-orange)" />
                </g>
              ))}
            </svg>
            <div className="mt-2 grid gap-1 text-center" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>
              {chart.points.map((p, i) => (
                <div key={p.month}>
                  {b.startDay > 1 && months[i] ? (
                    <p className="text-[10px] leading-tight font-bold text-soft">
                      {dayMonth(months[i].from)}
                      <br />– {dayMonth(months[i].to)}
                    </p>
                  ) : (
                    <p className="text-[11px] font-bold text-soft">{MONTH_ABBR[Number(p.month.slice(5, 7)) - 1]}</p>
                  )}
                  <p className={`text-xs font-extrabold ${p.ratePct === null ? "text-soft" : p.ratePct >= 20 ? "text-good" : p.ratePct >= 0 ? "text-ink" : "text-bad"}`}>{p.ratePct === null ? "—" : `${p.ratePct}%`}</p>
                </div>
              ))}
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-soft">
              <span aria-hidden="true" className="inline-block size-3 rounded-[3px]" style={{ background: "color-mix(in oklab, var(--d-green) 40%, transparent)" }} />
              kept: the gap where In is above Out
            </p>
          </>
        )}
      </Card>
    </section>
  );
}

/** The categories that moved most against last month over the same days: red for more spent, green for less. */
export function WhatMovedCard() {
  const b = useMonthBasis();
  const q = useMonthly(6, b.startDay);
  const moved = q.data?.moved;
  const items = moved ? movedItems(moved) : [];
  const prev = moved ? (b.startDay > 1 ? `${dayMonth(moved.previousFrom)} – ${dayMonth(moved.previousTo)}` : monthName(moved.previousMonth)) : "last month";

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold">What moved this month</h2>
        <span className="text-xs font-semibold text-soft">vs {prev}</span>
      </div>
      <BasisToggle b={b} />
      <Card pad="p-0">
        {q.isPending ? (
          <div className="p-4">
            <Spinner />
          </div>
        ) : items.length === 0 ? (
          <p className="p-4 text-sm text-soft">Nothing has changed much yet this month.</p>
        ) : (
          <>
            <ul className="divide-y divide-line">
              {items.map((i) => (
                <li key={i.name} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{i.name}</span>
                    <span className="block truncate text-sm text-soft">
                      {glance(Math.abs(i.deltaPaise))} {i.deltaPaise > 0 ? "more" : "less"} than {prev}
                    </span>
                  </span>
                  <span className={`amt shrink-0 font-bold tabular-nums ${i.deltaPaise > 0 ? "text-bad" : "text-good"}`}>
                    {i.deltaPaise > 0 ? "+" : "−"}
                    {glance(Math.abs(i.deltaPaise))}
                  </span>
                </li>
              ))}
            </ul>
            <p className="border-t border-line px-4 py-2 text-xs text-soft">
              The first {moved?.days} days of each month, so the two are fair to compare.
            </p>
          </>
        )}
      </Card>
    </section>
  );
}
