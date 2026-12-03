import { useMemo, useState } from "react";
import { FireAssumptions, SENSE, WhatCounts, yearsText } from "../pages/Freedom";
import { glance, today } from "../format";
import { type FreedomInput, freedomProjection, yearAfter } from "../planModel";
import { useFire } from "../queries";
import { Amount, Card, Sheet, Spinner } from "./ui";
import type { FireView } from "../api";

/** One slider with its label and the value it is on. */
function Slider({ label, value, min, max, step, format, onChange }: { label: string; value: number; min: number; max: number; step: number; format: (v: number) => string; onChange: (v: number) => void }) {
  return (
    <label className="block space-y-1.5">
      <span className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold text-ink">{label}</span>
        <span className="amt font-bold tabular-nums text-ink">{format(value)}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-6 w-full cursor-pointer accent-[var(--accent)]" />
    </label>
  );
}

const SAVING_STEP = 1_000_00;

/** Sliders over the person's own figures; the numbers under them recalculate on the device. */
function FreedomSliders({ fire, onOpen }: { fire: FireView; onOpen: (what: "assumptions" | "counts" | "change") => void }) {
  const a = fire.assumptions;
  const baseSaving = a.monthlySavingPaise ?? 0;
  const baseSpend = a.monthlySpendPaise ?? 0;
  const [saving, setSaving] = useState(baseSaving);
  const [spend, setSpend] = useState(baseSpend);
  const [ret, setRet] = useState(a.returnBp);
  const todayDate = today();

  const input: FreedomInput = {
    corpusPaise: fire.corpus.totalPaise,
    monthlySavingPaise: saving,
    stepupBp: a.stepupBp,
    returnBp: ret,
    inflationBp: a.inflationBp,
    monthlySpendPaise: spend,
    withdrawalRateBp: a.withdrawalRateBp,
    ageNow: a.ageNow,
    targetAge: a.targetAge,
  };
  const r = useMemo(() => freedomProjection(input, todayDate), [saving, spend, ret, fire, todayDate]);
  const changed = saving !== baseSaving || spend !== baseSpend || ret !== a.returnBp;
  const years = r.months === null ? null : Math.ceil(r.months / 12);

  return (
    <Card className="space-y-4 p-4">
      <Slider label="Saving each month" value={saving} min={0} max={Math.max(baseSaving * 2, 50_000_00)} step={SAVING_STEP} format={(v) => glance(v)} onChange={setSaving} />
      <Slider label="Spending each month" value={spend} min={SAVING_STEP * 5} max={Math.max(baseSpend * 2, 1_00_000_00)} step={SAVING_STEP} format={(v) => glance(v)} onChange={setSpend} />
      <Slider label="Return a year" value={ret} min={0} max={1500} step={50} format={(v) => `${v / 100}%`} onChange={setRet} />

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-chip p-2.5">
          <p className="text-[11px] text-soft">Your number</p>
          <p className="amt font-display text-lg font-extrabold text-ink">{glance(r.numberPaise)}</p>
        </div>
        <div className="rounded-xl bg-chip p-2.5">
          <p className="text-[11px] text-soft">Free by</p>
          <p className="font-display text-lg font-extrabold text-ink">{r.months === 0 ? "now" : (r.year ?? "never")}</p>
          {years !== null && r.months !== 0 && <p className="text-[11px] text-soft">in {years} {years === 1 ? "year" : "years"}</p>}
        </div>
        <div className="rounded-xl bg-chip p-2.5">
          <p className="text-[11px] text-soft">Coast number</p>
          <p className="amt font-display text-lg font-extrabold text-ink">{r.coastPaise === null ? "—" : glance(r.coastPaise)}</p>
          <p className="text-[11px] text-soft">enough today to stop saving</p>
        </div>
      </div>

      <div className="space-y-1 text-xs text-soft">
        <p>
          {r.saving20Paise === null ? "To be free in 20 years: out of reach on these figures." : r.saving20Paise === 0 ? "To be free in 20 years: what you have will do." : `To be free in 20 years you would save about ${glance(r.saving20Paise)} a month.`}
        </p>
        <p>
          Assumes {a.inflationBp / 100}% inflation and a {a.withdrawalRateBp / 100}% withdrawal rate. Tax and healthcare costs are not modelled.
        </p>
        {changed && (
          <button
            type="button"
            onClick={() => {
              setSaving(baseSaving);
              setSpend(baseSpend);
              setRet(a.returnBp);
            }}
            className="min-h-9 font-bold text-accent hover:underline"
          >
            Back to my figures
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-x-4 border-t border-line pt-2 text-sm font-bold text-accent">
        <button type="button" className="min-h-11 hover:underline" onClick={() => onOpen("assumptions")}>
          Assumptions
        </button>
        <button type="button" className="min-h-11 hover:underline" onClick={() => onOpen("counts")}>
          What counts
        </button>
        <button type="button" className="min-h-11 hover:underline" onClick={() => onOpen("change")}>
          What would change it
        </button>
      </div>
    </Card>
  );
}

/** Plan > Future, right column: the freedom card and the sliders under it. */
export function FreedomPlan() {
  const query = useFire();
  const [sheet, setSheet] = useState<"assumptions" | "counts" | "change" | null>(null);
  const f = query.data;

  if (query.isPending) return <Spinner />;
  if (!f) return null;

  const p = f.projection;
  const more = f.sensitivity.find((s) => s.key === "saving");
  const moreYear = more?.months != null ? yearAfter(today(), more.months) : null;

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold">Financial freedom</h2>
      </div>

      <div className="rounded-3xl bg-[linear-gradient(135deg,var(--accent-fill),color-mix(in_oklab,var(--accent-fill)_65%,var(--d-indigo)))] p-5 text-white">
        {f.numberPaise === null ? (
          <p className="text-sm">
            To work out your number Alfred needs what a month costs once work stops. With about two weeks of entries it uses your recent spending, or type it under{" "}
            <button type="button" className="font-bold underline" onClick={() => setSheet("assumptions")}>
              Assumptions
            </button>
            .
          </p>
        ) : (
          <>
            <p className="text-sm font-semibold opacity-90">Your number</p>
            <p className="font-display text-[40px] leading-tight font-extrabold tracking-tight">
              <Amount paise={f.numberPaise} />
            </p>
            <p className="mt-1 text-sm">
              {p?.reached
                ? "On these assumptions you are already there."
                : p?.year
                  ? `On this pace you get there in ${p.year}.${moreYear !== null && moreYear < p.year ? ` Add ₹5,000 a month and it's ${moreYear}.` : ""}`
                  : "At this pace the number is not reached within 60 years. Saving more, or spending less, changes that."}
            </p>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/30" role="img" aria-label={`${f.progressPct ?? 0}% of the way`}>
              <div className="h-full rounded-full bg-white" style={{ width: `${f.progressPct ?? 0}%` }} />
            </div>
            <p className="mt-1.5 text-xs opacity-90">{f.progressPct ?? 0}% of the way · arithmetic, not advice</p>
          </>
        )}
      </div>

      {f.numberPaise !== null && <FreedomSliders key={`${f.assumptions.monthlySavingPaise}:${f.assumptions.monthlySpendPaise}:${f.assumptions.returnBp}`} fire={f} onOpen={setSheet} />}

      {sheet === "assumptions" && <FireAssumptions fire={f} onClose={() => setSheet(null)} />}
      {sheet === "counts" && (
        <Sheet title="What counts" onClose={() => setSheet(null)} guard={false}>
          <WhatCounts corpus={f.corpus} />
          <p className="mt-2 text-xs text-soft">Change what counts in each investment&apos;s Edit sheet. EPF, PPF and NPS are counted at their full value, though much of it cannot be touched before retirement age.</p>
        </Sheet>
      )}
      {sheet === "change" && (
        <Sheet title="What would change it" onClose={() => setSheet(null)} guard={false}>
          {f.sensitivity.length === 0 || !p || p.months === null ? (
            <p className="text-sm text-soft">Nothing to compare yet: the number is not reached on these assumptions.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {f.sensitivity.map((s) => (
                <li key={s.key} className="flex justify-between gap-3 py-2">
                  <span>{SENSE[s.key]}</span>
                  <span className={`tabular-nums ${s.deltaMonths !== null && s.deltaMonths < 0 ? "text-good" : "text-soft"}`}>
                    {s.deltaMonths === null ? "never" : s.deltaMonths === 0 ? "no change" : `${yearsText(s.deltaMonths)} ${s.deltaMonths < 0 ? "sooner" : "later"}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-soft">A projection on assumptions you can change. Returns are not guaranteed, and tax, healthcare costs and the order returns arrive in are not modelled. It is arithmetic, not advice on what to invest in.</p>
        </Sheet>
      )}
    </section>
  );
}
