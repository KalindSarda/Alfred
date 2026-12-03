import { useState } from "react";
import { parseIstDate } from "../../../src/domain/dates";
import { bandSegments, foundationShow, monthsFromNow } from "../planModel";
import { api, describeError, type Reserve } from "../api";
import { glance, rupees, shortDate, today } from "../format";
import { BAND, FundSettings, LadderSettings, Row, TransferBox } from "../pages/Freedom";
import { useAllowance, useEmergencyFund, useLadder, useMoneyHealth, useRefreshMoney, useRunway, useTransferSuggestion } from "../queries";
import { ReserveSheet } from "./Allowance";
import { useToast } from "./toast";
import { Amount, Card, Sheet, Spinner } from "./ui";

const BAND_FILL = {
  needs: "bg-accent-fill text-white",
  wants: "bg-wants-fill text-wants-ink",
  saved: "bg-good-fill text-good-fill-ink",
} as const;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

export function MonthReviewCard() {
  const q = useMoneyHealth("last");
  const d = q.data;
  const [open, setOpen] = useState(false);

  const saved = d?.savingsRatePct !== null && d?.savingsRatePct !== undefined ? Math.max(0, d.savingsRatePct) : 0;
  const segments = bandSegments(d?.needsPct ?? 0, d?.wantsPct ?? 0, saved);
  const below = segments.filter((s) => !s.labelInside);
  const monthName = d ? (MONTHS[parseIstDate(d.period.from).month - 1] ?? "last month") : "last month";

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold">How {monthName} went</h2>
        <span className="text-xs font-semibold text-soft">bands, not a score</span>
      </div>
      <Card className={`space-y-4 p-4 ${d && !d.empty ? "cursor-pointer" : ""}`}>
        <div className="space-y-4" role={d && !d.empty ? "button" : undefined} tabIndex={d && !d.empty ? 0 : undefined} aria-label={d && !d.empty ? `${monthName} in detail` : undefined} onClick={() => d && !d.empty && setOpen(true)} onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && d && !d.empty) { e.preventDefault(); setOpen(true); } }}>
        {q.isPending ? (
          <Spinner />
        ) : !d || d.empty ? (
          <p className="text-sm text-soft">Not enough entries from last month yet.</p>
        ) : (
          <>
            <div>
              <div className="flex h-8 w-full overflow-hidden rounded-xl text-[11px] font-bold" role="img" aria-label={segments.map((s) => `${s.label} ${Math.round(s.pct)}%`).join(", ")}>
                {segments.map((s) => (
                  <div key={s.key} className={`flex items-center justify-center overflow-hidden whitespace-nowrap ${BAND_FILL[s.key]}`} style={{ width: `${s.width}%` }}>
                    {s.labelInside ? `${s.label} ${Math.round(s.pct)}%` : ""}
                  </div>
                ))}
              </div>
              {below.length > 0 && (
                <p className="mt-1.5 flex flex-wrap gap-x-3 text-[11px] font-bold text-soft">
                  {below.map((s) => (
                    <span key={s.key}>
                      {s.label} {Math.round(s.pct)}%
                    </span>
                  ))}
                </p>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 text-left">
              <div className="rounded-xl bg-chip p-2.5">
                <p className="text-[11px] text-soft">Savings rate</p>
                <p className="font-display text-xl font-extrabold text-ink">{d.savingsRatePct !== null ? `${Math.round(d.savingsRatePct)}%` : "—"}</p>
                {d.savingsBand && <p className={`text-[11px] font-bold ${d.savingsBand === "strong" ? "text-good" : "text-soft"}`}>{d.savingsBand}</p>}
              </div>
              <div className="rounded-xl bg-chip p-2.5">
                <p className="text-[11px] text-soft">EMI burden</p>
                <p className="font-display text-xl font-extrabold text-ink">{d.emiBurdenPct !== null ? `${Math.round(d.emiBurdenPct)}%` : "—"}</p>
                {d.emiBand && <p className={`text-[11px] font-bold ${d.emiBand === "comfortable" ? "text-good" : "text-warn-ink"}`}>{d.emiBand}</p>}
              </div>
              <div className="rounded-xl bg-chip p-2.5">
                <p className="text-[11px] text-soft">Card use</p>
                <p className="font-display text-xl font-extrabold text-ink">{d.utilizationPct !== null ? `${Math.round(d.utilizationPct)}%` : "—"}</p>
                {d.utilizationPct !== null && (
                  <p className={`text-[11px] font-bold ${d.utilizationPct <= 30 ? "text-good" : "text-warn-ink"}`}>{d.utilizationPct <= 30 ? "under 30%" : "high"}</p>
                )}
              </div>
            </div>
          </>
        )}
        </div>
        {d && !d.empty && <p className="text-[11px] text-soft">Tap for the exact amounts.</p>}
      </Card>
      {open && d && !d.empty && (
        <Sheet title={`${monthName} in detail`} onClose={() => setOpen(false)} guard={false}>
          <p className="text-xs text-soft">{shortDate(d.period.from)} to {shortDate(d.period.to)}</p>
          <p className={`font-display mt-1 text-3xl tabular-nums ${d.savingsPaise < 0 ? "text-bad" : ""}`}><Amount paise={d.savingsPaise} /> saved</p>
          <p className="mt-1 text-sm text-soft">
            {d.savingsRatePct === null ? "No income recorded, so there is no rate." : `${d.savingsRatePct}% of income`}
            {d.savingsBand && (<>{" · "}<span className={`font-medium ${BAND[d.savingsBand]?.tone}`}>{BAND[d.savingsBand]?.label}</span><span className="text-faint"> (a common aim is 20% or more)</span></>)}
          </p>
          <div className="mt-3 divide-y divide-line">
            <Row label="Needs" value={rupees(d.needsPaise)} hint="Essential categories, card EMIs and loan interest" />
            <Row label="Wants" value={rupees(d.wantsPaise)} hint="Everything else you spent" />
            {d.reimbursedPaise > 0 && <Row label="Refunded or repaid" value={rupees(d.reimbursedPaise)} hint="Taken off what you spent, not counted as income" />}
            {d.emiBurdenPct !== null && d.emiPaise > 0 && <Row label="EMIs as a share of income" value={`${d.emiBurdenPct}%`} tone={d.emiBand ? BAND[d.emiBand]?.tone : undefined} hint="Under about 30% is comfortable; about 40% is the usual ceiling" />}
            {d.utilizationPct !== null && <Row label="Credit cards used" value={`${d.utilizationPct}%`} hint="Of their limits, now. Under 30% is the usual aim" />}
          </div>
        </Sheet>
      )}
    </section>
  );
}

/** What moves out first each period (SIPs, savings transfers), held back from the allowance until it is marked moved. */
export function MoveFirstCard() {
  const allowance = useAllowance();
  const suggestion = useTransferSuggestion();
  const refresh = useRefreshMoney();
  const toast = useToast();
  const [sheet, setSheet] = useState<{ reserve: Reserve | null } | null>(null);
  const [error, setError] = useState("");
  const reserves = allowance.data?.reserves ?? [];
  const t = suggestion.data;
  const suggest = t && t.none === null && t.amountPaise > 0 && t.from && t.to ? t : null;

  const toggle = async (r: Reserve) => {
    setError("");
    try {
      await api.post(`/api/allowance/reserves/${r.id}/moved`, { moved: !r.moved });
      await refresh();
      toast.show(r.moved ? `${r.name} is held back again.` : `${r.name} marked moved.`);
    } catch (e) {
      setError(describeError(e));
    }
  };

  if (allowance.isPending) return null;

  return (
    <section className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-extrabold">Move first</h2>
          <p className="text-xs font-semibold text-soft">held back from spending</p>
        </div>
        <button type="button" onClick={() => setSheet({ reserve: null })} className="inline-flex min-h-11 items-center text-sm font-bold text-accent hover:underline">
          + Add
        </button>
      </div>
      <Card pad="p-0">
        {reserves.length === 0 && !suggest ? (
          <p className="p-4 text-sm text-soft">Pay yourself first: list what you move out each period, such as a transfer to savings or money to invest, and the weekly allowance is worked out after it.</p>
        ) : (
          <ul className="divide-y divide-line">
            {reserves.map((r) => (
              <li key={r.id} className="flex min-h-14 items-center gap-2 pr-3">
                <button type="button" onClick={() => setSheet({ reserve: r })} className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-3 py-2.5 pl-4 text-left hover:bg-field">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-ink">{r.name}</span>
                    <span className={`block truncate text-xs ${r.moved ? "text-good" : "text-soft"}`}>{r.moved ? "moved this month ✓" : "not moved yet · held back"}</span>
                  </span>
                  <span className="amt shrink-0 text-sm font-bold tabular-nums text-ink">{glance(r.amountPaise)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void toggle(r)}
                  className={`inline-flex min-h-9 shrink-0 items-center rounded-lg px-3 text-xs font-bold ${r.moved ? "bg-chip text-soft" : "bg-brand text-white hover:bg-brand-strong"}`}
                >
                  {r.moved ? "Undo" : "Mark moved"}
                </button>
              </li>
            ))}
            {suggest && (
              <li className="px-4 py-2.5">
                <p className="text-sm font-bold text-ink">Emergency fund top-up</p>
                <p className="text-xs text-soft">
                  Move <span className="amt font-semibold text-ink">{glance(suggest.amountPaise)}</span> from {suggest.from?.name} to {suggest.to?.name} · leaves{" "}
                  <span className="amt font-semibold text-ink">{glance(suggest.freeToSpendPaise)}</span> free to spend
                </p>
              </li>
            )}
          </ul>
        )}
      </Card>
      {error && <p className="text-sm text-bad">{error}</p>}
      {sheet && <ReserveSheet key={sheet.reserve?.id ?? "new"} reserve={sheet.reserve} onClose={() => setSheet(null)} />}
    </section>
  );
}

export function FoundationsCard() {
  const q = useLadder();
  const rows = q.data?.rows ?? [];
  const [editing, setEditing] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const openRow = rows.find((r) => r.key === openKey) ?? null;

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-extrabold">Foundations</h2>
          <p className="text-xs font-semibold text-soft">Alfred flags one gap at a time</p>
        </div>
        {q.data && (
          <button type="button" onClick={() => setEditing(true)} className="inline-flex min-h-11 items-center text-sm font-bold text-accent hover:underline">
            Settings
          </button>
        )}
      </div>
      <Card className="space-y-2 p-3">
        {q.isPending ? (
          <Spinner />
        ) : rows.length === 0 ? (
          <p className="p-1 text-sm text-soft">Add an account or goal to see your foundations.</p>
        ) : (
          <>
            {rows.map((r) => {
              const show = foundationShow(r);
              return (
                <button type="button" key={r.key} onClick={() => setOpenKey(r.key)} className={`block w-full space-y-1.5 rounded-xl px-3 py-2.5 text-left hover:bg-field ${show.focus ? "bg-[color-mix(in_oklab,var(--wants-fill)_16%,var(--surface))]" : ""}`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-bold text-ink">{r.title}</span>
                    <span className={`text-xs font-extrabold ${show.tick ? "text-good" : show.focus ? "text-warn-ink" : "text-soft"}`}>{show.text}</span>
                  </div>
                  {show.focus && (
                    <p className="text-xs text-soft">
                      {r.detail}
                      <span className="ml-1 font-semibold text-warn-ink">· Alfred&apos;s focus</span>
                    </p>
                  )}
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-sunk">
                    <div className={`h-full rounded-full ${show.tick ? "bg-good-fill" : show.focus ? "bg-wants-fill" : "bg-accent-fill"}`} style={{ width: `${show.fillPct}%` }} />
                  </div>
                </button>
              );
            })}
          </>
        )}
      </Card>
      {openRow && (
        <Sheet title={openRow.title} onClose={() => setOpenKey(null)} guard={false}>
          {(() => {
            const show = foundationShow(openRow);
            const label = show.tick ? "In good shape" : openRow.status === "attention" ? "Alfred's focus" : openRow.pct === null ? "Nothing to measure yet" : "Building";
            return (
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className={`text-sm font-extrabold ${show.tick ? "text-good" : show.focus ? "text-warn-ink" : "text-soft"}`}>{label}</span>
                  <span className="font-display text-2xl font-extrabold text-ink">{show.tick ? "100%" : show.text}</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-sunk">
                  <div className={`h-full rounded-full ${show.tick ? "bg-good-fill" : show.focus ? "bg-wants-fill" : "bg-accent-fill"}`} style={{ width: `${show.fillPct}%` }} />
                </div>
                <p className="text-sm text-ink">{openRow.detail}</p>
                <dl className="divide-y divide-line rounded-xl bg-chip px-3 text-sm">
                  {openRow.amountPaise !== null && openRow.amountPaise > 0 && (
                    <div className="flex justify-between gap-3 py-2">
                      <dt className="text-soft">{openRow.key === "debt" ? "Owed on costly loans" : "Still to go"}</dt>
                      <dd className="font-bold tabular-nums text-ink">{rupees(openRow.amountPaise)}</dd>
                    </div>
                  )}
                  {openRow.ideal && (
                    <div className="flex justify-between gap-3 py-2">
                      <dt className="text-soft">A common aim</dt>
                      <dd className="text-right font-bold text-ink">{openRow.ideal}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-soft">Alfred&apos;s read</dt>
                    <dd className="text-right font-bold text-ink">{openRow.status === "ok" ? "Nothing to do" : openRow.status === "attention" ? "Look at this first" : "On its way"}</dd>
                  </div>
                </dl>
                {openRow.key === "debt" && (
                  <button type="button" onClick={() => { setOpenKey(null); setEditing(true); }} className="min-h-11 text-sm font-bold text-accent hover:underline">
                    Change what counts as costly
                  </button>
                )}
                <p className="text-xs text-soft">Reference lines are common rules of thumb, not advice.</p>
              </div>
            );
          })()}
        </Sheet>
      )}
      {editing && q.data && <LadderSettings costlyDebtBp={q.data.costlyDebtBp} onClose={() => setEditing(false)} />}
    </section>
  );
}

export function EmergencyFundCard() {
  const ef = useEmergencyFund();
  const rw = useRunway();
  const transfer = useTransferSuggestion();
  const [editing, setEditing] = useState(false);
  const [how, setHow] = useState(false);
  const d = ef.data;

  const life = d?.targets.lifestyle;
  const ess = d?.targets.essentials;
  const lifePct = life?.pct ?? 0;
  const essPct = ess?.pct ?? 0;
  const gap = life?.gapPaise ?? null;
  const months = life?.monthsAtTypical ?? null;
  const pace = d?.pace?.typicalPaise ?? 0;

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-extrabold">Emergency fund</h2>
          <p className="text-xs font-semibold text-soft">{d ? `${d.months} months is a rule of thumb` : "6 months is a rule of thumb"}</p>
        </div>
        {d && (
          <button type="button" onClick={() => setEditing(true)} className="inline-flex min-h-11 items-center text-sm font-bold text-accent hover:underline">
            Settings
          </button>
        )}
      </div>
      <Card className="space-y-3 p-4">
        {ef.isPending ? (
          <Spinner />
        ) : !d ? (
          <p className="text-sm text-soft">Could not load emergency fund.</p>
        ) : d.nothingFlagged ? (
          <p className="text-sm text-soft">Nothing is marked as your emergency fund yet. Open a bank account or an investment and tick &ldquo;Part of my emergency fund&rdquo;, and it shows here.</p>
        ) : (
          <>
            <div className="space-y-1">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-soft">Living costs</span>
                <span className="font-bold text-ink">
                  {d.monthsOnLifestyle !== null ? `${d.monthsOnLifestyle.toFixed(1)} of ${d.months} months` : "—"}
                  {lifePct >= 100 ? " ✓" : ""}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-sunk">
                <div className="h-full rounded-full bg-accent-fill" style={{ width: `${Math.min(100, Math.max(0, lifePct))}%` }} />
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
                <div className="h-full rounded-full bg-good-fill" style={{ width: `${Math.min(100, Math.max(0, essPct))}%` }} />
              </div>
            </div>

            {gap !== null && gap > 0 && (
              <p className="text-sm text-ink">
                <Amount paise={gap} className="font-bold" /> to go.
                {months !== null && pace > 0 ? (
                  <>
                    {" At "}
                    <Amount paise={pace} className="font-bold" /> a month it&apos;s full by {monthsFromNow(today(), months)}.
                  </>
                ) : (
                  " Nothing is left over each month yet, so no date can be given."
                )}
              </p>
            )}
            {gap === 0 && <p className="text-sm text-good">Your full lifestyle is covered.</p>}

            {transfer.data && transfer.data.none === null && transfer.data.amountPaise > 0 && (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-chip p-3 text-sm">
                <p className="min-w-0">
                  Move <span className="font-bold">{glance(transfer.data.amountPaise)}</span> to {transfer.data.to?.name} today
                </p>
                <button type="button" onClick={() => setHow(true)} className="min-h-9 shrink-0 font-bold text-accent hover:underline">
                  How
                </button>
              </div>
            )}

            {rw.data?.months !== null && rw.data?.months !== undefined && (
              <p className="text-xs text-soft">
                Runway: your banks would cover <strong className="text-ink">{rw.data.months.toFixed(1)} months</strong> of essentials.
              </p>
            )}
          </>
        )}
      </Card>
      {how && transfer.data && (
        <Sheet title="Move it to your fund" onClose={() => setHow(false)} guard={false}>
          <TransferBox t={transfer.data} />
        </Sheet>
      )}
      {editing && d && <FundSettings fund={d} onClose={() => setEditing(false)} />}
    </section>
  );
}
