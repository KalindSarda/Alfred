import { bpFromPct, firstDueAfter, levelEmi, projectSchedule } from "../../src/domain/loans";
import type { Commitment, CommitmentsView, Holding, InvestmentAccount, Loan } from "./api";
import type { DataColor, MosaicItem } from "./mosaic";
import { rupeesCompact } from "./format";

export interface TimelineRow {
  item: Commitment;
  runningPaise: number;
  shortfall: boolean;
}

/** Running-balance timeline from safe-to-spend down through upcoming commitments before next salary. */
export function buildTimelineRows(view: CommitmentsView): {
  rows: TimelineRow[];
  freeToSpendPaise: number;
  hasShortfall: boolean;
} {
  let running = view.safeToSpendPaise;
  const shortfallKeys = new Set(view.shortfalls.map((s) => s.commitment.key));
  const rows: TimelineRow[] = view.items.map((item) => {
    if (!item.counted) running -= item.amountPaise;
    const shortfall = shortfallKeys.has(item.key) || running < 0;
    return { item, runningPaise: running, shortfall };
  });
  return {
    rows,
    freeToSpendPaise: view.freeToSpendPaise,
    hasShortfall: rows.some((r) => r.shortfall),
  };
}

export interface PartPayResult {
  monthsSaved: number;
  newMonthsLeft: number;
  newEmiPaise: number;
  emiDropPaise: number;
  interestSavedPaise: number;
}

/** Live what-if simulation for a part-payment on a loan (Finish sooner vs Lower EMI). */
export function simulateLoanPartPay(
  loan: Pick<Loan, "outstandingPaise" | "ratePct" | "emiPaise" | "dueDay">,
  prepayPaise: number,
  mode: "shorten" | "lower",
  asOf: string,
): PartPayResult | null {
  if (loan.outstandingPaise <= 0 || loan.emiPaise <= 0) return null;
  const rateBp = bpFromPct(loan.ratePct);
  const start = firstDueAfter(asOf, loan.dueDay);
  const baseRows = projectSchedule(loan.outstandingPaise, rateBp, loan.emiPaise, start, loan.dueDay);
  if (baseRows.length === 0) return null;
  const baseInterest = baseRows.reduce((s, r) => s + r.interestPaise, 0);
  const newPrincipal = Math.max(0, loan.outstandingPaise - Math.max(0, prepayPaise));
  if (newPrincipal === 0) {
    return {
      monthsSaved: baseRows.length,
      newMonthsLeft: 0,
      newEmiPaise: 0,
      emiDropPaise: loan.emiPaise,
      interestSavedPaise: baseInterest,
    };
  }
  if (mode === "shorten") {
    const nextRows = projectSchedule(newPrincipal, rateBp, loan.emiPaise, start, loan.dueDay);
    const nextInterest = nextRows.reduce((s, r) => s + r.interestPaise, 0);
    return {
      monthsSaved: Math.max(0, baseRows.length - nextRows.length),
      newMonthsLeft: nextRows.length,
      newEmiPaise: loan.emiPaise,
      emiDropPaise: 0,
      interestSavedPaise: Math.max(0, baseInterest - nextInterest),
    };
  }
  const newEmi = levelEmi(newPrincipal, rateBp, baseRows.length);
  const nextRows = projectSchedule(newPrincipal, rateBp, newEmi, start, loan.dueDay);
  const nextInterest = nextRows.reduce((s, r) => s + r.interestPaise, 0);
  return {
    monthsSaved: Math.max(0, baseRows.length - nextRows.length),
    newMonthsLeft: nextRows.length,
    newEmiPaise: newEmi,
    emiDropPaise: Math.max(0, loan.emiPaise - newEmi),
    interestSavedPaise: Math.max(0, baseInterest - nextInterest),
  };
}

const BROKER_PALETTE: readonly DataColor[] = ["green", "blue", "purple", "orange", "teal", "mint", "indigo"];

/** Groups active holdings by broker/investment account (counting only your share) for the v6 Investments mosaic. */
export function buildInvestmentMosaic(
  holdings: readonly Holding[],
  accounts: readonly InvestmentAccount[],
): {
  items: MosaicItem[];
  totalPaise: number;
  putInPaise: number;
  gainPaise: number;
  byId: Map<string, Holding>;
} {
  const active = holdings.filter((h) => h.status === "active" && h.myValuePaise > 0);
  const acctMap = new Map(accounts.map((a) => [a.id, a]));
  const byId = new Map<string, Holding>(active.map((h) => [h.id, h]));

  const groups = new Map<string, { key: string; name: string; holdings: Holding[] }>();
  for (const h of active) {
    const key = h.investmentAccountId ?? `kind:${h.kind}`;
    const name = h.investmentAccountId ? (acctMap.get(h.investmentAccountId)?.name ?? h.accountName ?? "Broker") : h.kindName;
    const entry = groups.get(key) ?? { key, name, holdings: [] };
    entry.holdings.push(h);
    groups.set(key, entry);
  }

  const sortedGroups = [...groups.values()]
    .map((g) => ({
      ...g,
      totalPaise: g.holdings.reduce((s, h) => s + h.myValuePaise, 0),
    }))
    .sort((a, b) => b.totalPaise - a.totalPaise);

  const items: MosaicItem[] = sortedGroups.map((g, idx) => {
    const color = BROKER_PALETTE[idx % BROKER_PALETTE.length]!;
    const children: MosaicItem[] = [...g.holdings]
      .sort((a, b) => b.myValuePaise - a.myValuePaise)
      .map((h) => {
        const pct = g.totalPaise > 0 ? Math.round((h.myValuePaise / g.totalPaise) * 100) : 0;
        const partnerNames = h.shared?.partners.map((p) => p.name).join(", ");
        const sub = h.shared
          ? `your ${h.shared.mySharePct}% share${partnerNames ? ` · with ${partnerNames}` : ""}`
          : `${pct}%`;
        return {
          key: h.id,
          label: h.name,
          sub,
          paise: h.myValuePaise,
          color,
        };
      });
    return {
      key: `broker:${g.key}`,
      label: g.name,
      sub: `${g.holdings.length} ${g.holdings.length === 1 ? "holding" : "holdings"} · ${rupeesCompact(g.totalPaise)}`,
      paise: g.totalPaise,
      color,
      children,
    };
  });

  const totalPaise = active.reduce((s, h) => s + h.myValuePaise, 0);
  const putInPaise = active.reduce((s, h) => s + h.myInvestedPaise, 0);
  const gainPaise = active.reduce((s, h) => s + h.myGainPaise, 0);

  return { items, totalPaise, putInPaise, gainPaise, byId };
}
