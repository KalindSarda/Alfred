import { type QueryClient, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { type Account, ApiError, type BalanceOverview, type Briefing, type Budgets, type Cashflow, type Category, type CommitmentsView, type DailySpend, type EntryHints, type EmergencyFund, type FireView, type InvestmentAccountsOverview, type LadderView, type SpendByAccount, type MoneyHealth, type TransferView, type ProtectionView, type Runway, type HoldingKind, type Allowance, type HoldingsOverview, type InvestmentTrend, type Partner, type PriceStatus, type LoansOverview, type DebtsOverview, type EmiPlan, type GoalsOverview, type NetWorthPoint, type Hold, type Me, type MonthlyView, type RecurringRule, type Settings, type Summary, type Transaction, api } from "./api";
import { type TxnFilters, toApiParams } from "./filters";

export const useMe = () =>
  useQuery({
    queryKey: ["me"],
    queryFn: async (): Promise<Me | null> => {
      try {
        return await api.get<Me>("/api/me");
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 60_000,
    retry: false,
  });

const accountsQuery = (includeArchived: boolean) => ({
  queryKey: ["accounts", { includeArchived }],
  queryFn: () => api.get<{ items: Account[]; overview: BalanceOverview }>(`/api/accounts?includeArchived=${includeArchived}`),
});

export const useAccounts = (includeArchived = false) =>
  useQuery({ ...accountsQuery(includeArchived), select: (r) => r.items });

/** Totals across active accounts: banks, cards owed, net worth. Shares the accounts request. */
export const useBalanceOverview = () => useQuery({ ...accountsQuery(false), select: (r) => r.overview });

export const useCategories = () =>
  useQuery({
    queryKey: ["categories"],
    queryFn: async () => (await api.get<{ items: Category[] }>("/api/categories")).items,
    staleTime: 5 * 60_000,
  });

/** How the last full month (or this one so far) looked. */
export const useMoneyHealth = (period: "last" | "current") =>
  useQuery({ queryKey: ["money-health", period], queryFn: () => api.get<MoneyHealth>(`/api/money-health?period=${period}`) });

/** The next-step ladder, and what could move into the emergency fund. */
export const useLadder = () => useQuery({ queryKey: ["ladder"], queryFn: () => api.get<LadderView>("/api/ladder") });
export const useTransferSuggestion = () => useQuery({ queryKey: ["transfer-suggestion"], queryFn: () => api.get<TransferView>("/api/transfer-suggestion") });

/** Where health and life cover stands. */
export const useProtection = () => useQuery({ queryKey: ["protection"], queryFn: () => api.get<ProtectionView>("/api/protection") });

/** Where financial independence stands. */
export const useFire = () => useQuery({ queryKey: ["fire"], queryFn: () => api.get<FireView>("/api/fire") });

/** Where the emergency fund stands. */
export const useEmergencyFund = () => useQuery({ queryKey: ["emergency-fund"], queryFn: () => api.get<EmergencyFund>("/api/emergency-fund") });

/** How many months the bank money would last at essential spending. */
export const useRunway = () => useQuery({ queryKey: ["runway"], queryFn: () => api.get<Runway>("/api/runway") });

/** What is coming before the next salary, and what is free to spend after it. */
export const useCommitments = () => useQuery({ queryKey: ["commitments"], queryFn: () => api.get<CommitmentsView>("/api/commitments") });

/** The person's kinds of investment, built-in and their own. */
export const useHoldingKinds = () =>
  useQuery({
    queryKey: ["holding-kinds"],
    queryFn: async () => (await api.get<{ items: HoldingKind[] }>("/api/holding-kinds")).items,
    staleTime: 5 * 60_000,
  });

export const useSummary = (period: string) =>
  useQuery({
    queryKey: ["summary", period],
    queryFn: () => api.get<Summary>(`/api/dashboard/summary?period=${period}`),
  });

export const useCashflow = (period: string, groupBy: "category" | "merchant" = "category") =>
  useQuery({
    queryKey: ["cashflow", period, groupBy],
    queryFn: () => api.get<Cashflow>(`/api/dashboard/cashflow?period=${period}&groupBy=${groupBy}`),
  });

export const useCashflowByCategory = (period: string, categoryId: string | null) =>
  useQuery({
    queryKey: ["cashflow", period, "merchant", categoryId],
    queryFn: () => api.get<Cashflow>(`/api/dashboard/cashflow?period=${period}&groupBy=merchant&categoryId=${encodeURIComponent(categoryId!)}`),
    enabled: categoryId !== null,
  });

export const useDailySpending = (from: string, to: string) =>
  useQuery({
    queryKey: ["daily-spending", from, to],
    queryFn: () => api.get<DailySpend>(`/api/dashboard/daily?from=${from}&to=${to}`),
  });

export const useDrafts = () =>
  useQuery({
    queryKey: ["drafts"],
    queryFn: async () => (await api.get<{ items: Transaction[] }>("/api/transactions?status=draft&limit=20")).items,
  });

export const useBriefing = () =>
  useQuery({ queryKey: ["briefing"], queryFn: () => api.get<Briefing>("/api/alfred/briefing"), staleTime: 60_000 });

/** Everything Alfred can say, including the worked-out lines: fetched only when "Full brief" is opened. */
export const useFullBrief = (enabled: boolean) =>
  useQuery({ queryKey: ["brief"], queryFn: () => api.get<Briefing>("/api/alfred/brief"), enabled, staleTime: 60_000 });

export const useBudgets = () => useQuery({ queryKey: ["budgets"], queryFn: () => api.get<Budgets>("/api/budgets") });

/** Recurring rules, running ones first. */
export const useRecurring = () =>
  useQuery({ queryKey: ["recurring"], queryFn: async () => (await api.get<{ items: RecurringRule[] }>("/api/recurring")).items });

/** Card EMI plans, running ones first. */
export const useEmiPlans = () =>
  useQuery({ queryKey: ["emi"], queryFn: async () => (await api.get<{ items: EmiPlan[] }>("/api/emi-plans")).items });

/** Money blocked for IPO applications and the like; active ones only. */
export const useHolds = () =>
  useQuery({ queryKey: ["holds"], queryFn: async () => (await api.get<{ items: Hold[] }>("/api/holds")).items });

/** Money lent and borrowed, grouped by person; settled loans only when asked for. */
export const useDebts = (status: "open" | "all" = "open") =>
  useQuery({ queryKey: ["debts", status], queryFn: () => api.get<DebtsOverview>(`/api/debts?status=${status}`) });

/** Savings goals; the active ones, or every one when asked. */
export const useGoals = (status: "active" | "all" = "active") =>
  useQuery({ queryKey: ["goals", status], queryFn: () => api.get<GoalsOverview>(`/api/goals?status=${status}`) });

/** The signed-in person's settings (month start day and so on). */
export const useSettings = () => useQuery({ queryKey: ["settings"], queryFn: () => api.get<Settings>("/api/settings") });

/** Income and spending for each of the last few months, and what moved this month. */
export const useMonthly = (months = 6, startDay = 1) =>
  useQuery({ queryKey: ["monthly", months, startDay], queryFn: () => api.get<MonthlyView>(`/api/dashboard/monthly?months=${months}&startDay=${startDay}`) });

/** Net worth at each month end, oldest first. */
export const useNetWorthTrend = (months = 12) =>
  useQuery({ queryKey: ["networth", months], queryFn: async () => (await api.get<{ points: NetWorthPoint[] }>(`/api/dashboard/networth?months=${months}`)).points });

/** What adding an entry can learn from the past: a merchant's usual category and account, and recently used accounts. */
export const useEntryHints = () =>
  useQuery({ queryKey: ["hints"], queryFn: () => api.get<EntryHints>("/api/entry-hints"), staleTime: 60_000 });

/** Investments: active ones, or every one when asked for. */
export const useHoldings = (status: "active" | "all" = "active") =>
  useQuery({ queryKey: ["holdings", status], queryFn: () => api.get<HoldingsOverview>(`/api/holdings?status=${status}`) });

/** What your investments were worth and what you put in, over the last weeks or months. */
export const useInvestmentTrend = (range: "3m" | "1y" | "all") => useQuery({ queryKey: ["investment-trend", range], queryFn: () => api.get<InvestmentTrend>(`/api/investment-trend?range=${range}`) });

/** When prices were last fetched, and how many investments follow a feed. */
export const usePriceStatus = () => useQuery({ queryKey: ["price-status"], queryFn: () => api.get<PriceStatus>("/api/prices/status") });

/** The weekly allowance, the pace of the period, the no-spend streak and the money to move first. */
export const useAllowance = () => useQuery({ queryKey: ["allowance"], queryFn: () => api.get<Allowance>("/api/allowance") });

/** The other people in your shared investments, with what you hold with each. */
export const usePartners = () => useQuery({ queryKey: ["partners"], queryFn: async () => (await api.get<{ people: Partner[] }>("/api/partners")).people });

/** What each account spent in a period (the month so far by default), against the matching earlier stretch. */
export const useSpendByAccount = (period = "cycle") => useQuery({ queryKey: ["spend-by-account", period], queryFn: () => api.get<SpendByAccount>(`/api/dashboard/spend-by-account?period=${period}`) });

/** The person's broker accounts with what each holds. */
export const useInvestmentAccounts = (includeArchived = false) =>
  useQuery({ queryKey: ["investment-accounts", includeArchived], queryFn: () => api.get<InvestmentAccountsOverview>(`/api/investment-accounts${includeArchived ? "?includeArchived=true" : ""}`) });

/** Bank loans: active ones, or every one when asked for. */
export const useLoans = (status: "active" | "all" = "active") =>
  useQuery({ queryKey: ["loans", status], queryFn: () => api.get<LoansOverview>(`/api/loans?status=${status}`) });

export interface ReviewCounts {
  uncategorizedCount: number;
  draftCount: number;
}

/** Entries needing attention; drives the badge on the Transactions navigation item. */
export const useReviewCounts = (enabled = true) =>
  useQuery({
    queryKey: ["review"],
    queryFn: () => api.get<ReviewCounts>("/api/dashboard/review"),
    enabled,
    staleTime: 15_000,
  });

export interface TransactionPage {
  items: Transaction[];
  nextCursor: string | null;
  totals: { count: number; incomePaise: number; expensePaise: number };
}

export const useTransactions = (filters: TxnFilters) =>
  useInfiniteQuery({
    queryKey: ["transactions", filters],
    initialPageParam: "",
    queryFn: ({ pageParam }) => {
      const params = toApiParams(filters);
      params.set("limit", "30");
      if (pageParam) params.set("cursor", pageParam);
      return api.get<TransactionPage>(`/api/transactions?${params}`);
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

/** After any change to money data, everything derived from it is stale. */
export function useRefreshMoney() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["transactions"] }),
      client.invalidateQueries({ queryKey: ["accounts"] }),
      client.invalidateQueries({ queryKey: ["summary"] }),
      client.invalidateQueries({ queryKey: ["cashflow"] }),
      client.invalidateQueries({ queryKey: ["daily-spending"] }),
      client.invalidateQueries({ queryKey: ["drafts"] }),
      client.invalidateQueries({ queryKey: ["briefing"] }),
      client.invalidateQueries({ queryKey: ["budgets"] }),
      client.invalidateQueries({ queryKey: ["holds"] }),
      client.invalidateQueries({ queryKey: ["emi"] }),
      client.invalidateQueries({ queryKey: ["recurring"] }),
      client.invalidateQueries({ queryKey: ["debts"] }),
      client.invalidateQueries({ queryKey: ["goals"] }),
      client.invalidateQueries({ queryKey: ["holdings"] }),
      client.invalidateQueries({ queryKey: ["partners"] }),
      client.invalidateQueries({ queryKey: ["allowance"] }),
      client.invalidateQueries({ queryKey: ["price-status"] }),
      client.invalidateQueries({ queryKey: ["investment-trend"] }),
      client.invalidateQueries({ queryKey: ["holding-kinds"] }),
      client.invalidateQueries({ queryKey: ["commitments"] }),
      client.invalidateQueries({ queryKey: ["runway"] }),
      client.invalidateQueries({ queryKey: ["money-health"] }),
      client.invalidateQueries({ queryKey: ["emergency-fund"] }),
      client.invalidateQueries({ queryKey: ["fire"] }),
      client.invalidateQueries({ queryKey: ["investment-accounts"] }),
      client.invalidateQueries({ queryKey: ["spend-by-account"] }),
      client.invalidateQueries({ queryKey: ["ladder"] }),
      client.invalidateQueries({ queryKey: ["transfer-suggestion"] }),
      client.invalidateQueries({ queryKey: ["loans"] }),
      client.invalidateQueries({ queryKey: ["hints"] }),
      client.invalidateQueries({ queryKey: ["networth"] }),
      client.invalidateQueries({ queryKey: ["review"] }),
    ]);
}

/**
 * Ends the local session after the server has ended it (sign out, account deleted). The "me" answer becomes
 * null first so the app re-renders to the login screen at once; clearing the whole cache instead would detach
 * the query the app is watching, and the screen would stay put until a refresh.
 */
export function endSession(client: QueryClient): void {
  client.setQueryData(["me"], null);
  client.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
}
