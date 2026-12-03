import { useState } from "react";
import { occurrencesBetween, type RuleShape } from "../../../src/domain/recurring";
import { type RecurringRule, api, describeError } from "../api";
import { rupeesToPaise } from "../filters";
import { glance, paiseToInput, rupees, shortDate, today } from "../format";
import { monthlyOutPaise, sortRecurring } from "../planModel";
import { useAccounts, useCategories, useHoldings, useRecurring, useRefreshMoney } from "../queries";
import { useToast } from "./toast";
import { AmountInput, Button, Card, Empty, ErrorText, Field, Sheet, inputClass } from "./ui";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const KINDS = [
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
  { value: "investment", label: "Investment" },
  { value: "contribution", label: "EPF, NPS, PPF" },
] as const;

function useAction(onClose: () => void) {
  const refresh = useRefreshMoney();
  const toast = useToast();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError("");
    try {
      await work();
      await refresh();
      toast.show(done);
      onClose();
    } catch (e) {
      setError(describeError(e));
      setBusy(false);
    }
  };
  return { run, error, setError, busy };
}

function RuleSheet({ rule, onClose, onContribution }: { rule: RecurringRule | null; onClose: () => void; onContribution: () => void }) {
  const accounts = useAccounts();
  const categories = useCategories();
  const { run, error, setError, busy } = useAction(onClose);
  const editing = rule !== null;

  const [title, setTitle] = useState(rule?.title ?? "");
  const [type, setType] = useState<Exclude<RecurringRule["type"], "contribution">>(rule?.type === "contribution" ? "expense" : (rule?.type ?? "expense"));
  const [amount, setAmount] = useState(rule ? paiseToInput(rule.amountPaise) : "");
  const [accountId, setAccountId] = useState(rule?.accountId ?? "");
  const [categoryId, setCategoryId] = useState(rule?.categoryId ?? "");
  const [frequency, setFrequency] = useState<RecurringRule["frequency"]>(rule?.frequency ?? "monthly");
  const [day, setDay] = useState(rule?.day ?? Number(today().slice(8, 10)));
  const [month, setMonth] = useState(rule?.month ?? Number(today().slice(5, 7)));
  const [startDate, setStartDate] = useState(rule?.startDate ?? today());
  const [endDate, setEndDate] = useState(rule?.endDate ?? "");
  const [mode, setMode] = useState<RecurringRule["mode"]>(rule?.mode ?? "auto");
  const [holdingId, setHoldingId] = useState(rule?.holdingId ?? "");
  const holdings = useHoldings("active").data?.holdings ?? [];
  const [remind, setRemind] = useState(rule?.remindDaysBefore ? String(rule.remindDaysBefore) : "");

  const usable = (accounts.data ?? []).filter((a) => !a.archived || a.id === rule?.accountId).filter((a) => type !== "investment" || a.kind === "bank");
  const chosenAccount = usable.find((a) => a.id === accountId)?.id ?? usable[0]?.id ?? "";
  const kindCategories = (categories.data ?? []).filter((c) => c.kind === type && (!c.archived || c.id === rule?.categoryId));
  const effectiveDay = frequency === "weekly" ? Math.min(7, Math.max(1, day)) : day;

  // What it will do, shown before anything is saved.
  const shape: RuleShape = { frequency, day: effectiveDay, month: frequency === "yearly" ? month : null, startDate: editing ? today() : startDate, endDate: endDate || null };
  const upcoming = occurrencesBetween(shape, today(), "2100-01-01").slice(0, 3);
  const missed = !editing && startDate < today() ? occurrencesBetween(shape, startDate, today()).length : 0;

  const save = () => {
    const paise = rupeesToPaise(amount);
    if (!title.trim()) return setError("Say what it is, such as Rent or Netflix.");
    if (!paise) return setError("Enter the amount, such as 22000.");
    if (!chosenAccount) return setError("Add an account first.");
    const common = {
      title: title.trim(),
      amountPaise: paise,
      accountId: chosenAccount,
      categoryId: type === "investment" ? null : categoryId || null,
      frequency,
      day: effectiveDay,
      month: frequency === "yearly" ? month : null,
      endDate: endDate || null,
      mode,
      remindDaysBefore: remind ? Number(remind) : null,
      holdingId: type === "investment" && holdingId ? holdingId : null,
    };
    void run(
      () => (rule ? api.patch(`/api/recurring/${rule.id}`, common) : api.post("/api/recurring", { ...common, type, startDate })),
      rule ? "Saved." : missed > 0 ? `Added, with ${Math.min(missed, 36)} earlier ${Math.min(missed, 36) === 1 ? "entry" : "entries"}.` : "Added.",
    );
  };

  return (
    <Sheet title={editing ? "Edit recurring entry" : "Add something that repeats"} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="What is it?">
          <input className={inputClass} maxLength={80} autoComplete="off" placeholder="Rent" value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        {!editing && (
          <div role="radiogroup" aria-label="Kind" className="grid grid-cols-2 gap-1 rounded-xl bg-sunk p-1 sm:grid-cols-4">
            {KINDS.map((k) => (
              <button
                key={k.value}
                type="button"
                role="radio"
                aria-checked={type === k.value}
                onClick={() => {
                  if (k.value === "contribution") return onContribution();
                  setType(k.value);
                  setCategoryId("");
                }}
                className={`min-h-11 rounded-lg text-sm font-medium ${type === k.value ? "bg-card shadow-sm" : "text-soft"}`}
              >
                {k.label}
              </button>
            ))}
          </div>
        )}
        <Field label="Amount (₹)">
          <AmountInput className={inputClass} autoComplete="off" placeholder="22000" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label={type === "income" ? "Paid into" : "Paid from"}>
          <select className={inputClass} value={chosenAccount} onChange={(e) => setAccountId(e.target.value)}>
            {usable.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
                {a.kind === "card" ? " (card)" : ""}
              </option>
            ))}
          </select>
        </Field>
        {type === "investment" && holdings.length > 0 && (
          <Field label="Adds to" hint="Pick the investment this SIP buys, so each instalment counts toward what you have put in.">
            <select className={inputClass} value={holdingId} onChange={(e) => setHoldingId(e.target.value)}>
              <option value="">None</option>
              {holdings.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {type !== "investment" && (
          <Field label="Category">
            <select className={inputClass} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Uncategorized</option>
              {kindCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Repeats">
            <select className={inputClass} value={frequency} onChange={(e) => setFrequency(e.target.value as RecurringRule["frequency"])}>
              <option value="weekly">Every week</option>
              <option value="monthly">Every month</option>
              <option value="yearly">Every year</option>
            </select>
          </Field>
          {frequency === "weekly" ? (
            <Field label="On">
              <select className={inputClass} value={effectiveDay} onChange={(e) => setDay(Number(e.target.value))}>
                {WEEKDAYS.map((d, i) => (
                  <option key={d} value={i + 1}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <Field label={frequency === "yearly" ? "Day" : "On the"}>
              <select className={inputClass} value={day} onChange={(e) => setDay(Number(e.target.value))}>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {d === 31 ? "31 (or the last day)" : d}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        {frequency === "yearly" && (
          <Field label="Month">
            <select className={inputClass} value={month} onChange={(e) => setMonth(Number(e.target.value))}>
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          {!editing && (
            <Field label="Starts on">
              <input className={inputClass} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </Field>
          )}
          <Field label="Ends on (optional)">
            <input className={inputClass} type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </Field>
        </div>
        <Field label="How should it be added?" hint={mode === "draft" ? "Alfred adds a draft and asks you to confirm the amount. A draft does not count until you do." : "Alfred adds it by itself on the day, and it counts straight away."}>
          <select className={inputClass} value={mode} onChange={(e) => setMode(e.target.value as RecurringRule["mode"])}>
            <option value="auto">Add it automatically (a fixed amount)</option>
            <option value="draft">Add a draft for me to confirm (the amount varies)</option>
          </select>
        </Field>
        <Field label="Remind me on Telegram">
          <select className={inputClass} value={remind} onChange={(e) => setRemind(e.target.value)}>
            <option value="">No reminder</option>
            {[1, 2, 3, 5, 7].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "day" : "days"} before
              </option>
            ))}
          </select>
        </Field>
        {upcoming.length > 0 && <p className="rounded-lg bg-sunk px-3 py-2 text-sm">Next: {upcoming.map((d) => shortDate(d)).join(", ")}.</p>}
        {missed > 0 && (
          <p className="rounded-lg bg-warn-bg px-3 py-2 text-sm text-warn-ink">
            That start date is in the past, so {Math.min(missed, 36)} earlier {Math.min(missed, 36) === 1 ? "entry is" : "entries are"} added now{missed > 36 ? " (the latest 36)" : ""}.
          </p>
        )}
        {editing && <p className="text-xs text-soft">Changes apply to the next entries. Ones already added stay as they are. Changing how it repeats starts the new pattern from today.</p>}
        <ErrorText>{error}</ErrorText>
        <div className="flex gap-3">
          <Button type="submit" className="flex-1" disabled={busy}>
            Save
          </Button>
          {rule && (
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                if (window.confirm(`Delete ${rule.title}? Entries it already added stay.`)) void run(() => api.del(`/api/recurring/${rule.id}`), "Deleted.");
              }}
            >
              Delete
            </Button>
          )}
        </div>
      </form>
    </Sheet>
  );
}

/**
 * A monthly contribution that adds itself, such as EPF: on its day your share, the employer's and a pension share for another
 * investment are added to an investment valued by typing. No bank entry is made.
 */
function ContributionRuleSheet({ rule, onClose }: { rule: RecurringRule | null; onClose: () => void }) {
  const { run, error, setError, busy } = useAction(onClose);
  const editing = rule !== null;
  const all = useHoldings("active").data?.holdings ?? [];
  const valued = all.filter((h) => h.tracking === "value");
  const [holdingId, setHoldingId] = useState(rule?.holdingId ?? valued.find((h) => h.kind === "retirement")?.id ?? valued[0]?.id ?? "");
  const [own, setOwn] = useState(rule ? paiseToInput(rule.ownPaise) : "");
  const [employer, setEmployer] = useState(rule && rule.employerPaise > 0 ? paiseToInput(rule.employerPaise) : "");
  const [pension, setPension] = useState(rule && rule.pensionPaise > 0 ? paiseToInput(rule.pensionPaise) : "");
  const others = valued.filter((h) => h.id !== holdingId);
  const [target, setTarget] = useState(rule?.pensionHoldingId ?? valued.find((h) => /pension|eps/i.test(h.name))?.id ?? "");
  const [day, setDay] = useState(rule?.day ?? 15);
  const [startDate, setStartDate] = useState(rule?.startDate ?? today());
  const [endDate, setEndDate] = useState(rule?.endDate ?? "");
  const holdingName = valued.find((h) => h.id === holdingId)?.name ?? rule?.holdingName ?? "";

  const shape: RuleShape = { frequency: "monthly", day, month: null, startDate: editing ? today() : startDate, endDate: endDate || null };
  const upcoming = occurrencesBetween(shape, today(), "2100-01-01").slice(0, 3);
  const missed = !editing && startDate < today() ? occurrencesBetween(shape, startDate, today()).length : 0;

  const save = () => {
    const mine = own.trim() ? rupeesToPaise(own) : 0;
    const theirs = employer.trim() ? rupeesToPaise(employer) : 0;
    const pens = pension.trim() ? rupeesToPaise(pension) : 0;
    if (!holdingId) return setError("Choose the investment it adds to. Add one first if you have none, valued by typing.");
    if (mine === null || theirs === null || pens === null) return setError("An amount looks wrong. Use a number such as 3000, or leave it empty.");
    if (mine + theirs <= 0) return setError("Enter your share or the employer's.");
    if (pens > 0 && !target) return setError("Choose the investment the pension share goes to, or leave the pension share empty.");
    const parts = { ownPaise: mine, employerPaise: theirs, pensionPaise: pens, pensionHoldingId: pens > 0 ? target : null };
    void run(
      () =>
        rule
          ? api.patch(`/api/recurring/${rule.id}`, { ...parts, day, endDate: endDate || null })
          : api.post("/api/recurring", { type: "contribution", holdingId, ...parts, frequency: "monthly", day, startDate, endDate: endDate || null }),
      rule ? "Saved." : missed > 0 ? `Added, with ${Math.min(missed, 36)} earlier ${Math.min(missed, 36) === 1 ? "month" : "months"}.` : "Added.",
    );
  };

  return (
    <Sheet title={editing ? `${holdingName || "Contribution"}: edit` : "Add a monthly contribution"} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <p className="text-sm text-soft">For EPF, NPS or PPF: each month Alfred adds your share, the employer&apos;s and a pension share by itself, and tells you on Telegram so you can check it against the passbook.</p>
        <Field label="Adds to">
          {editing ? (
            <p className="min-h-11 py-2.5 text-sm font-medium">{holdingName}</p>
          ) : (
            <select className={inputClass} value={holdingId} onChange={(e) => setHoldingId(e.target.value)}>
              {valued.length === 0 && <option value="">No investment valued by typing</option>}
              {valued.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Your share (₹)" hint="What is taken from your salary each month.">
          <AmountInput className={inputClass} autoComplete="off" placeholder="3000" value={own} onChange={(e) => setOwn(e.target.value)} />
        </Field>
        <Field label="Employer's share (₹)">
          <AmountInput className={inputClass} autoComplete="off" placeholder="917" value={employer} onChange={(e) => setEmployer(e.target.value)} />
        </Field>
        <Field label="Pension share (₹)" hint="Optional. The employer's pension (EPS) part, recorded on another investment.">
          <AmountInput className={inputClass} autoComplete="off" placeholder="2083" value={pension} onChange={(e) => setPension(e.target.value)} />
        </Field>
        {pension.trim() && (
          <Field label="Add the pension share to">
            <select className={inputClass} value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Choose an investment</option>
              {others.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Credited on the">
            <select className={inputClass} value={day} onChange={(e) => setDay(Number(e.target.value))}>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {d === 31 ? "31 (or the last day)" : d}
                </option>
              ))}
            </select>
          </Field>
          {!editing && (
            <Field label="First month from">
              <input className={inputClass} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </Field>
          )}
        </div>
        <Field label="Ends on (optional)">
          <input className={inputClass} type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </Field>
        {upcoming.length > 0 && <p className="rounded-lg bg-sunk px-3 py-2 text-sm">Next: {upcoming.map((d) => shortDate(d)).join(", ")}.</p>}
        {missed > 0 && (
          <p className="rounded-lg bg-warn-bg px-3 py-2 text-sm text-warn-ink">
            That start is in the past, so {Math.min(missed, 36)} earlier {Math.min(missed, 36) === 1 ? "month is" : "months are"} added now{missed > 36 ? " (the latest 36)" : ""}.
          </p>
        )}
        {editing && <p className="text-xs text-soft">Changes apply to the next months. Ones already added stay as they are. A month you remove from the investment is not added again.</p>}
        <ErrorText>{error}</ErrorText>
        <div className="flex gap-3">
          <Button type="submit" className="flex-1" disabled={busy}>
            Save
          </Button>
          {rule && (
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                if (window.confirm(`Delete ${rule.title}? Months it already added stay.`)) void run(() => api.del(`/api/recurring/${rule.id}`), "Deleted.");
              }}
            >
              Delete
            </Button>
          )}
        </div>
      </form>
    </Sheet>
  );
}

/** What a recurring row opens: the details and today's controls (edit, skip next, pause or resume). */
function RuleActionsSheet({ rule, onClose, onEdit, onAct }: { rule: RecurringRule; onClose: () => void; onEdit: () => void; onAct: (what: "pause" | "resume" | "skip") => void }) {
  return (
    <Sheet title={rule.title} onClose={onClose} guard={false}>
      <div className="space-y-4">
        <div>
          <p className={`font-display text-2xl font-extrabold ${rule.type === "income" ? "text-good" : ""}`}>
            {rule.type === "income" ? "+" : ""}
            {rupees(rule.amountPaise)}
          </p>
          <p className="text-sm text-soft">
            {rule.repeat} · {rule.type === "contribution" ? `adds to ${rule.holdingName ?? "an investment"}` : `${rule.type === "income" ? "into" : "from"} ${rule.accountName}`}
            {rule.nextDate && rule.status !== "ended" && <> · next {shortDate(rule.nextDate)}</>}
          </p>
          {rule.type === "contribution" && (
            <p className="mt-1 text-sm text-soft">
              Your {rupees(rule.ownPaise)}, employer {rupees(rule.employerPaise)}
              {rule.pensionPaise > 0 && <>, pension {rupees(rule.pensionPaise)} to {rule.pensionHoldingName ?? "another investment"}</>}
            </p>
          )}
          <p className="mt-1 text-sm text-soft">
            {rule.mode === "draft" ? "Asks you to confirm each time." : "Added by itself on the day."}
            {rule.status === "paused" && " Paused."}
            {rule.status === "ended" && " Ended."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={onEdit}>Edit</Button>
          {rule.status === "active" && (
            <>
              <Button variant="secondary" onClick={() => onAct("skip")}>
                Skip next
              </Button>
              <Button variant="secondary" onClick={() => onAct("pause")}>
                Pause
              </Button>
            </>
          )}
          {rule.status === "paused" && (
            <Button variant="secondary" onClick={() => onAct("resume")}>
              Resume
            </Button>
          )}
        </div>
      </div>
    </Sheet>
  );
}

/** Rent, subscriptions, salary, SIPs: added on their day, automatically or as a draft to confirm. */
export function Recurring() {
  const rules = useRecurring();
  const accounts = useAccounts();
  const refresh = useRefreshMoney();
  const toast = useToast();
  const [sheet, setSheet] = useState<{ rule: RecurringRule | null; contribution?: boolean } | null>(null);
  const [open, setOpen] = useState<RecurringRule | null>(null);
  const [error, setError] = useState("");

  if (!(accounts.data ?? []).some((a) => !a.archived)) return null;
  const items = sortRecurring(rules.data ?? []);
  const monthly = monthlyOutPaise(items);

  const act = async (rule: RecurringRule, what: "pause" | "resume" | "skip") => {
    setError("");
    try {
      await api.post(`/api/recurring/${rule.id}/${what}`);
      await refresh();
      toast.show(what === "skip" ? `Skipped the next ${rule.title}.` : what === "pause" ? `${rule.title} paused.` : `${rule.title} resumed.`);
      setOpen(null);
    } catch (e) {
      setError(describeError(e));
    }
  };

  return (
    <section className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-extrabold">Recurring</h2>
          <p className="text-xs font-semibold text-soft">{items.length === 0 ? "nothing repeats yet" : `${glance(monthly)} a month`}</p>
        </div>
        <button type="button" onClick={() => setSheet({ rule: null })} className="inline-flex min-h-11 items-center text-sm font-bold text-accent hover:underline">
          + Add
        </button>
      </div>
      {items.length === 0 ? (
        <Empty title="No recurring entries yet">Rent, subscriptions, salary, SIPs: add them once and Alfred records them on their day, or asks you to confirm when the amount varies.</Empty>
      ) : (
        <Card pad="p-0">
          <ul className="divide-y divide-line">
            {items.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => setOpen(r)} className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-field">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-ink">
                      {r.title}
                      {r.status !== "active" && <span className="ml-2 text-xs font-normal text-soft">{r.status}</span>}
                    </span>
                    <span className="block truncate text-xs text-soft">{r.repeat}</span>
                  </span>
                  <span className={`amt shrink-0 text-sm font-bold tabular-nums ${r.type === "income" ? "text-good" : "text-ink"}`}>
                    {r.type === "income" ? "+" : ""}
                    {glance(r.amountPaise)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {error && <ErrorText>{error}</ErrorText>}
      {open && (
        <RuleActionsSheet
          rule={open}
          onClose={() => setOpen(null)}
          onEdit={() => {
            setSheet({ rule: open, contribution: open.type === "contribution" });
            setOpen(null);
          }}
          onAct={(what) => void act(open, what)}
        />
      )}
      {sheet && !sheet.contribution && <RuleSheet key={sheet.rule?.id ?? "new"} rule={sheet.rule} onClose={() => setSheet(null)} onContribution={() => setSheet({ rule: null, contribution: true })} />}
      {sheet?.contribution && <ContributionRuleSheet key={sheet.rule?.id ?? "new-contribution"} rule={sheet.rule} onClose={() => setSheet(null)} />}
    </section>
  );
}
