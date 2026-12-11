import { useQueryClient } from "@tanstack/react-query";
import { type CSSProperties, useState } from "react";
import { parseIstDate } from "../../../src/domain/dates";
import { api, describeError } from "../api";
import { Amount, AmountInput, Button, Empty, ErrorText, Field, Sheet, Spinner, inputClass } from "../components/ui";
import { useToast } from "../components/toast";
import { rupeesToPaise, transactionsLink } from "../filters";
import { paiseToInput, today } from "../format";
import { BUDGET_INK_AT, type BudgetTile, budgetTile, budgetTileInk, daysLeftIn, spreadTileColors } from "../planModel";
import { useBudgets, useCategories, useRefreshMoney } from "../queries";
import { Link } from "../router";

const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

const WAVE = "M0 10 Q25 0 50 10 T100 10 T150 10 T200 10 V20 H0Z";

/** One budget as a tile that fills from the bottom to spent / limit, with a dashed line where an even pace would be today. */
function BudgetTileButton({ tile, index, onOpen }: { tile: BudgetTile; index: number; onOpen: () => void }) {
  const inkOf = (coveredFrom: number) => budgetTileInk(tile.fillPct, coveredFrom, tile.color);
  const style = {
    "--c": `var(--tile-${tile.color})`,
    "--p": `${tile.fillPct}%`,
    "--d": `${index * 0.4}s`,
  } as CSSProperties;
  return (
    <button
      type="button"
      onClick={onOpen}
      style={style}
      aria-label={`${tile.name}: ${tile.value} spent, ${tile.overText ?? tile.caption}. Tap to edit.`}
      className="budget-tile min-h-[118px] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <span className="budget-liquid" aria-hidden="true">
        <svg viewBox="0 0 200 20" preserveAspectRatio="none">
          <path d={WAVE} />
        </svg>
        <svg viewBox="0 0 200 20" preserveAspectRatio="none" className="budget-wave2">
          <path d={WAVE} />
        </svg>
      </span>
      <span className="budget-pace" aria-hidden="true" style={{ bottom: `${tile.pacePct}%` }} />
      <span className="relative z-[1] truncate text-[13px] font-extrabold" style={{ color: inkOf(BUDGET_INK_AT.top) }}>
        {tile.name}
      </span>
      <span className="font-display amt relative z-[1] text-[22px] font-extrabold tracking-tight" style={{ color: inkOf(BUDGET_INK_AT.mid) }}>
        {tile.value}
      </span>
      <span className="relative z-[1] text-[11.5px] font-bold" style={{ color: inkOf(BUDGET_INK_AT.bottom) }}>
        {tile.overText ? (
          <>
            <b className="mr-1 rounded-md bg-[var(--on-fill-white)] px-1.5 py-0.5 text-[var(--on-fill-ink)]">{tile.overText}</b>
            {tile.caption}
          </>
        ) : (
          tile.caption
        )}
      </span>
    </button>
  );
}

function BudgetSheet({
  categoryId,
  limitPaise,
  options,
  entriesHref,
  onClose,
}: {
  categoryId: string;
  limitPaise: number | null;
  options: { id: string; name: string }[];
  /** Where this month's entries for the category are listed (only when editing). */
  entriesHref?: string;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const refresh = useRefreshMoney();
  const toast = useToast();
  const editing = limitPaise !== null;
  const [category, setCategory] = useState(categoryId);
  const [amount, setAmount] = useState(editing ? paiseToInput(limitPaise) : "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError("");
    try {
      await work();
      await Promise.all([client.invalidateQueries({ queryKey: ["budgets"] }), refresh()]);
      toast.show(done);
      onClose();
    } catch (e) {
      setError(describeError(e));
      setBusy(false);
    }
  };

  const save = () => {
    const paise = rupeesToPaise(amount);
    if (!category) return setError("Choose a category.");
    if (!paise) return setError("Enter a monthly limit above zero, such as 6000.");
    void run(() => api.put(`/api/budgets/${category}`, { limitPaise: paise }), "Budget saved.");
  };

  return (
    <Sheet title={editing ? "Edit budget" : "Add a budget"} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Category">
          <select className={inputClass} value={category} disabled={editing} onChange={(e) => setCategory(e.target.value)}>
            {!editing && <option value="">Choose…</option>}
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Monthly limit (₹)" hint="Measured over your month, as set on the home page.">
          <AmountInput
            className={inputClass}
           
            autoComplete="off"
            placeholder="6000"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        {editing && entriesHref && (
          <Link to={entriesHref} className="inline-flex min-h-11 items-center text-sm font-bold text-accent hover:underline">
            See this month&apos;s entries ›
          </Link>
        )}
        <ErrorText>{error}</ErrorText>
        <div className="flex gap-3">
          <Button type="submit" className="flex-1" disabled={busy}>
            Save
          </Button>
          {editing && (
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => void run(() => api.del(`/api/budgets/${category}`), "Budget removed.")}
            >
              Remove
            </Button>
          )}
        </div>
      </form>
    </Sheet>
  );
}

/** The budgets view of the Plan page: this month's limits and how far each has been used. */
export function BudgetsView() {
  const budgets = useBudgets();
  const categories = useCategories();
  const [sheet, setSheet] = useState<{ categoryId: string; limitPaise: number | null } | null>(null);

  if (budgets.isPending || categories.isPending) return <Spinner />;
  if (budgets.isError || categories.isError) return <ErrorText>Could not load your budgets. Pull to refresh or try again.</ErrorText>;

  const { items, period, totalLimitPaise, totalSpentPaise } = budgets.data;
  const taken = new Set(items.map((i) => i.categoryId));
  const available = categories.data.filter((c) => c.kind === "expense" && !c.archived && !taken.has(c.id));

  const now = today();
  const daysLeft = daysLeftIn(period.to, now);
  const monthAbbr = MONTH_ABBR[parseIstDate(period.to).month - 1] ?? "";
  const tiles = spreadTileColors(items.map((item) => budgetTile(item, period, now)));

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-extrabold">Budgets</h2>
          <p className="text-xs font-semibold text-soft">
            {daysLeft > 0 ? `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left in ${monthAbbr}` : `${monthAbbr} is over`}
            {items.length > 0 && (
              <>
                {" · in total "}
                <Amount paise={totalSpentPaise} className="text-ink" />
                {" of "}
                <Amount paise={totalLimitPaise} className="text-ink" />
              </>
            )}
          </p>
        </div>
        {available.length > 0 && (
          <button
            type="button"
            onClick={() => setSheet({ categoryId: "", limitPaise: null })}
            className="inline-flex min-h-11 shrink-0 items-center text-sm font-bold text-accent hover:underline"
          >
            + Add
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <Empty title="No budgets yet">
          Set a monthly limit for a category such as Food &amp; Dining, and Alfred will tell you how it stands.
        </Empty>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {tiles.map((t, i) => (
              <BudgetTileButton
                key={t.categoryId}
                tile={t}
                index={i}
                onOpen={() => {
                  const it = items[i];
                  if (it) setSheet({ categoryId: it.categoryId, limitPaise: it.limitPaise });
                }}
              />
            ))}
          </div>
          <p className="text-xs text-soft">The line across each tile is where you&apos;d be at an even pace.</p>
        </>
      )}

      {sheet && (
        <BudgetSheet
          categoryId={sheet.categoryId}
          limitPaise={sheet.limitPaise}
          options={
            sheet.limitPaise === null
              ? available
              : categories.data.filter((c) => c.id === sheet.categoryId)
          }
          {...(sheet.limitPaise !== null
            ? { entriesHref: transactionsLink({ categories: [sheet.categoryId], type: "expense", from: period.from, to: period.to }) }
            : {})}
          onClose={() => setSheet(null)}
        />
      )}
    </section>
  );
}
