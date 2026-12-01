import { transactionsLink } from "../filters";
import { rupees, rupeesCompact } from "../format";
import { useSpendByAccount } from "../queries";
import { Link } from "../router";
import { spendChange } from "../spend";
import { Card } from "./ui";

/** Where spending came from: clean v6-style bars with compact +/- vs last month delta. */
export function SpendByAccount({ period = "cycle" }: { period?: string }) {
  const spend = useSpendByAccount(period);
  const d = spend.data;
  if (!d) return null;
  const compared = d.previousTotalPaise > 0;
  const maxSpent = Math.max(1, ...d.accounts.map((a) => a.spentPaise));

  return (
    <section className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold">Spent by account</h2>
        {compared && <span className="text-xs font-semibold text-soft">vs last month</span>}
      </div>

      <Card pad="p-4">
        {d.accounts.length === 0 ? (
          <p className="text-sm text-soft">Nothing spent from your accounts in this period.</p>
        ) : (
          <ul className="space-y-3.5">
            {d.accounts.map((a) => {
              const change = compared ? spendChange(a.spentPaise, a.previousPaise) : null;
              const widthPct = a.spentPaise > 0 ? Math.max(4, Math.round((a.spentPaise / maxSpent) * 100)) : 0;
              return (
                <li key={a.id}>
                  <Link to={transactionsLink({ account: a.id, type: "expense", from: d.period.from, to: d.period.to })} className="block rounded-lg hover:opacity-85">
                    <span className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate font-medium text-ink">{a.name}</span>
                      <span className="amt shrink-0 font-bold text-ink">
                        {rupees(a.spentPaise)}
                        {change && (change.kind === "up" || change.kind === "down") && (
                          <span className={`ml-1.5 text-xs font-semibold ${change.kind === "up" ? "text-bad" : "text-good"}`}>
                            {change.kind === "up" ? "+" : "−"}
                            {rupeesCompact(change.paise)}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-field" aria-hidden="true">
                      <span className="block h-full rounded-full bg-brand" style={{ width: `${widthPct}%` }} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </section>
  );
}
