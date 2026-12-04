/** Trends has two halves, switched by "?view=" so each keeps its own address: where the money went, and how wealth is growing. */
export type TrendsView = "spending" | "wealth";

export const trendsViewFromSearch = (search: string): TrendsView => (new URLSearchParams(search).get("view") === "wealth" ? "wealth" : "spending");

export const searchForTrendsView = (view: TrendsView): string => (view === "wealth" ? "?view=wealth" : "");
