import { and, count, eq, isNull, or, sql } from "drizzle-orm";
import { ConflictError, NotFoundError, ValidationError } from "../config/errors";
import type { Db } from "../db/client";
import { getAccount, insertAccount } from "../db/accounts";
import { debtTotals, type DebtTotals } from "../db/debts";
import { goalsSetAside } from "../db/goals";
import { holdingsValue } from "./holdings";
import { loansOutstanding } from "./loans";
import { activeHoldTotals } from "../db/holds";
import { accounts, debtPayments, debts, emiPlans, holds, nudgeLog, recurringRules, transactions } from "../db/schema";
import type { IstDate } from "../domain/dates";
import type { CreateAccountData, UpdateAccountData } from "../schemas/account";
import { nowIso } from "../utils/id";
import { type AccountWithFigures, listAccountsWithFigures } from "./ledger";

export interface BankAccountDto {
  id: string;
  kind: "bank";
  name: string;
  last4: string | null;
  color: string | null;
  openingBalancePaise: number;
  countsTowardSafeToSpend: boolean;
  /** Part of the emergency fund. */
  isEmergency: boolean;
  balancePaise: number;
  /** Money blocked in this account (IPO applications and the like); still in the balance, but not spendable. */
  blockedPaise: number;
  /** The balance less what is blocked. */
  availablePaise: number;
  archived: boolean;
  /** Live entries that touch this account. */
  entryCount: number;
}

export interface CardAccountDto {
  id: string;
  kind: "card";
  name: string;
  last4: string | null;
  color: string | null;
  creditLimitPaise: number;
  statementDay: number;
  dueDay: number;
  openingOutstandingPaise: number;
  archived: boolean;
  entryCount: number;
  outstandingPaise: number;
  unbilledPaise: number;
  statementOutstandingPaise: number;
  /** Instalments of running EMI plans not yet billed: still owed, but on no statement yet. */
  emiToComePaise: number;
  /** The limit less what is owed and what the EMIs still hold back. */
  availableCreditPaise: number;
  utilizationPct: number;
  nextStatementDate: IstDate;
  nextDueDate: IstDate;
}

export type AccountDto = BankAccountDto | CardAccountDto;

export function toAccountDto(account: AccountWithFigures, entryCount = 0): AccountDto {
  if (account.kind === "bank") {
    return {
      id: account.id,
      kind: "bank",
      name: account.name,
      last4: account.last4,
      color: account.color ?? null,
      openingBalancePaise: account.openingBalancePaise,
      countsTowardSafeToSpend: account.countsTowardSafeToSpend,
      isEmergency: account.isEmergency,
      balancePaise: account.balancePaise,
      blockedPaise: account.blockedPaise,
      availablePaise: account.balancePaise - account.blockedPaise,
      archived: account.archivedAt !== null,
      entryCount,
    };
  }
  return {
    id: account.id,
    kind: "card",
    name: account.name,
    last4: account.last4,
    color: account.color ?? null,
    creditLimitPaise: account.creditLimitPaise ?? 0,
    statementDay: account.statementDay ?? 1,
    dueDay: account.dueDay ?? 1,
    openingOutstandingPaise: account.openingOutstandingPaise,
    archived: account.archivedAt !== null,
    entryCount,
    outstandingPaise: account.summary.owedPaise,
    unbilledPaise: account.summary.unbilledPaise,
    statementOutstandingPaise: account.summary.statementOutstandingPaise,
    emiToComePaise: account.emiToComePaise,
    availableCreditPaise: (account.creditLimitPaise ?? 0) - account.summary.owedPaise - account.emiToComePaise,
    // Utilisation counts what the EMIs still hold back, because the bank keeps that part of the limit blocked.
    utilizationPct: account.creditLimitPaise
      ? Math.round(((Math.max(0, account.summary.owedPaise) + account.emiToComePaise) / account.creditLimitPaise) * 10_000) / 100
      : account.summary.utilizationPct,
    nextStatementDate: account.summary.nextStatementDate,
    nextDueDate: account.summary.nextDueDate,
  };
}

export interface BalanceOverview {
  /** Everything held in active bank accounts. */
  totalInBanksPaise: number;
  /** The part of it that counts toward safe-to-spend. */
  countedPaise: number;
  /** The part set aside (accounts not counted toward safe-to-spend, such as a reserve). */
  setAsidePaise: number;
  /** Blocked in counted accounts (IPO applications and the like); taken off safe-to-spend. */
  blockedPaise: number;
  /** What all active credit cards currently owe. */
  cardsOwedPaise: number;
  /** EMI instalments not yet billed. Counted in net worth, not in safe-to-spend. */
  emiToComePaise: number;
  /** Still owed to you by people you lent to: an asset in net worth, not in safe-to-spend. */
  owedToYouPaise: number;
  /** Still owed by you to people you borrowed from: a liability in net worth. */
  youOwePaise: number;
  /** Put toward active savings goals: still in the bank, but taken off safe-to-spend. */
  goalsSetAsidePaise: number;
  /** What your holdings are worth now, as last valued: an asset in net worth, not in safe-to-spend. */
  investmentsPaise: number;
  /** What is still owed on active bank loans: a liability in net worth, not held back from safe-to-spend. */
  loansPaise: number;
  /** Banks, plus what you own and are owed, minus cards and what you owe. Investments and loans will join this once they are tracked. */
  netWorthPaise: number;
  safeToSpendPaise: number;
}

/** Totals across active accounts, computed from figures already loaded (no extra query). */
export function balanceOverview(figures: readonly AccountWithFigures[], debts: DebtTotals = { owedToYouPaise: 0, youOwePaise: 0 }, goalsSetAsidePaise = 0, investmentsPaise = 0, loansPaise = 0): BalanceOverview {
  let totalInBanksPaise = 0;
  let countedPaise = 0;
  let blockedPaise = 0;
  let cardsOwedPaise = 0;
  let emiToComePaise = 0;
  for (const a of figures) {
    if (a.archivedAt) continue;
    if (a.kind === "bank") {
      totalInBanksPaise += a.balancePaise;
      if (a.countsTowardSafeToSpend) {
        countedPaise += a.balancePaise;
        blockedPaise += a.blockedPaise;
      }
    } else {
      cardsOwedPaise += a.summary.owedPaise;
      emiToComePaise += a.emiToComePaise;
    }
  }
  return {
    totalInBanksPaise,
    countedPaise,
    setAsidePaise: totalInBanksPaise - countedPaise,
    blockedPaise,
    cardsOwedPaise,
    emiToComePaise,
    owedToYouPaise: debts.owedToYouPaise,
    youOwePaise: debts.youOwePaise,
    goalsSetAsidePaise,
    investmentsPaise,
    loansPaise,
    netWorthPaise: totalInBanksPaise - cardsOwedPaise - emiToComePaise + debts.owedToYouPaise - debts.youOwePaise + investmentsPaise - loansPaise,
    safeToSpendPaise: countedPaise - blockedPaise - goalsSetAsidePaise - cardsOwedPaise,
  };
}

/** Live entries per account, counting a transfer or bill payment for both of its ends. */
async function entryCounts(db: Db, userId: string): Promise<Map<string, number>> {
  const live = and(eq(transactions.userId, userId), isNull(transactions.deletedAt));
  const [from, to] = await Promise.all([
    db.select({ id: transactions.accountId, n: count() }).from(transactions).where(live).groupBy(transactions.accountId),
    db.select({ id: transactions.toAccountId, n: count() }).from(transactions).where(live).groupBy(transactions.toAccountId),
  ]);
  const totals = new Map<string, number>();
  for (const r of [...from, ...to]) if (r.id) totals.set(r.id, (totals.get(r.id) ?? 0) + r.n);
  return totals;
}

export async function listAccountDtos(
  db: Db,
  userId: string,
  today: IstDate,
  options: { includeArchived?: boolean } = {},
): Promise<{ items: AccountDto[]; overview: BalanceOverview }> {
  const [figures, counts, debts, setAside, investments, loanBalance] = await Promise.all([
    listAccountsWithFigures(db, userId, today, options),
    entryCounts(db, userId),
    debtTotals(db, userId),
    goalsSetAside(db, userId),
    holdingsValue(db, userId, today),
    loansOutstanding(db, userId),
  ]);
  return { items: figures.map((a) => toAccountDto(a, counts.get(a.id) ?? 0)), overview: balanceOverview(figures, debts, setAside, investments, loanBalance) };
}

async function accountDto(db: Db, userId: string, id: string, today: IstDate): Promise<AccountDto> {
  const all = await listAccountsWithFigures(db, userId, today, { includeArchived: true });
  const found = all.find((a) => a.id === id);
  if (!found) throw new NotFoundError("Account not found");
  return toAccountDto(found, await countAccountEntries(db, userId, id));
}

async function assertNameFree(db: Db, userId: string, name: string, exceptId?: string): Promise<void> {
  const [existing] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.name, name)))
    .limit(1);
  if (existing && existing.id !== exceptId) throw new ConflictError("An account with that name already exists");
}

export async function createAccount(db: Db, userId: string, input: CreateAccountData, today: IstDate): Promise<AccountDto> {
  await assertNameFree(db, userId, input.name);
  const row = await insertAccount(db, userId, input);
  return accountDto(db, userId, row.id, today);
}

const BANK_ONLY = ["openingBalancePaise", "countsTowardSafeToSpend", "isEmergency"] as const;
const CARD_ONLY = ["creditLimitPaise", "statementDay", "dueDay", "openingOutstandingPaise"] as const;

export async function updateAccount(
  db: Db,
  userId: string,
  id: string,
  patch: UpdateAccountData,
  today: IstDate,
): Promise<AccountDto> {
  const row = await getAccount(db, userId, id);
  if (!row) throw new NotFoundError("Account not found");

  const notApplicable = (row.kind === "bank" ? CARD_ONLY : BANK_ONLY).filter((field) => patch[field] !== undefined);
  if (notApplicable.length) {
    throw new ValidationError(
      "Request validation failed",
      notApplicable.map((path) => ({ path, message: `Not applicable to a ${row.kind} account` })),
    );
  }
  if (patch.name !== undefined) await assertNameFree(db, userId, patch.name, id);

  if (Object.keys(patch).length > 0) {
    await db
      .update(accounts)
      .set(patch)
      .where(and(eq(accounts.userId, userId), eq(accounts.id, id)));
  }
  return accountDto(db, userId, id, today);
}

const uses = (userId: string, id: string) =>
  and(eq(transactions.userId, userId), or(eq(transactions.accountId, id), eq(transactions.toAccountId, id)));

const invalid = (path: string, message: string) => new ValidationError("Request validation failed", [{ path, message }]);

/** Entries (not deleted) that touch an account, on either side. */
export async function countAccountEntries(db: Db, userId: string, id: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(transactions)
    .where(and(uses(userId, id), isNull(transactions.deletedAt)));
  return row?.n ?? 0;
}

/**
 * Removes an account nothing live uses. Entries that were already deleted go with it. An account with real
 * history must be merged into another, or archived.
 */
export async function deleteAccount(db: Db, userId: string, id: string): Promise<void> {
  if (!(await getAccount(db, userId, id))) throw new NotFoundError("Account not found");
  const entries = await countAccountEntries(db, userId, id);
  if (entries > 0) {
    throw new ConflictError(
      `${entries} ${entries === 1 ? "entry uses" : "entries use"} this account. Merge it into another account, or archive it.`,
    );
  }
  const [running] = await db.select({ n: count() }).from(emiPlans).where(and(eq(emiPlans.userId, userId), eq(emiPlans.cardAccountId, id), isNull(emiPlans.cancelledAt)));
  if ((running?.n ?? 0) > 0) throw new ConflictError("This card has an EMI plan. Close or delete the plan first, then delete the card.");
  const [repeating] = await db.select({ n: count() }).from(recurringRules).where(and(eq(recurringRules.userId, userId), eq(recurringRules.accountId, id)));
  if ((repeating?.n ?? 0) > 0) throw new ConflictError("Something recurring uses this account. Delete or move it first, then delete the account.");
  if (((await activeHoldTotals(db, userId)).get(id) ?? 0) > 0) {
    throw new ConflictError("Money is still blocked in this account. Settle it first (allotted or not allotted), then delete the account.");
  }
  await db.batch([
    db.delete(transactions).where(uses(userId, id)),
    // Settled blocked amounts are only history and go with the account.
    db.delete(holds).where(and(eq(holds.userId, userId), eq(holds.accountId, id))),
    db.delete(emiPlans).where(and(eq(emiPlans.userId, userId), eq(emiPlans.cardAccountId, id))),
    db.delete(nudgeLog).where(and(eq(nudgeLog.userId, userId), eq(nudgeLog.cardAccountId, id))),
    db.delete(accounts).where(and(eq(accounts.userId, userId), eq(accounts.id, id))),
  ]);
}

export interface MergeResult {
  /** Entries that now belong to the target account. */
  movedEntries: number;
  /** Transfers between the two accounts, removed because they would have become transfers to itself. */
  removedTransfers: number;
}

/**
 * Moves every entry of one account into another of the same kind, adds its opening figure to the target's,
 * and removes it. Transfers between the two cancel out and are removed, so balances stay exactly as they were.
 * The target keeps its own name, limit and statement days, so card statements follow the target's cycle.
 */
export async function mergeAccount(db: Db, userId: string, fromId: string, intoId: string): Promise<MergeResult> {
  if (fromId === intoId) throw invalid("intoId", "Choose a different account to merge into");
  const [from, into] = await Promise.all([getAccount(db, userId, fromId), getAccount(db, userId, intoId)]);
  if (!from || !into) throw new NotFoundError("Account not found");
  if (from.kind !== into.kind) throw invalid("intoId", "A bank account can only be merged into a bank account, and a card into a card");
  if (into.archivedAt) throw invalid("intoId", "That account is archived");

  const between = and(
    eq(transactions.userId, userId),
    or(
      and(eq(transactions.accountId, fromId), eq(transactions.toAccountId, intoId)),
      and(eq(transactions.accountId, intoId), eq(transactions.toAccountId, fromId)),
    ),
  );
  const [live] = await db.select({ n: count() }).from(transactions).where(and(between, isNull(transactions.deletedAt)));
  const removedTransfers = live?.n ?? 0;
  const movedEntries = (await countAccountEntries(db, userId, fromId)) - removedTransfers;

  const addOpening =
    from.kind === "bank"
      ? { openingBalancePaise: sql`${accounts.openingBalancePaise} + ${from.openingBalancePaise}` }
      : { openingOutstandingPaise: sql`${accounts.openingOutstandingPaise} + ${from.openingOutstandingPaise}` };

  await db.batch([
    db.delete(transactions).where(between),
    db.update(transactions).set({ accountId: intoId }).where(and(eq(transactions.userId, userId), eq(transactions.accountId, fromId))),
    db.update(transactions).set({ toAccountId: intoId }).where(and(eq(transactions.userId, userId), eq(transactions.toAccountId, fromId))),
    db.update(accounts).set(addOpening).where(and(eq(accounts.userId, userId), eq(accounts.id, intoId))),
    db.update(holds).set({ accountId: intoId }).where(and(eq(holds.userId, userId), eq(holds.accountId, fromId))),
    db.update(recurringRules).set({ accountId: intoId }).where(and(eq(recurringRules.userId, userId), eq(recurringRules.accountId, fromId))),
    db.update(debts).set({ accountId: intoId }).where(and(eq(debts.userId, userId), eq(debts.accountId, fromId))),
    db.update(debtPayments).set({ accountId: intoId }).where(and(eq(debtPayments.userId, userId), eq(debtPayments.accountId, fromId))),
    // Plans move with their card; from then on their instalments follow the target card's statement day.
    db.update(emiPlans).set({ cardAccountId: intoId }).where(and(eq(emiPlans.userId, userId), eq(emiPlans.cardAccountId, fromId))),
    db.delete(nudgeLog).where(and(eq(nudgeLog.userId, userId), eq(nudgeLog.cardAccountId, fromId))),
    db.delete(accounts).where(and(eq(accounts.userId, userId), eq(accounts.id, fromId))),
  ]);
  return { movedEntries, removedTransfers };
}

/**
 * Archiving hides an account from lists and from new transactions; history stays.
 * A card that still owes money cannot be archived, since archived accounts drop out of safe-to-spend.
 */
export async function setArchived(
  db: Db,
  userId: string,
  id: string,
  archived: boolean,
  today: IstDate,
): Promise<AccountDto> {
  const current = await accountDto(db, userId, id, today);
  if (archived && current.kind === "card" && current.outstandingPaise !== 0) {
    throw new ConflictError("This card still has an outstanding balance; pay it off before archiving");
  }
  if (archived) {
    const [repeating] = await db.select({ n: count() }).from(recurringRules).where(and(eq(recurringRules.userId, userId), eq(recurringRules.accountId, id), isNull(recurringRules.pausedAt)));
    if ((repeating?.n ?? 0) > 0) throw new ConflictError("Something recurring still uses this account; pause or move it before archiving");
  }
  if (archived && current.kind === "card" && current.emiToComePaise > 0) {
    throw new ConflictError("This card still has EMI instalments to come; close the plan before archiving");
  }
  await db
    .update(accounts)
    .set({ archivedAt: archived ? nowIso() : null })
    .where(and(eq(accounts.userId, userId), eq(accounts.id, id)));
  return accountDto(db, userId, id, today);
}

