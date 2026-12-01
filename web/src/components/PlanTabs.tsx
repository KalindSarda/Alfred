import { rupees, rupeesCompact } from "../format";
import { useEmergencyFund, useLadder, useMoneyHealth, useRunway, useTransferSuggestion } from "../queries";
import { Card, Spinner } from "./ui";

export function MonthReviewCard() {
  const q = useMoneyHealth("last");
  const d = q.data;

  const needs = d?.needsPct ?? 0;
  const wants = d?.wantsPct ?? 0;
  const saved = d?.savingsRatePct !== null && d?.savingsRatePct !== undefined ? Math.max(0, d.savingsRatePct) : 0;
  const sum = Math.max(1, needs + wants + saved);

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold">How last month went</h2>
        <span className="text-xs font-semibold text-soft">bands, not a score</span>
      </div>
      <Card className="space-y-4 p-4">
        {q.isPending ? (
          <Spinner />
        ) : !d || d.empty ? (
          <p className="text-sm text-soft">Not enough entries from last month yet.</p>
        ) : (
          <>
            <div className="flex h-7 w-full overflow-hidden rounded-xl text-[11px] font-bold text-white">
              {needs > 0 && (
                <div
                  className="flex items-center justify-center truncate bg-brand px-1.5"
                  style={{ width: `${Math.round((needs / sum) * 100)}%` }}
                >
                  Needs {Math.round(needs)}%
                </div>
              )}
              {wants > 0 && (
                <div
                  className="flex items-center justify-center truncate bg-warn px-1.5"
                  style={{ width: `${Math.round((wants / sum) * 100)}%` }}
                >
                  Wants {Math.round(wants)}%
                </div>
              )}
              {saved > 0 && (
                <div
                  className="flex items-center justify-center truncate bg-good px-1.5"
                  style={{ width: `${Math.round((saved / sum) * 100)}%` }}
                >
                  Saved {Math.round(saved)}%
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div>
                <p className="text-[11px] text-soft">Savings rate</p>
                <p className="font-display text-base font-extrabold text-ink">
                  {d.savingsRatePct !== null ? `${Math.round(d.savingsRatePct)}%` : "—"}
                </p>
                {d.savingsBand && (
                  <p className={`text-[11px] font-bold ${d.savingsBand === "strong" ? "text-good" : "text-soft"}`}>
                    {d.savingsBand}
                  </p>
                )}
              </div>
              <div>
                <p className="text-[11px] text-soft">EMI burden</p>
                <p className="font-display text-base font-extrabold text-ink">
                  {d.emiBurdenPct !== null ? `${Math.round(d.emiBurdenPct)}%` : "—"}
                </p>
                {d.emiBand && (
                  <p className={`text-[11px] font-bold ${d.emiBand === "comfortable" ? "text-good" : "text-warn"}`}>
                    {d.emiBand}
                  </p>
                )}
              </div>
              <div>
                <p className="text-[11px] text-soft">Card use</p>
                <p className="font-display text-base font-extrabold text-ink">
                  {d.utilizationPct !== null ? `${Math.round(d.utilizationPct)}%` : "—"}
                </p>
                {d.utilizationPct !== null && (
                  <p className={`text-[11px] font-bold ${d.utilizationPct <= 30 ? "text-good" : "text-warn"}`}>
                    {d.utilizationPct <= 30 ? "under 30%" : "high"}
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </Card>
    </section>
  );
}

export function MoveFirstCard() {
  const q = useTransferSuggestion();
  const d = q.data;
  if (!d || d.none !== null || d.amountPaise <= 0 || !d.from || !d.to) return null;

  return (
    <section className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold">Move first</h2>
        <span className="text-xs font-semibold text-soft">safe to set aside</span>
      </div>
      <Card className="p-4">
        <p className="text-sm text-ink">
          Move <strong className="amt">{rupees(d.amountPaise)}</strong> from{" "}
          <strong>{d.from.name}</strong> to <strong>{d.to.name}</strong> toward your emergency fund.
        </p>
        <p className="mt-1 text-xs text-soft">
          Leaves <span className="amt font-semibold text-ink">{rupeesCompact(d.freeToSpendPaise)}</span> free to spend over the next {d.daysLeft} days.
        </p>
      </Card>
    </section>
  );
}

export function FoundationsCard() {
  const q = useLadder();
  const rows = q.data?.rows ?? [];

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold">Foundations</h2>
        <span className="text-xs font-semibold text-soft">checked together</span>
      </div>
      <Card className="space-y-3 p-4">
        {q.isPending ? (
          <Spinner />
        ) : rows.length === 0 ? (
          <p className="text-sm text-soft">Add an account or goal to see your foundations.</p>
        ) : (
          <div className="space-y-3">
            {rows.map((r) => {
              const pct = r.pct !== null ? Math.max(0, Math.min(100, Math.round(r.pct))) : 0;
              const isOk = r.status === "ok";
              const isAtt = r.status === "attention";
              return (
                <div
                  key={r.key}
                  className={`space-y-1.5 rounded-xl p-2.5 ${isAtt ? "bg-surface ring-1 ring-warn" : ""}`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-bold text-ink">{r.title}</span>
                    <span className={`text-xs font-extrabold ${isOk ? "text-good" : isAtt ? "text-warn" : "text-soft"}`}>
                      {isOk ? "✓" : r.pct !== null ? `${pct}%` : "—"}
                    </span>
                  </div>
                  <p className="text-xs text-soft">
                    {r.detail}
                    {isAtt && <em className="ml-1 font-semibold not-italic text-warn">· Alfred&apos;s focus</em>}
                  </p>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-sunk">
                    <div
                      className={`h-full rounded-full ${isOk ? "bg-good" : isAtt ? "bg-warn" : "bg-brand"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
            <p className="pt-1 text-xs text-soft">Alfred flags one thing at a time, the most important gap.</p>
          </div>
        )}
      </Card>
    </section>
  );
}

export function EmergencyFundCard() {
  const ef = useEmergencyFund();
  const rw = useRunway();
  const d = ef.data;

  const lifePct = d?.targets.lifestyle.pct ?? 0;
  const essPct = d?.targets.essentials.pct ?? 0;

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold">Emergency fund</h2>
        <span className="text-xs font-semibold text-soft">{d ? `${d.months} months target` : "6 months rule of thumb"}</span>
      </div>
      <Card className="space-y-3 p-4">
        {ef.isPending ? (
          <Spinner />
        ) : !d ? (
          <p className="text-sm text-soft">Could not load emergency fund.</p>
        ) : (
          <>
            <div className="space-y-1">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-soft">Living costs</span>
                <span className="font-bold text-ink">
                  {d.monthsOnLifestyle !== null ? `${d.monthsOnLifestyle.toFixed(1)} of ${d.months} months` : "—"}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-sunk">
                <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, Math.max(0, lifePct))}%` }} />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-soft">Essentials only</span>
                <span className="font-bold text-ink">
                  {d.monthsOnEssentials !== null ? `${d.monthsOnEssentials.toFixed(1)} of ${d.months} months` : "—"}
                  {essPct >= 100 ? " ✓" : ""}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-sunk">
                <div className="h-full rounded-full bg-good" style={{ width: `${Math.min(100, Math.max(0, essPct))}%` }} />
              </div>
            </div>

            {d.gapPaise !== null && d.gapPaise > 0 && (
              <p className="text-xs text-ink">
                <strong className="amt">{rupeesCompact(d.gapPaise)}</strong> still to go to reach {d.months} months of living costs.
              </p>
            )}

            {rw.data?.months !== null && rw.data?.months !== undefined && (
              <p className="text-xs text-soft">
                Runway: your banks would cover <strong className="text-ink">{rw.data.months.toFixed(1)} months</strong> of essentials.
              </p>
            )}
          </>
        )}
      </Card>
    </section>
  );
}
