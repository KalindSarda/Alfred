/** The Plan page has an overview and views for what you set up ahead of time and how you are doing, switched by "?view=" in the address so links can point at any. */
export type PlanView = "overview" | "budgets" | "recurring" | "goals" | "foundations" | "protection";

export type PlanTab = "month" | "safety" | "future";

const VIEWS: readonly PlanView[] = ["budgets", "recurring", "goals", "foundations", "protection"];

export function viewFromSearch(search: string): PlanView {
  const view = new URLSearchParams(search).get("view");
  return VIEWS.find((v) => v === view) ?? "overview";
}

/** Maps both new (?view=month|safety|future) and legacy (?view=budgets|recurring|goals|foundations|protection) into the 3 Daylight v6 tabs. */
export function planTabFromSearch(search: string): PlanTab {
  const raw = new URLSearchParams(search).get("view");
  if (raw === "safety" || raw === "foundations" || raw === "protection") return "safety";
  if (raw === "future" || raw === "goals") return "future";
  return "month";
}

export const searchForPlanTab = (tab: PlanTab): string => (tab === "month" ? "" : `?view=${tab}`);

/** The query string for a view; the overview needs none. */
export const searchForView = (view: PlanView): string => (view === "overview" ? "" : `?view=${view}`);

/** Where a link to a view goes. */
export const planPath = (view: PlanView): string => `/plan${searchForView(view)}`;
