import { useState } from "react";
import { ActivityTabs } from "../components/ActivityTabs";
import { Breakdown } from "../components/Breakdown";
import { CashflowCard } from "../components/CashflowCard";
import { InvestmentCharts } from "../components/InvestmentCharts";
import { NetWorthTrend } from "../components/NetWorthTrend";
import { SpendByAccount } from "../components/SpendByAccount";
import { InOutCard, SpendCalendar, WhatMovedCard } from "../components/TrendsCards";

const PERIODS = [
  { key: "cycle", label: "This month" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "ytd", label: "This year" },
] as const;

/** Trends: the calendar, six months of in and out, what moved, then the detail charts, one to a row. */
export function Trends() {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["key"]>("cycle");

  return (
    <div className="mx-auto max-w-[760px] space-y-6">
      <ActivityTabs current="trends" />

      <SpendCalendar />
      <InOutCard />
      <WhatMovedCard />

      <div className="space-y-4 pt-2">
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
        <SpendByAccount period={period} />
        <Breakdown period={period} stacked />
        <NetWorthTrend />
        <InvestmentCharts />
      </div>
    </div>
  );
}
