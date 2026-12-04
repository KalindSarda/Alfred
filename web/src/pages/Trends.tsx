import { useState } from "react";
import { ActivityTabs } from "../components/ActivityTabs";
import { Breakdown } from "../components/Breakdown";
import { CashflowCard } from "../components/CashflowCard";
import { InvestmentCharts } from "../components/InvestmentCharts";
import { NetWorthTrend } from "../components/NetWorthTrend";
import { SpendByAccount } from "../components/SpendByAccount";
import { InOutCard, SpendCalendar, WhatMovedCard } from "../components/TrendsCards";
import { replaceSearch, useSearch } from "../router";
import { searchForTrendsView, type TrendsView, trendsViewFromSearch } from "../trendsView";

const PERIODS = [
  { key: "cycle", label: "This month" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "ytd", label: "This year" },
] as const;

const VIEWS: { value: TrendsView; label: string }[] = [
  { value: "spending", label: "Spending" },
  { value: "wealth", label: "Wealth" },
];

/** Trends: Spending (where the money went first, then the calendar, in and out, what moved) and Wealth (net worth and investments). */
export function Trends() {
  const view = trendsViewFromSearch(useSearch());
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["key"]>("cycle");

  return (
    <div className="mx-auto max-w-[760px] space-y-6">
      <ActivityTabs current="trends" />

      <div role="group" aria-label="Trends view" className="grid grid-cols-2 gap-1 rounded-xl bg-chip p-1">
        {VIEWS.map((v) => (
          <button
            key={v.value}
            type="button"
            aria-pressed={view === v.value}
            onClick={() => replaceSearch(searchForTrendsView(v.value))}
            className={`min-h-10 rounded-lg px-3 text-sm font-bold transition-colors ${view === v.value ? "bg-surface text-ink shadow-sm" : "text-soft hover:text-ink"}`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {view === "spending" ? (
        <>
          <div role="group" aria-label="Period" className="flex gap-1.5 overflow-x-auto pb-1">
            {PERIODS.map((p) => (
              <button
                key={p.key}
                type="button"
                aria-pressed={period === p.key}
                onClick={() => setPeriod(p.key)}
                className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-bold transition-colors ${period === p.key ? "bg-ink text-bg" : "bg-surface text-soft shadow-sm hover:text-ink"}`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <CashflowCard period={period} />
          <SpendCalendar />
          <InOutCard />
          <WhatMovedCard />
          <SpendByAccount period={period} />
          <Breakdown period={period} stacked />
        </>
      ) : (
        <>
          <NetWorthTrend />
          <InvestmentCharts />
        </>
      )}
    </div>
  );
}
