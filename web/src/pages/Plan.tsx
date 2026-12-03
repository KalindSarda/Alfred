import { FreedomPlan } from "../components/FreedomPlan";
import { Goals } from "../components/Goals";
import { EmergencyFundCard, FoundationsCard, MonthReviewCard, MoveFirstCard } from "../components/PlanTabs";
import { Recurring } from "../components/Recurring";
import { type PlanTab, planTabFromSearch, searchForPlanTab } from "../planView";
import { replaceSearch, useSearch } from "../router";
import { BudgetsView } from "./Budgets";
import { ProtectionCard } from "./Protection";

const TABS: { value: PlanTab; label: string }[] = [
  { value: "month", label: "This month" },
  { value: "safety", label: "Safety net" },
  { value: "future", label: "Future" },
];

/** Plan screen in Daylight v6: This month, Safety net, and Future. */
export function Plan() {
  const search = useSearch();
  const tab = planTabFromSearch(search);

  return (
    <div className="plan-muted space-y-6">
      <h1 className="font-display text-3xl font-extrabold">Plan</h1>

      <div role="tablist" aria-label="Plan section" className="grid max-w-md grid-cols-3 gap-1 rounded-xl border border-line bg-surface p-1 shadow-sm">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={tab === t.value}
            onClick={() => replaceSearch(searchForPlanTab(t.value))}
            className={`min-h-10 rounded-lg px-2 text-xs font-bold transition-colors ${
              tab === t.value ? "bg-brand text-white" : "text-soft hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "month" ? (
        <div className="grid items-start gap-6 md:grid-cols-2 md:gap-8">
          <div className="min-w-0 space-y-6">
            <MonthReviewCard />
            <BudgetsView />
          </div>
          <div className="min-w-0 space-y-6">
            <MoveFirstCard />
            <Recurring />
          </div>
        </div>
      ) : tab === "safety" ? (
        <div className="grid items-start gap-6 md:grid-cols-2 md:gap-8">
          <div className="min-w-0 space-y-6">
            <FoundationsCard />
          </div>
          <div className="min-w-0 space-y-6">
            <EmergencyFundCard />
            <ProtectionCard />
          </div>
        </div>
      ) : (
        <div className="grid items-start gap-6 md:grid-cols-2 md:gap-8">
          <div className="min-w-0 space-y-6">
            <Goals />
          </div>
          <div className="min-w-0 space-y-6">
            <FreedomPlan />
          </div>
        </div>
      )}
    </div>
  );
}
