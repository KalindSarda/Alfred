import { useEffect, useMemo, useState } from "react";
import { activityDayLabel, dayNetPaise, netText } from "../activityModel";
import { api, type Account, type Category, type Transaction } from "../api";
import { ActivityTabs } from "../components/ActivityTabs";
import { FilterSheet } from "../components/FilterSheet";
import { TxnForm } from "../components/TxnForm";
import { useToast } from "../components/toast";
import { Button, Card, Chevron, Empty, Sheet, Spinner } from "../components/ui";
import { activeFilterCount, activePreset, emptyFilters, filtersFromSearch, filtersToSearch, PRESETS, type TxnFilters } from "../filters";
import { glance, rupees, shortDate, today } from "../format";
import { categoryColor } from "../homeModel";
import { useAccounts, useCategories, useRefreshMoney, useTransactions } from "../queries";
import { Link, navigate, replaceSearch, useSearch } from "../router";
import { amountSign, amountTone, describeTxn, managedAt, needsCategory } from "../txn";

const TYPE_CHIPS = [
  { key: "all", label: "All" },
  { key: "expense", label: "Spent" },
  { key: "income", label: "Came in" },
  { key: "transfer", label: "Transfers" },
  { key: "draft", label: "Drafts" },
] as const;

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" strokeLinecap="round" />
    </svg>
  );
}

function Row({
  txn,
  accounts,
  categories,
  onOpen,
}: {
  txn: Transaction;
  accounts: Map<string, Account>;
  categories: Map<string, Category>;
  onOpen: () => void;
}) {
  const { title, sub } = describeTxn(txn, accounts, categories);
  const refresh = useRefreshMoney();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const categoryName = txn.categoryId ? categories.get(txn.categoryId)?.name : undefined;
  const dot = categoryName ? categoryColor(categoryName) : "gray";
  const needs = needsCategory(txn);
  const draft = txn.status === "draft";

  const confirm = async () => {
    setBusy(true);
    try {
      await api.post(`/api/transactions/${txn.id}/confirm`, {});
      await refresh();
      toast.show("Draft confirmed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className={`flex items-center gap-1 ${needs ? "bg-accent-soft" : ""}`}>
      <button type="button" onClick={onOpen} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-2 text-left hover:bg-hover">
        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: `var(--d-${dot})` }} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{title}</span>
          <span className="block truncate text-sm text-soft">
            {needs ? <span className="font-bold text-accent">Needs a category</span> : sub}
            {draft && <span className="ml-2 rounded bg-warn-bg px-1.5 py-0.5 text-xs text-warn-ink">draft</span>}
            {txn.source === "seed" && <span className="ml-2 text-xs text-faint">demo</span>}
          </span>
        </span>
        <span className={`amt shrink-0 font-semibold tabular-nums ${amountTone(txn.type)}`}>
          {amountSign(txn.type)}
          {rupees(txn.amountPaise)}
        </span>
      </button>
      {draft && (
        <button type="button" disabled={busy} onClick={confirm} className="mr-3 min-h-9 shrink-0 rounded-lg bg-accent-fill px-3 text-xs font-bold text-white disabled:opacity-50">
          {busy ? "…" : "Confirm"}
        </button>
      )}
    </li>
  );
}

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex min-h-9 items-center gap-1 rounded-full bg-sunk py-1 pr-1 pl-3 text-sm">
      {label}
      <button type="button" onClick={onRemove} aria-label={`Remove filter ${label}`} className="flex size-7 items-center justify-center rounded-full text-soft hover:bg-hover">
        ✕
      </button>
    </span>
  );
}

export function Transactions() {
  const search = useSearch();
  const filters = useMemo(() => filtersFromSearch(search), [search]);
  const setFilters = (next: TxnFilters) => replaceSearch(filtersToSearch(next));

  // The search box types freely and updates the address a moment after you stop.
  const [text, setText] = useState(filters.q);
  useEffect(() => setText(filters.q), [filters.q]);
  useEffect(() => {
    if (text.trim() === filters.q) return;
    const id = window.setTimeout(() => setFilters({ ...filters, q: text.trim() }), 300);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const [editing, setEditing] = useState<Transaction | null>(null);
  const [filtering, setFiltering] = useState(false);
  // On a phone the type chips become one button that opens this list.
  const [typeOpen, setTypeOpen] = useState(false);
  // Days folded shut on this screen (not remembered), so a long list can be read as one line per day.
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const todayDate = today();

  const accountsQuery = useAccounts(true);
  const categoriesQuery = useCategories();
  const list = useTransactions(filters);

  const accountMap = useMemo(() => new Map((accountsQuery.data ?? []).map((a) => [a.id, a])), [accountsQuery.data]);
  const categoryMap = useMemo(() => new Map((categoriesQuery.data ?? []).map((c) => [c.id, c])), [categoriesQuery.data]);

  const groups = useMemo(() => {
    const byDate = new Map<string, Transaction[]>();
    for (const page of list.data?.pages ?? []) {
      for (const txn of page.items) byDate.set(txn.txnDate, [...(byDate.get(txn.txnDate) ?? []), txn]);
    }
    return [...byDate.entries()];
  }, [list.data]);

  const pickType = (key: (typeof TYPE_CHIPS)[number]["key"]) =>
    setFilters(
      key === "all"
        ? { ...filters, type: "", status: "" }
        : key === "draft"
          ? { ...filters, type: "", status: "draft" }
          : { ...filters, type: key, status: filters.status === "draft" ? "" : filters.status },
    );
  const allCollapsed = groups.length > 0 && groups.every(([d]) => collapsed.has(d));
  const totals = list.data?.pages[0]?.totals;
  const chipKey = filters.status === "draft" && filters.type === "" ? "draft" : filters.type === "" ? "all" : filters.type;
  const chipTyped = TYPE_CHIPS.some((c) => c.key === filters.type);
  const count = activeFilterCount(filters) - (chipTyped ? 1 : 0) - (filters.status === "draft" ? 1 : 0);
  const anyFilter = count > 0 || filters.q !== "" || filters.type !== "";

  const chips: { key: string; label: string; remove: () => void }[] = [];
  if (filters.from || filters.to) {
    const preset = activePreset(filters);
    const label = preset ? (PRESETS.find((p) => p.key === preset)?.label ?? "") : `${filters.from ? shortDate(filters.from) : "…"} – ${filters.to ? shortDate(filters.to) : "…"}`;
    chips.push({ key: "period", label, remove: () => setFilters({ ...filters, from: "", to: "" }) });
  }
  if (filters.account) chips.push({ key: "account", label: accountMap.get(filters.account)?.name ?? "Account", remove: () => setFilters({ ...filters, account: "" }) });
  for (const id of filters.categories) {
    const label = id === "none" ? "Uncategorized" : (categoryMap.get(id)?.name ?? "Category");
    chips.push({ key: `cat-${id}`, label, remove: () => setFilters({ ...filters, categories: filters.categories.filter((c) => c !== id) }) });
  }
  if (filters.min || filters.max) {
    const label = filters.min && filters.max ? `₹${filters.min} – ₹${filters.max}` : filters.min ? `At least ₹${filters.min}` : `At most ₹${filters.max}`;
    chips.push({ key: "amount", label, remove: () => setFilters({ ...filters, min: "", max: "" }) });
  }
  if (filters.status === "confirmed") chips.push({ key: "status", label: "Confirmed only", remove: () => setFilters({ ...filters, status: "" }) });

  const reviewing = filters.categories.length === 1 && filters.categories[0] === "none" ? "category" : filters.status === "draft" ? "confirmation" : null;

  return (
    <div className="mx-auto max-w-[760px] space-y-4">
      <ActivityTabs current="entries" />

      <div className="space-y-3">
        <label className="flex min-h-11 items-center gap-2 rounded-xl bg-surface px-3 text-soft shadow-sm focus-within:ring-2 focus-within:ring-accent">
          <SearchIcon />
          <input
            className="min-w-0 flex-1 bg-transparent py-2 text-base text-ink outline-none placeholder:text-soft"
            type="search"
            placeholder="Search entries"
            aria-label="Search transactions"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <div className="flex items-center gap-2">
          <button type="button" aria-haspopup="dialog" onClick={() => setTypeOpen(true)} className="flex min-h-11 flex-1 items-center justify-between gap-2 rounded-xl bg-surface px-4 text-sm font-bold text-ink shadow-sm sm:hidden">
            <span>{TYPE_CHIPS.find((c) => c.key === chipKey)?.label ?? "All"}</span>
            <Chevron open={false} />
          </button>
          <div role="group" aria-label="Filter by type" className="hidden min-w-0 flex-1 gap-1.5 overflow-x-auto pb-1 sm:flex">
            {TYPE_CHIPS.map((c) => (
              <button
                key={c.key}
                type="button"
                aria-pressed={chipKey === c.key}
                onClick={() => pickType(c.key)}
                className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-bold ${chipKey === c.key ? "bg-ink text-bg" : "bg-surface text-soft shadow-sm hover:text-ink"}`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <Button variant="secondary" className="min-h-11 flex-1 shrink-0 sm:flex-none" aria-haspopup="dialog" onClick={() => setFiltering(true)}>
            Filters{count > 0 ? ` (${count})` : ""}
          </Button>
        </div>
        {chips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {chips.map((c) => (
              <Chip key={c.key} label={c.label} onRemove={c.remove} />
            ))}
            <button type="button" className="min-h-9 px-2 text-sm text-accent hover:underline" onClick={() => setFilters({ ...emptyFilters, q: filters.q })}>
              Clear all
            </button>
          </div>
        )}
      </div>

      {reviewing && (
        <p className="rounded-2xl bg-warn-bg px-4 py-3 text-sm text-warn-ink">
          {reviewing === "category" ? "These entries need a category. Open one to choose it." : "These entries are drafts waiting for your confirmation. Open one to review it."}{" "}
          <Link to="/activity" className="font-medium underline">
            Show everything
          </Link>
        </p>
      )}

      {totals && !list.isPending && (
        <p className="text-sm text-soft" aria-live="polite">
          {totals.count} {totals.count === 1 ? "entry" : "entries"}
          {totals.expensePaise > 0 && <> · spent {rupees(totals.expensePaise)}</>}
          {totals.incomePaise > 0 && <> · received {rupees(totals.incomePaise)}</>}
        </p>
      )}

      {list.isPending ? (
        <Spinner />
      ) : list.isError ? (
        <Empty title="Could not load transactions">Check your connection and reload.</Empty>
      ) : groups.length === 0 ? (
        <Empty title={anyFilter ? "No matching transactions" : "No transactions yet"}>
          {anyFilter ? "Try loosening the filters." : "Tap New to add your first one."}
        </Empty>
      ) : (
        <>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setCollapsed(allCollapsed ? new Set() : new Set(groups.map(([d]) => d)))}
              className="min-h-11 rounded-lg px-3 text-xs font-bold text-accent hover:bg-hover"
            >
              {allCollapsed ? "Expand all" : "Collapse all"}
            </button>
          </div>
          {groups.map(([date, items]) => {
            const shut = collapsed.has(date);
            return (
              <Card key={date} pad="p-0">
                <h2 className={shut ? "" : "border-b border-line"}>
                  <button
                    type="button"
                    aria-expanded={!shut}
                    onClick={() =>
                      setCollapsed((prev) => {
                        const next = new Set(prev);
                        if (!next.delete(date)) next.add(date);
                        return next;
                      })
                    }
                    className="flex min-h-11 w-full items-center gap-2 px-4 py-2 text-left text-sm font-bold text-soft hover:bg-hover"
                  >
                    <Chevron open={!shut} />
                    <span>{activityDayLabel(date, todayDate)}</span>
                    {shut && (
                      <span className="font-medium">
                        · {items.length} {items.length === 1 ? "entry" : "entries"}
                      </span>
                    )}
                    <span className="amt ml-auto tabular-nums text-ink">{netText(dayNetPaise(items), glance)}</span>
                  </button>
                </h2>
                {!shut && (
                  <ul className="divide-y divide-line">
                    {items.map((txn) => (
                      <Row key={txn.id} txn={txn} accounts={accountMap} categories={categoryMap} onOpen={() => (managedAt(txn) ? navigate(managedAt(txn) as string) : setEditing(txn))} />
                    ))}
                  </ul>
                )}
              </Card>
            );
          })}
          {list.hasNextPage && (
            <Button variant="secondary" className="w-full" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
              {list.isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          )}
        </>
      )}

      {editing && (
        <Sheet title="Edit transaction" onClose={() => setEditing(null)}>
          <TxnForm initial={editing} onDone={() => setEditing(null)} />
        </Sheet>
      )}

      {typeOpen && (
        <Sheet title="Show" onClose={() => setTypeOpen(false)} guard={false}>
          <ul className="grid gap-2">
            {TYPE_CHIPS.map((c) => (
              <li key={c.key}>
                <button
                  type="button"
                  aria-pressed={chipKey === c.key}
                  onClick={() => {
                    pickType(c.key);
                    setTypeOpen(false);
                  }}
                  className={`flex min-h-12 w-full items-center justify-between rounded-2xl px-4 text-left text-sm font-bold ${chipKey === c.key ? "bg-ink text-bg" : "bg-chip text-ink hover:bg-hover"}`}
                >
                  {c.label}
                  {chipKey === c.key && <span aria-hidden="true">✓</span>}
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}

      {filtering && (
        <FilterSheet
          filters={filters}
          accounts={accountsQuery.data ?? []}
          categories={categoriesQuery.data ?? []}
          onChange={setFilters}
          onClose={() => setFiltering(false)}
        />
      )}
    </div>
  );
}
