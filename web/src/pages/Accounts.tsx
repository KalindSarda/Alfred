import { useState } from "react";
import { buildAccountsMosaic, swatchFor } from "../accountsModel";
import { type AccountsView, accountsPath, searchForView, viewFromSearch } from "../accountsView";
import type { Account, BankAccount, CardAccount } from "../api";
import { AccountForm } from "../components/AccountForm";
import { BalanceCheckSheet } from "../components/BalanceCheck";
import { BestCard, StatementCheckSheet } from "../components/CardTools";
import { CardStack } from "../components/CardStack";
import { BlockedFunds } from "../components/BlockedFunds";
import { Mosaic } from "../components/Mosaic";
import { SpendByAccount } from "../components/SpendByAccount";
import { EmiPlans } from "../components/EmiPlans";
import { Investments } from "../components/Investments";
import { LentBorrowed } from "../components/LentBorrowed";
import { Loans } from "../components/Loans";
import { Button, Card, Empty, Sheet, Spinner } from "../components/ui";
import { rupees, rupeesCompact } from "../format";
import { useAccounts, useBalanceOverview, useNetWorthTrend } from "../queries";
import { Link, replaceSearch, useSearch } from "../router";

const VIEWS: { value: AccountsView; label: string }[] = [
  { value: "accounts", label: "Accounts" },
  { value: "commitments", label: "Commitments" },
  { value: "investments", label: "Investments" },
];

function MiniNetWorthSpark({ points }: { points: { month: string; netWorthPaise: number }[] }) {
  if (points.length < 2) return null;
  const w = 220;
  const h = 56;
  const pad = 4;
  const vals = points.map((p) => p.netWorthPaise);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo || 1;
  const x = (i: number) => pad + (i / (points.length - 1)) * (w - pad * 2);
  const y = (v: number) => pad + (1 - (v - lo) / span) * (h - pad * 2);
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.netWorthPaise).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)},${h - pad} L${x(0).toFixed(1)},${h - pad} Z`;
  const last = points[points.length - 1]!;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-44 shrink-0 sm:w-52" role="img" aria-label="Net worth trend">
      <path d={area} className="fill-brand/10" />
      <path d={line} className="fill-none stroke-brand" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(points.length - 1)} cy={y(last.netWorthPaise)} r={3.5} className="fill-brand" />
    </svg>
  );
}

export function Accounts() {
  const search = useSearch();
  const view = viewFromSearch(search);
  const [showArchived, setShowArchived] = useState(false);
  const accounts = useAccounts(showArchived);
  const overview = useBalanceOverview();
  const trend = useNetWorthTrend(12);
  const [editing, setEditing] = useState<Account | "new" | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkingStatement, setCheckingStatement] = useState(false);
  const [mapView, setMapView] = useState<"mosaic" | "bar">("mosaic");
  const [cardsSpread, setCardsSpread] = useState(false);

  const banks = (accounts.data ?? []).filter((a) => a.kind === "bank");
  const cards = (accounts.data ?? []).filter((a): a is CardAccount => a.kind === "card");
  const ownPaise = (overview.data?.totalInBanksPaise ?? 0) + (overview.data?.investmentsPaise ?? 0) + (overview.data?.owedToYouPaise ?? 0);
  const owePaise = (overview.data?.cardsOwedPaise ?? 0) + (overview.data?.emiToComePaise ?? 0) + (overview.data?.loansPaise ?? 0) + (overview.data?.youOwePaise ?? 0);

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-[28px] leading-tight font-extrabold">Money</h1>
          {overview.data && (
            <div className="mt-2">
              <p className="text-xs font-semibold text-soft">Net worth</p>
              <p className="font-display amt text-3xl font-extrabold tracking-tight sm:text-4xl">{rupees(overview.data.netWorthPaise)}</p>
              <p className="mt-0.5 text-xs text-soft">
                Own <span className="amt font-semibold text-ink">{rupeesCompact(ownPaise)}</span>
                {" · "}Owe <span className="amt font-semibold text-ink">{rupeesCompact(owePaise)}</span>
              </p>
            </div>
          )}
        </div>
        <div className="flex flex-col items-end gap-2">
          {view === "accounts" && <Button onClick={() => setEditing("new")}>+ Add</Button>}
          {trend.data && <MiniNetWorthSpark points={trend.data} />}
        </div>
      </div>

      <div role="tablist" aria-label="Money section" className="grid max-w-md grid-cols-3 gap-1 rounded-xl bg-chip p-1">
        {VIEWS.map((v) => (
          <button
            key={v.value}
            type="button"
            role="tab"
            aria-selected={view === v.value}
            onClick={() => replaceSearch(searchForView(v.value))}
            className={`min-h-10 rounded-lg px-2 text-xs font-bold transition-colors ${
              view === v.value ? "bg-brand text-white" : "text-soft hover:text-ink"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {accounts.isPending ? (
        <Spinner />
      ) : accounts.isError ? (
        <Empty title="Could not load accounts">Check your connection and reload.</Empty>
      ) : (accounts.data ?? []).length === 0 ? (
        <Empty title="No accounts yet">
          Add a bank account or credit card to start, or take the tour with sample data from You.
        </Empty>
      ) : (
        view === "investments" ? (
          <Investments />
        ) : view === "commitments" ? (
          <>
            {overview.data && (overview.data.blockedPaise > 0 || overview.data.emiToComePaise > 0) && (
              <p className="rounded-2xl border border-line bg-card px-4 py-3 text-sm text-soft">
                Money that is spoken for:{" "}
                {overview.data.blockedPaise > 0 && <strong className="text-ink">{rupees(overview.data.blockedPaise)} blocked for applications</strong>}
                {overview.data.blockedPaise > 0 && overview.data.emiToComePaise > 0 && " and "}
                {overview.data.emiToComePaise > 0 && <strong className="text-ink">{rupees(overview.data.emiToComePaise)} of card EMIs still to be billed</strong>}.
              </p>
            )}
            <BlockedFunds />
            <EmiPlans />
            <Loans />
            <LentBorrowed />
          </>
        ) : (
        <div className="grid items-start gap-6 md:grid-cols-2">
          <div className="min-w-0 space-y-6">
            {overview.data && (
              <Card pad="p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-extrabold">Where your money sits</h2>
                    <p className="text-xs text-soft">
                      Own <span className="amt font-bold text-ink">{rupeesCompact(overview.data.totalInBanksPaise)}</span>
                      {" · "}Owe <span className="amt font-bold text-bad">{rupeesCompact(overview.data.cardsOwedPaise)}</span>
                      {" · "}Safe <span className="amt font-bold text-ink">{rupeesCompact(overview.data.safeToSpendPaise)}</span>
                    </p>
                  </div>
                  <div className="inline-flex rounded-xl bg-chip p-1" role="group" aria-label="Accounts view">
                    {(["mosaic", "bar"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMapView(m)}
                        aria-pressed={mapView === m}
                        className={`min-h-9 rounded-lg px-3 text-xs font-bold capitalize transition-colors ${
                          mapView === m ? "bg-brand text-white" : "text-soft hover:text-ink"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                {(() => {
                  const bankList = banks.filter((b): b is BankAccount => b.kind === "bank");
                  const mosaicItems = buildAccountsMosaic(bankList, cards);
                  if (mosaicItems.length === 0) {
                    return <p className="py-8 text-center text-sm text-soft">No positive balances or card debt yet.</p>;
                  }
                  if (mapView === "bar") {
                    const total = mosaicItems.reduce((s, i) => s + i.paise, 0) || 1;
                    return (
                      <div className="space-y-2">
                        <div className="flex h-10 w-full overflow-hidden rounded-2xl bg-field">
                          {mosaicItems.map((item) => (
                            <button
                              key={item.key}
                              type="button"
                              title={`${item.label}: ${rupees(item.paise)}`}
                              onClick={() => {
                                if (item.accountKind === "bank") {
                                  const found = bankList.find((b) => b.id === item.accountId);
                                  if (found) setEditing(found);
                                } else {
                                  setCardsSpread(true);
                                }
                              }}
                              className={`h-full transition-opacity hover:opacity-90 ${item.variant === "owe" ? "mosaic-owe" : ""}`}
                              style={{
                                width: `${Math.max(4, (item.paise / total) * 100)}%`,
                                ...(item.variant !== "owe" ? { background: `var(--d-${item.color})` } : {}),
                              }}
                            />
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-3 text-xs text-soft">
                          {mosaicItems.map((item) => (
                            <span key={item.key} className="inline-flex items-center gap-1.5">
                              <span className="size-2.5 rounded-full" style={{ background: `var(--d-${item.color})` }} />
                              <span>{item.label}</span>
                              <span className="amt font-semibold text-ink">{rupeesCompact(item.paise)}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  }
                  return (
                    <Mosaic
                      items={mosaicItems}
                      label="Where your money sits"
                      height={260}
                      onOpen={(clicked) => {
                        const item = mosaicItems.find((m) => m.key === clicked.key);
                        if (!item) return;
                        if (item.accountKind === "bank") {
                          const found = bankList.find((b) => b.id === item.accountId);
                          if (found) setEditing(found);
                        } else {
                          setCardsSpread(true);
                        }
                      }}
                    />
                  );
                })()}
              </Card>
            )}

            {cards.some((c) => !c.archived) && <BestCard />}

            {banks.length > 0 && (
              <Card pad="p-0">
                <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-1">
                  <h2 className="font-display text-base font-extrabold">Bank accounts</h2>
                  <button type="button" onClick={() => setChecking(true)} className="min-h-11 text-sm font-bold text-accent hover:underline">
                    Check balance
                  </button>
                </div>
                <ul className="divide-y divide-line">
                  {banks.map((b) =>
                    b.kind === "bank" ? (
                      <li key={b.id}>
                        <button type="button" onClick={() => setEditing(b)} className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-hover">
                          <span className="flex min-w-0 items-center gap-3">
                            <span
                              className="size-3 shrink-0 rounded-full"
                              style={{ background: swatchFor(b.color, b.isEmergency ? "green" : b.countsTowardSafeToSpend ? "blue" : "graphite").cssBg }}
                              aria-hidden="true"
                            />
                            <span className="min-w-0">
                              <span className="block truncate font-bold">
                                {b.name}
                                {b.archived && <span className="ml-2 text-xs text-soft">archived</span>}
                              </span>
                              {!b.countsTowardSafeToSpend && <span className="block text-xs text-soft">Not counted in safe-to-spend</span>}
                              {b.isEmergency && <span className="block text-xs text-good">Emergency fund</span>}
                            </span>
                          </span>
                          <span className="text-right">
                            <span className="amt block font-extrabold">{rupees(b.balancePaise)}</span>
                            {b.blockedPaise > 0 && <span className="amt block text-xs text-soft">{rupees(b.blockedPaise)} blocked, {rupees(b.availablePaise)} free</span>}
                          </span>
                        </button>
                      </li>
                    ) : null,
                  )}
                </ul>
              </Card>
            )}
          </div>

          <div className="min-w-0 space-y-6">
            {cards.length > 0 && (
              <Card pad="p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h2 className="font-display text-base font-extrabold">Cards</h2>
                  <div className="flex items-center gap-3">
                    {cards.length > 1 && (
                      <button type="button" onClick={() => setCardsSpread((s) => !s)} className="min-h-11 text-xs font-bold text-accent hover:underline">
                        {cardsSpread ? "Stack up" : "Spread out"}
                      </button>
                    )}
                    <button type="button" onClick={() => setCheckingStatement(true)} className="min-h-11 text-sm font-bold text-accent hover:underline">
                      Check statement
                    </button>
                  </div>
                </div>
                <CardStack
                  cards={cards}
                  spread={cardsSpread}
                  onToggleSpread={setCardsSpread}
                  onEdit={(c) => setEditing(c)}
                />
              </Card>
            )}

            <SpendByAccount />

            {overview.data && (overview.data.blockedPaise > 0 || overview.data.emiToComePaise > 0 || overview.data.owedToYouPaise > 0 || overview.data.youOwePaise > 0) && (
              <Link to={accountsPath("commitments")} className="flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3 text-sm hover:bg-hover">
                <span className="text-soft">
                  {overview.data.blockedPaise > 0 && <><span className="amt">{rupees(overview.data.blockedPaise)}</span> blocked</>}
                  {overview.data.blockedPaise > 0 && overview.data.emiToComePaise > 0 && " · "}
                  {overview.data.emiToComePaise > 0 && <><span className="amt">{rupees(overview.data.emiToComePaise)}</span> of EMIs to come</>}
                  {(overview.data.blockedPaise > 0 || overview.data.emiToComePaise > 0) && (overview.data.owedToYouPaise > 0 || overview.data.youOwePaise > 0) && " · "}
                  {overview.data.owedToYouPaise > 0 && <><span className="amt">{rupees(overview.data.owedToYouPaise)}</span> owed to you</>}
                  {overview.data.owedToYouPaise > 0 && overview.data.youOwePaise > 0 && " · "}
                  {overview.data.youOwePaise > 0 && <>you owe <span className="amt">{rupees(overview.data.youOwePaise)}</span></>}
                </span>
                <span className="font-bold text-accent">Commitments ›</span>
              </Link>
            )}
          </div>
        </div>
        )
      )}

      {view === "accounts" && (
        <label className="flex min-h-11 items-center gap-3 text-sm text-soft">
          <input type="checkbox" className="size-5 accent-brand" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
          Show archived accounts
        </label>
      )}

      {checkingStatement && <StatementCheckSheet cards={cards.filter((c): c is CardAccount => c.kind === "card" && !c.archived)} onClose={() => setCheckingStatement(false)} />}
      {checking && <BalanceCheckSheet banks={banks.filter((b): b is BankAccount => b.kind === "bank" && !b.archived)} onClose={() => setChecking(false)} />}

      {editing && (
        <Sheet title={editing === "new" ? "Add account" : `Edit ${editing.name}`} onClose={() => setEditing(null)}>
          <AccountForm {...(editing === "new" ? {} : { initial: editing })} onDone={() => setEditing(null)} />
        </Sheet>
      )}
    </div>
  );
}
