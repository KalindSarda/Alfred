import { useState } from "react";
import { buildAccountsMosaic } from "../accountsModel";
import { type AccountsView, searchForView, viewFromSearch } from "../accountsView";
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
import { useAccounts, useBalanceOverview, useInvestmentTrend, useNetWorthTrend } from "../queries";
import { useHideAmounts } from "../hideAmounts";
import { replaceSearch, useSearch } from "../router";

const VIEWS: { value: AccountsView; label: string }[] = [
  { value: "accounts", label: "Accounts" },
  { value: "commitments", label: "Commitments" },
  { value: "investments", label: "Investments" },
];

function EyeIcon({ hidden }: { hidden: boolean }) {
  return hidden ? (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <path d="M3 3l18 18" strokeLinecap="round" />
      <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" strokeLinecap="round" />
      <path d="M9.9 4.2A10.4 10.4 0 0 1 12 4c6.4 0 10 8 10 8a17.5 17.5 0 0 1-3.2 4.3M6.6 6.6A17.7 17.7 0 0 0 2 12s3.6 8 10 8a10 10 0 0 0 5.4-1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function HeaderSpark({
  mode,
  netPoints,
  invPoints,
}: {
  mode: "net" | "inv";
  netPoints: { month: string; netWorthPaise: number }[];
  invPoints: { asOf: string; worthPaise: number; putInPaise: number }[];
}) {
  const w = 260;
  const h = 56;
  const pad = 4;

  if (mode === "inv") {
    if (invPoints.length < 2) return <p className="text-xs text-soft">Not enough investment history yet.</p>;
    const vals = invPoints.flatMap((p) => [p.worthPaise, p.putInPaise]);
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const span = hi - lo || 1;
    const x = (i: number) => pad + (i / (invPoints.length - 1)) * (w - pad * 2);
    const y = (v: number) => pad + (1 - (v - lo) / span) * (h - pad * 2);
    const line = invPoints.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.worthPaise).toFixed(1)}`).join(" ");
    const putLine = invPoints.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.putInPaise).toFixed(1)}`).join(" ");
    const area = `${line} L${x(invPoints.length - 1).toFixed(1)},${h - pad} L${x(0).toFixed(1)},${h - pad} Z`;
    const last = invPoints[invPoints.length - 1]!;
    return (
      <div>
        <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-56 sm:w-64" role="img" aria-label="Investments worth vs put in">
          <path d={area} className="fill-brand/10" />
          <path d={putLine} className="fill-none stroke-soft" strokeWidth={1.6} strokeDasharray="4 4" />
          <path d={line} className="fill-none stroke-brand" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={x(invPoints.length - 1)} cy={y(last.worthPaise)} r={3.5} className="fill-brand" />
        </svg>
        <p className="mt-1 text-xs text-soft">
          Worth <span className="amt font-semibold text-ink">{rupeesCompact(last.worthPaise)}</span> · put in{" "}
          <span className="amt font-semibold text-ink">{rupeesCompact(last.putInPaise)}</span> (dashed)
        </p>
      </div>
    );
  }

  if (netPoints.length < 2) return null;
  const vals = netPoints.map((p) => p.netWorthPaise);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo || 1;
  const x = (i: number) => pad + (i / (netPoints.length - 1)) * (w - pad * 2);
  const y = (v: number) => pad + (1 - (v - lo) / span) * (h - pad * 2);
  const line = netPoints.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.netWorthPaise).toFixed(1)}`).join(" ");
  const area = `${line} L${x(netPoints.length - 1).toFixed(1)},${h - pad} L${x(0).toFixed(1)},${h - pad} Z`;
  const first = netPoints[0]!;
  const last = netPoints[netPoints.length - 1]!;
  const pct = first.netWorthPaise !== 0 ? Math.round(((last.netWorthPaise - first.netWorthPaise) / Math.abs(first.netWorthPaise)) * 1000) / 10 : null;

  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-56 sm:w-64" role="img" aria-label="Net worth trend">
        <path d={area} className="fill-brand/10" />
        <path d={line} className="fill-none stroke-brand" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={x(netPoints.length - 1)} cy={y(last.netWorthPaise)} r={3.5} className="fill-brand" />
      </svg>
      <p className="mt-1 text-xs text-soft">
        {netPoints.length} months{pct !== null ? ` · ${pct >= 0 ? "up" : "down"} ${Math.abs(pct)}%` : ""}
      </p>
    </div>
  );
}

export function Accounts() {
  const search = useSearch();
  const view = viewFromSearch(search);
  const [hidden, toggleHidden] = useHideAmounts();
  const [chartMode, setChartMode] = useState<"net" | "inv">("net");
  const [showArchived, setShowArchived] = useState(false);
  const accounts = useAccounts(showArchived);
  const overview = useBalanceOverview();
  const trend = useNetWorthTrend(12);
  const invTrend = useInvestmentTrend("1y");
  const [editing, setEditing] = useState<Account | "new" | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkingStatement, setCheckingStatement] = useState(false);
  const [mapView, setMapView] = useState<"mosaic" | "bar">("mosaic");
  const [cardsSpread, setCardsSpread] = useState(false);

  const banks = (accounts.data ?? []).filter((a) => a.kind === "bank");
  const cards = (accounts.data ?? []).filter((a): a is CardAccount => a.kind === "card");
  const ownPaise = (overview.data?.totalInBanksPaise ?? 0) + (overview.data?.investmentsPaise ?? 0) + (overview.data?.owedToYouPaise ?? 0);
  const owePaise = (overview.data?.cardsOwedPaise ?? 0) + (overview.data?.emiToComePaise ?? 0) + (overview.data?.loansPaise ?? 0) + (overview.data?.youOwePaise ?? 0);
  const netPts = trend.data ?? [];
  const netPct =
    netPts.length >= 2 && netPts[0]!.netWorthPaise !== 0
      ? Math.round(((netPts[netPts.length - 1]!.netWorthPaise - netPts[0]!.netWorthPaise) / Math.abs(netPts[0]!.netWorthPaise)) * 1000) / 10
      : null;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <h1 className="font-display text-[28px] leading-tight font-extrabold">Money</h1>
        <button
          type="button"
          onClick={toggleHidden}
          aria-label={hidden ? "Show amounts" : "Hide amounts"}
          aria-pressed={hidden}
          className="flex size-11 items-center justify-center rounded-full bg-surface text-ink shadow-sm hover:bg-chip"
        >
          <EyeIcon hidden={hidden} />
        </button>
      </div>

      {overview.data && (
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-soft">Net worth</p>
            <p className="font-display amt text-3xl font-extrabold tracking-tight sm:text-[40px] sm:leading-[1.08]">{rupees(overview.data.netWorthPaise)}</p>
            <p className="mt-1 text-xs text-soft">
              Own <span className="amt font-semibold text-ink">{rupeesCompact(ownPaise)}</span>
              {" · "}Owe <span className="amt font-semibold text-ink">{rupeesCompact(owePaise)}</span>
              {netPct !== null && (
                <>
                  {" · "}
                  <span className="font-semibold text-ink">
                    {netPts.length} months {netPct >= 0 ? "+" : ""}
                    {netPct}%
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="space-y-2">
            <div className="inline-flex rounded-xl border border-line bg-surface p-1 shadow-sm" role="group" aria-label="Chart">
              <button
                type="button"
                onClick={() => setChartMode("net")}
                aria-pressed={chartMode === "net"}
                className={`min-h-8 rounded-lg px-3 text-xs font-bold transition-colors ${
                  chartMode === "net" ? "bg-brand text-white" : "text-soft hover:text-ink"
                }`}
              >
                Net worth
              </button>
              <button
                type="button"
                onClick={() => setChartMode("inv")}
                aria-pressed={chartMode === "inv"}
                className={`min-h-8 rounded-lg px-3 text-xs font-bold transition-colors ${
                  chartMode === "inv" ? "bg-brand text-white" : "text-soft hover:text-ink"
                }`}
              >
                Investments
              </button>
            </div>
            <HeaderSpark mode={chartMode} netPoints={netPts} invPoints={invTrend.data?.points ?? []} />
          </div>
        </div>
      )}

      <div role="tablist" aria-label="Money section" className="grid max-w-md grid-cols-3 gap-1 rounded-xl border border-line bg-surface p-1 shadow-sm">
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
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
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
              </section>
            )}

            {cards.some((c) => !c.archived) && <BestCard />}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {cards.some((c) => !c.archived) && (
                <button
                  type="button"
                  onClick={() => setCheckingStatement(true)}
                  className="rounded-2xl border border-line bg-card p-4 text-left shadow-sm transition-colors hover:bg-field"
                >
                  <p className="font-display text-sm font-extrabold text-ink">Check a statement</p>
                  <p className="mt-1 text-xs text-soft">Compare a card bill with what Alfred expects</p>
                </button>
              )}
              {banks.some((b) => !b.archived) && (
                <button
                  type="button"
                  onClick={() => setChecking(true)}
                  className="rounded-2xl border border-line bg-card p-4 text-left shadow-sm transition-colors hover:bg-field"
                >
                  <p className="font-display text-sm font-extrabold text-ink">Check a balance</p>
                  <p className="mt-1 text-xs text-soft">Does your bank say the same?</p>
                </button>
              )}
            </div>

            {showArchived && (banks.some((b) => b.archived) || cards.some((c) => c.archived)) && (
              <Card pad="p-0">
                <div className="border-b border-line px-4 py-2.5">
                  <h2 className="font-display text-sm font-extrabold text-soft">Archived accounts</h2>
                </div>
                <ul className="divide-y divide-line">
                  {[...banks, ...cards]
                    .filter((a) => a.archived)
                    .map((a) => (
                      <li key={a.id}>
                        <button type="button" onClick={() => setEditing(a)} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-hover">
                          <span className="truncate text-sm font-bold">{a.name}</span>
                          <span className="text-xs text-soft">{a.kind === "card" ? "card" : "bank"} · tap to unarchive</span>
                        </button>
                      </li>
                    ))}
                </ul>
              </Card>
            )}
          </div>

          <div className="min-w-0 space-y-6">
            {cards.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-extrabold">Cards</h2>
                  <div className="flex items-center gap-3">
                    {cards.length > 1 && (
                      <button type="button" onClick={() => setCardsSpread((s) => !s)} className="min-h-11 text-xs font-bold text-accent hover:underline">
                        {cardsSpread ? "Stack up" : "Spread out"}
                      </button>
                    )}
                    <button type="button" onClick={() => setEditing("new")} className="min-h-11 text-xs font-bold text-accent hover:underline">
                      + Add
                    </button>
                  </div>
                </div>
                <CardStack
                  cards={cards}
                  spread={cardsSpread}
                  onToggleSpread={setCardsSpread}
                  onEdit={(c) => setEditing(c)}
                />
              </section>
            )}

            <SpendByAccount />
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
