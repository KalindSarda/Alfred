import { useState } from "react";
import { ActivityTabs } from "../components/ActivityTabs";
import { Breakdown } from "../components/Breakdown";
import { CashflowCard } from "../components/CashflowCard";
import { InvestmentCharts } from "../components/InvestmentCharts";
import { NetWorthTrend } from "../components/NetWorthTrend";
import { SpendByAccount } from "../components/SpendByAccount";
import { useSidebar, useWide } from "../useWide";

const PERIODS = [
  { key: "cycle", label: "This month" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "ytd", label: "This year" },
] as const;

/** The charts in one place: where the money went, by category and merchant, by account, and net worth over time. */
export function Trends() {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["key"]>("cycle");
  const wide = useWide();
  const sidebar = useSidebar();

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-extrabold">{sidebar ? "Trends" : "Activity"}</h1>
      {!sidebar && <ActivityTabs current="trends" />}

      <div role="group" aria-label="Period" className="flex gap-1 overflow-x-auto pb-1">
        {PERIODS.map((p) => (
          <button
            key={p.key}
            type="button"
            aria-pressed={period === p.key}
            onClick={() => setPeriod(p.key)}
            className={`min-h-11 shrink-0 rounded-full px-3.5 text-sm font-bold transition-colors ${
              period === p.key ? "bg-brand text-white" : "bg-sunk text-soft hover:text-ink"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-6 md:grid-cols-2">
        <div className="min-w-0 space-y-6">
          <CashflowCard period={period} />
          <SpendByAccount period={period} />
          <NetWorthTrend />
        </div>
        <div className="min-w-0 space-y-6">
          <Breakdown period={period} stacked={!wide} />
          <InvestmentCharts />
        </div>
      </div>
    </div>
  );
}
