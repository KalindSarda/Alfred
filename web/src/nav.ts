import { viewFromSearch as moneyView } from "./accountsView";
import { type PlanTab, planTabFromSearch } from "./planView";
import { type Hub, hubOf } from "./routes";
import { type TrendsView, trendsViewFromSearch } from "./trendsView";

/**
 * Every screen in one tree: the sidebar, the phone's menu and the tests all read it, so a screen added here shows up in all of
 * them. Each item is its own address; where a page has several views, `view` says which one the item opens.
 */
export interface NavItem {
  id: string;
  label: string;
  /** The address it opens, including any "?view=". */
  to: string;
  path: string;
  /** Shown under a heading of this name, indented (the sidebar's second level). */
  under?: string;
  view?: { of: "plan"; is: PlanTab } | { of: "money"; is: string } | { of: "trends"; is: TrendsView };
}

export type NavIcon = "home" | "transactions" | "accounts" | "budgets" | "grid";

export interface NavSection {
  hub: Hub;
  label: string;
  icon: NavIcon;
  items: NavItem[];
}

const plan = (id: PlanTab, label: string): NavItem => ({ id, label, to: id === "month" ? "/plan" : `/plan?view=${id}`, path: "/plan", view: { of: "plan", is: id } });
const money = (id: string, label: string, view: string): NavItem => ({ id, label, to: view === "accounts" ? "/money" : `/money?view=${view}`, path: "/money", view: { of: "money", is: view } });

export const NAV: NavSection[] = [
  { hub: "today", label: "Home", icon: "home", items: [{ id: "today", label: "Home", to: "/", path: "/" }] },
  {
    hub: "activity",
    label: "Activity",
    icon: "transactions",
    items: [
      { id: "entries", label: "Entries", to: "/activity", path: "/activity" },
      { id: "trends", label: "Spending", to: "/trends", path: "/trends", under: "Trends", view: { of: "trends", is: "spending" } },
      { id: "wealth", label: "Wealth", to: "/trends?view=wealth", path: "/trends", under: "Trends", view: { of: "trends", is: "wealth" } },
    ],
  },
  {
    hub: "money",
    label: "Money",
    icon: "accounts",
    items: [money("accounts", "Accounts", "accounts"), money("commitments", "Commitments", "commitments"), money("investments", "Investments", "investments")],
  },
  {
    hub: "plan",
    label: "Plan",
    icon: "budgets",
    // The three tabs of the Plan page; the old ?view=budgets, goals and so on still open the tab that holds them.
    items: [plan("month", "This month"), plan("safety", "Safety net"), plan("future", "Future")],
  },
  {
    hub: "you",
    label: "You",
    icon: "grid",
    items: [
      { id: "features", label: "All features", to: "/you", path: "/you" },
      { id: "settings", label: "Settings", to: "/settings", path: "/settings" },
      { id: "categories", label: "Categories", to: "/categories", path: "/categories" },
      { id: "tour", label: "Tour", to: "/tour", path: "/tour" },
    ],
  },
];

/** Whether an item is the screen showing: the same page and, when the page has views, the same view. */
export function isActiveItem(item: NavItem, path: string, search: string): boolean {
  if (item.path !== path) return false;
  if (!item.view) return true;
  if (item.view.of === "trends") return trendsViewFromSearch(search) === item.view.is;
  return (item.view.of === "plan" ? planTabFromSearch(search) : moneyView(search)) === item.view.is;
}

/** The name of the screen showing (its sidebar label), or `fallback` when the address is not in the tree. */
export function screenTitle(path: string, search: string, fallback: string): string {
  return NAV.flatMap((s) => s.items).find((i) => isActiveItem(i, path, search))?.label ?? fallback;
}

/** The section a page belongs to. */
export const sectionOf = (path: string): NavSection => NAV.find((s) => s.hub === hubOf(path)) ?? (NAV[0] as NavSection);
