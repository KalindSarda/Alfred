import { rupees, rupeesCompact } from "../format";
import { emptyFilters, filtersToSearch } from "../filters";
import type { HomeMosaicItem } from "../homeModel";
import { useBudgets, useCashflowByCategory } from "../queries";
import { Link } from "../router";
import { Sheet, Spinner } from "./ui";

/**
 * Detail sheet opened when tapping any Home mosaic category tile (design system §5.9):
 * colour dot, category name, share, big amount, budget pace bar (if budgeted), "Where" merchants, and link to Activity.
 */
export function CategoryDetailSheet({
  item,
  period,
  mode,
  onClose,
}: {
  item: HomeMosaicItem;
  period: string;
  mode: "out" | "in";
  onClose: () => void;
}) {
  const budgets = useBudgets();
  const merchants = useCashflowByCategory(period, item.categoryId);

  const budget = mode === "out" && item.categoryId && item.categoryId !== "none"
    ? budgets.data?.items.find((b) => b.categoryId === item.categoryId)
    : undefined;

  const merchantRows = mode === "out" ? (merchants.data?.expenses ?? []) : (merchants.data?.income ?? []);
  const topMerchants = merchantRows.slice(0, 6);
  const maxMerchant = topMerchants[0]?.amountPaise ?? 1;

  const search = filtersToSearch({
    ...emptyFilters,
    type: mode === "out" ? "expense" : "income",
    categories: [item.categoryId ?? "none"],
    from: merchants.data?.period.from ?? "",
    to: merchants.data?.period.to ?? "",
  });
  const activityTo = `/activity?${search}`;

  const pctBudget = budget && budget.limitPaise > 0 ? Math.min(100, Math.round((budget.spentPaise / budget.limitPaise) * 100)) : 0;
  const overBudget = budget ? budget.spentPaise > budget.limitPaise : false;

  return (
    <Sheet title={item.label} onClose={onClose} guard={false}>
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span
              className="size-3.5 shrink-0 rounded-full"
              style={{ background: `var(--d-${item.color})` }}
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-soft">
                {mode === "out" ? "Spending this month" : "Income this month"}
                {item.pctOfIncome > 0 ? ` · ${item.pctOfIncome}% of income` : ""}
              </p>
            </div>
          </div>
          <p className="font-display amt text-2xl font-extrabold">{rupees(item.paise)}</p>
        </div>

        {budget && (
          <div className="rounded-2xl bg-field p-3.5">
            <div className="mb-2 flex items-baseline justify-between gap-2 text-sm">
              <span className="font-semibold">Monthly budget</span>
              <span className={`amt font-semibold ${overBudget ? "text-bad" : "text-soft"}`}>
                {rupeesCompact(budget.spentPaise)} of {rupeesCompact(budget.limitPaise)}
                {overBudget ? ` (${rupeesCompact(budget.spentPaise - budget.limitPaise)} over)` : ""}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-chip">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${pctBudget}%`,
                  background: overBudget ? "var(--bad-fill)" : `var(--d-${item.color})`,
                }}
              />
            </div>
          </div>
        )}

        <div>
          <h3 className="mb-2.5 text-xs font-bold tracking-wide text-soft uppercase">Where</h3>
          {merchants.isPending ? (
            <Spinner label="Loading merchants" />
          ) : topMerchants.length === 0 ? (
            <p className="text-sm text-soft">No entries in this category yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {topMerchants.map((m) => {
                const widthPct = Math.max(6, Math.round((m.amountPaise / maxMerchant) * 100));
                return (
                  <li key={m.key || m.name} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="truncate font-medium">{m.name}</span>
                      <span className="amt shrink-0 font-semibold">{rupees(m.amountPaise)}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-field">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${widthPct}%`, background: `var(--d-${item.color})`, opacity: 0.75 }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-end border-t border-line pt-3">
          <Link
            to={activityTo}
            onClick={onClose}
            className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-bold text-accent hover:bg-chip"
          >
            See entries in Activity ›
          </Link>
        </div>
      </div>
    </Sheet>
  );
}
