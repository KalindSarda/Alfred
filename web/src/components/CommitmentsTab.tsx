import { useState } from "react";
import { buildTimelineRows, simulateLoanPartPay } from "../commitmentsAndInvestmentsModel";
import { rupees, rupeesCompact, shortDate, today } from "../format";
import { useCommitments, useLoans } from "../queries";
import { BlockedFunds } from "./BlockedFunds";
import { EmiPlans } from "./EmiPlans";
import { LentBorrowed } from "./LentBorrowed";
import { Loans } from "./Loans";
import { Card, Spinner } from "./ui";

const SOURCE_LABEL: Record<string, string> = {
  card: "Card bill",
  emi: "Card EMI",
  loan: "Loan EMI",
  recurring: "Recurring",
  debt: "Owed",
  insurance: "Insurance",
};

function UntilSalaryCard() {
  const q = useCommitments();
  const data = q.data;
  const timeline = data ? buildTimelineRows(data) : null;

  return (
    <section className="space-y-3">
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
              Free to spend: <span className="amt font-bold text-ink">{rupees(data.freeToSpendPaise)}</span>
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-line pb-2 text-xs text-soft">
              <span>Safe to spend now</span>
              <span className="amt font-bold text-ink">{rupees(data.safeToSpendPaise)}</span>
            </div>

            <ul className="space-y-2.5">
              {timeline.rows.map((r) => (
                <li
                  key={r.item.key}
                  className={`flex items-start justify-between gap-3 rounded-xl px-2.5 py-2 ${
                    r.shortfall ? "bg-bad-bg text-bad" : ""
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className={`mt-1.5 size-2 shrink-0 rounded-full ${r.shortfall ? "bg-bad" : "bg-brand"}`}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ink">{r.item.title}</p>
                      <p className="text-xs text-soft">
                        {shortDate(r.item.date)} · {r.item.accountName ?? SOURCE_LABEL[r.item.source] ?? r.item.source}
                        {r.item.counted ? " · already held back" : ""}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="amt text-sm font-bold text-ink">−{rupeesCompact(r.item.amountPaise)}</p>
                    <p className={`amt text-[11px] font-semibold ${r.shortfall ? "text-bad" : "text-soft"}`}>
                      {r.shortfall ? "short " : "left "}
                      {rupeesCompact(Math.abs(r.runningPaise))}
                    </p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between border-t border-line pt-2.5 text-sm font-bold">
              <span className="text-ink">Free to spend</span>
              <span className={`amt ${data.freeToSpendPaise < 0 ? "text-bad" : "text-good"}`}>
                {rupees(data.freeToSpendPaise)}
              </span>
            </div>
          </div>
        )}
      </Card>
    </section>
  );
}

function LoanWhatIfCard() {
  const q = useLoans("active");
  const activeLoans = (q.data?.loans ?? []).filter((l) => l.status === "active" && l.outstandingPaise > 0);
  const [selectedId, setSelectedId] = useState<string>("");
  const [mode, setMode] = useState<"shorten" | "lower">("shorten");
  const [prepayRupees, setPrepayRupees] = useState<number>(50000);

  if (activeLoans.length === 0) return null;
  const loan = activeLoans.find((l) => l.id === selectedId) ?? activeLoans[0]!;
  const maxRupees = Math.max(10000, Math.min(500000, Math.floor(loan.outstandingPaise / 100)));
  const clampedRupees = Math.min(prepayRupees, maxRupees);
  const sim = simulateLoanPartPay(loan, clampedRupees * 100, mode, today());

  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-soft">What if I part-pay?</p>
          <p className="text-sm font-extrabold text-ink">{loan.name}</p>
        </div>
        {activeLoans.length > 1 && (
          <select
            aria-label="Choose loan to simulate"
            value={loan.id}
            onChange={(e) => setSelectedId(e.target.value)}
            className="min-h-10 rounded-xl border border-line bg-surface px-2.5 text-xs font-bold text-ink"
          >
            {activeLoans.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="flex items-baseline justify-between">
        <span className="text-xs text-soft">Part-payment</span>
        <span className="font-display amt text-lg font-extrabold text-ink">{rupees(clampedRupees * 100)}</span>
      </div>

      <input
        type="range"
        min={5000}
        max={maxRupees}
        step={5000}
        value={clampedRupees}
        onChange={(e) => setPrepayRupees(Number(e.target.value))}
        aria-label="Part-payment amount"
        className="w-full accent-brand"
      />

      <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface p-1" role="group" aria-label="Part-payment mode">
        <button
          type="button"
          onClick={() => setMode("shorten")}
          aria-pressed={mode === "shorten"}
          className={`min-h-10 rounded-lg px-2 text-xs font-bold transition-colors ${
            mode === "shorten" ? "bg-brand text-white" : "text-soft hover:text-ink"
          }`}
        >
          Finish sooner
        </button>
        <button
          type="button"
          onClick={() => setMode("lower")}
          aria-pressed={mode === "lower"}
          className={`min-h-10 rounded-lg px-2 text-xs font-bold transition-colors ${
            mode === "lower" ? "bg-brand text-white" : "text-soft hover:text-ink"
          }`}
        >
          Lower EMI
        </button>
      </div>

      {sim && (
        <p className="rounded-xl bg-surface px-3 py-2 text-xs text-ink">
          {mode === "shorten" ? (
            <>
              Done <strong>{sim.monthsSaved} months</strong> sooner,{" "}
              <strong className="amt">{rupees(sim.interestSavedPaise)}</strong> less interest. Same EMI.
            </>
          ) : (
            <>
              EMI drops to <strong className="amt">{rupees(sim.newEmiPaise)}</strong> (−
              <span className="amt">{rupees(sim.emiDropPaise)}</span> a month),{" "}
              <strong className="amt">{rupees(sim.interestSavedPaise)}</strong> less interest.
            </>
          )}
        </p>
      )}
    </Card>
  );
}

/** Money > Commitments tab: Until salary timeline, Bank loans + What-if, Card EMIs, Lent/borrowed, and IPO holds. */
export function CommitmentsTab() {
  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <div className="min-w-0 space-y-6">
        <UntilSalaryCard />
        <EmiPlans />
        <BlockedFunds />
      </div>
      <div className="min-w-0 space-y-6">
        <LoanWhatIfCard />
        <Loans />
        <LentBorrowed />
      </div>
    </div>
  );
}
