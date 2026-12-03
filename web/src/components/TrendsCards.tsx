import { useState } from "react";
import { addDays } from "../../../src/domain/dates";
import type { DailySpendDay } from "../api";
import { glance, rupees, today as istToday } from "../format";
import { heatmapOpacity, heatmapSummary } from "../homeModel";
import { useDailySpending, useMonthly } from "../queries";
import { inOutChart, monthName, movedItems } from "../trendsModel";
import { DayExpensesSheet } from "./HomeHero";
import { Card, Spinner } from "./ui";

const WEEK_HEADS = ["M", "T", "W", "T", "F", "S", "S"] as const;
const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const WEEKS = 8;

function mondayOf(date: string): string {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, d === 0 ? -6 : 1 - d);
}

/** The last eight weeks as a calendar, Monday first; a darker cell is a bigger day, a tick is a no-spend day. */
export function SpendCalendar() {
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
        <span className="text-xs font-semibold text-soft">tap a day</span>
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
  const q = useMonthly(6);
  const months = q.data?.months ?? [];
  const chart = months.length > 1 ? inOutChart(months, W, H, { left: 12, right: 12, top: 18, bottom: 12 }) : null;
  const last = months[months.length - 1];

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold">In and out, 6 months</h2>
        <span className="text-xs font-semibold text-soft">savings rate</span>
      </div>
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
              {chart.points.map((p) => (
                <div key={p.month}>
                  <p className="text-[11px] font-bold text-soft">{MONTH_ABBR[Number(p.month.slice(5, 7)) - 1]}</p>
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
  const q = useMonthly(6);
  const moved = q.data?.moved;
  const items = moved ? movedItems(moved) : [];
  const prev = moved ? monthName(moved.previousMonth) : "last month";

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold">What moved this month</h2>
        <span className="text-xs font-semibold text-soft">vs {prev}</span>
      </div>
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
