import { buildTimelineRows } from "../commitmentsAndInvestmentsModel";
import { dayLabel, rupeesCompact, shortDate } from "../format";
import { useCommitments } from "../queries";
import { BlockedFunds } from "./BlockedFunds";
import { EmiPlans } from "./EmiPlans";
import { LentBorrowed } from "./LentBorrowed";
import { Loans } from "./Loans";
import { Amount, Card, Spinner } from "./ui";

const SOURCE_DOT: Record<string, string> = {
  recurring: "bg-d-purple",
  card: "bg-d-blue",
  loan: "bg-d-orange",
  emi: "bg-d-indigo",
  debt: "bg-d-pink",
  insurance: "bg-d-teal",
};

function UntilSalaryCard() {
  const q = useCommitments();
  const data = q.data;
  const timeline = data ? buildTimelineRows(data) : null;

  return (
    <section className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold">{data?.basis === "month" ? "Until month end" : "Until salary"}</h2>
        {data && <span className="text-xs font-semibold text-soft">{shortDate(data.until)}</span>}
      </div>

      <Card className="p-4">
        {q.isPending ? (
          <Spinner />
        ) : !data || !timeline ? (
          <p className="text-sm text-soft">Could not load upcoming commitments.</p>
        ) : timeline.rows.length === 0 ? (
          <div className="space-y-1">
            <p className="text-sm font-semibold text-ink">Nothing scheduled before {shortDate(data.until)}.</p>
            <p className="text-xs text-soft">
              Free to spend: <Amount paise={data.freeToSpendPaise} className="font-bold text-ink" />
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between border-b border-line pb-2 text-xs text-soft">
              <span>Safe to spend now</span>
              <Amount paise={data.safeToSpendPaise} className="font-bold text-ink" />
            </div>

            <ul className="divide-y divide-line/60">
              {timeline.rows.map((r) => (
                <li
                  key={r.item.key}
                  className={`flex items-center justify-between gap-3 py-2.5 ${
                    r.shortfall ? "-mx-2 rounded-xl bg-bad-bg px-2 text-bad" : ""
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="w-14 shrink-0 text-xs font-medium text-soft">{dayLabel(r.item.date)}</span>
                    <span
                      aria-hidden="true"
                      className={`size-2.5 shrink-0 rounded-full ${r.shortfall ? "bg-d-red" : (SOURCE_DOT[r.item.source] ?? "bg-d-blue")}`}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ink">{r.item.title}</p>
                      <p className="truncate text-xs text-soft">
                        {r.item.counted ? "already held back" : `leaves ${rupeesCompact(r.item.amountPaise)}`}
                      </p>
                    </div>
                  </div>
                  <span className={`shrink-0 text-sm font-bold tabular-nums ${r.shortfall ? "text-bad" : "text-ink"}`}>
                    {r.shortfall ? "−" : ""}
                    <Amount paise={Math.abs(r.runningPaise)} />
                  </span>
                </li>
              ))}
              {data.basis === "salary" && (
                <li className="flex items-center gap-3 py-2.5">
                  <span className="w-14 shrink-0 text-xs font-bold text-good">{dayLabel(data.until)}</span>
                  <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-d-green" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-good">Salary</p>
                    <p className="truncate text-xs text-soft">your month starts again</p>
                  </div>
                </li>
              )}
            </ul>

            <p className="border-t border-line pt-2.5 text-xs text-soft">
              Right-hand figures: what&apos;s free after each one. Card bills are already held back in safe to spend.
            </p>
          </div>
        )}
      </Card>
    </section>
  );
}

/** Money > Commitments tab: Daylight v6 2-column grid matching Image 1. */
export function CommitmentsTab() {
  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <div className="min-w-0 space-y-6">
        <UntilSalaryCard />
        <EmiPlans />
      </div>
      <div className="min-w-0 space-y-6">
        <Loans />
        <LentBorrowed />
        <BlockedFunds />
      </div>
    </div>
  );
}
