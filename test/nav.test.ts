import { describe, expect, it } from "vitest";
import { isActiveItem, NAV, screenTitle, sectionOf } from "../web/src/nav";
import { HUB_PATHS, isNarrowPage, redirectFor } from "../web/src/routes";

const items = NAV.flatMap((s) => s.items);
const split = (to: string) => {
  const url = new URL(to, "https://x.test");
  return { path: url.pathname, search: url.search };
};

describe("the navigation tree", () => {
  it("has unique ids and addresses, and none is an old address that redirects", () => {
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    expect(new Set(items.map((i) => i.to)).size).toBe(items.length);
    for (const i of items) {
      const { path, search } = split(i.to);
      expect(path, i.id).toBe(i.path);
      expect(redirectFor(path, search, ""), i.id).toBeNull();
    }
  });

  it("opens each section on its own hub's address", () => {
    for (const s of NAV) expect(s.items[0]?.to, s.hub).toBe(HUB_PATHS[s.hub]);
  });

  it("marks exactly one item as the screen showing, for every address in the tree", () => {
    for (const i of items) {
      const { path, search } = split(i.to);
      const active = items.filter((o) => isActiveItem(o, path, search));
      expect(active.map((a) => a.id), i.to).toEqual([i.id]);
    }
  });

  it("falls back to the first view of a page when the address names none or an unknown one", () => {
    const active = (to: string) => {
      const { path, search } = split(to);
      return items.filter((o) => isActiveItem(o, path, search)).map((a) => a.id);
    };
    expect(active("/plan?view=nonsense")).toEqual(["month"]);
    expect(active("/money?view=other")).toEqual(["accounts"]);
  });

  it("puts every page under the section it belongs to", () => {
    expect(sectionOf("/trends").hub).toBe("activity");
    expect(sectionOf("/settings").hub).toBe("you");
    expect(sectionOf("/categories").hub).toBe("you");
    expect(sectionOf("/plan").hub).toBe("plan");
    expect(sectionOf("/something-else").hub).toBe("today");
  });

  it("names the screen showing by its own label, with a fallback for an address not in the tree", () => {
    for (const i of items) {
      const { path, search } = split(i.to);
      expect(screenTitle(path, search, "?"), i.to).toBe(i.label);
    }
    expect(screenTitle("/plan", "?view=goals", "Plan")).toBe("Future");
    expect(screenTitle("/money", "?view=bogus", "Money")).toBe("Accounts");
    expect(screenTitle("/nowhere", "", "Fallback")).toBe("Fallback");
  });
});

describe("the Plan items", () => {
  const active = (to: string) => {
    const { path, search } = split(to);
    return items.filter((o) => isActiveItem(o, path, search)).map((a) => a.id);
  };

  it("are This month, Safety net and Future", () => {
    expect(NAV.find((s) => s.hub === "plan")?.items.map((i) => [i.label, i.to])).toEqual([
      ["This month", "/plan"],
      ["Safety net", "/plan?view=safety"],
      ["Future", "/plan?view=future"],
    ]);
  });

  it("keep the old ?view= links working: each opens the tab that holds it", () => {
    expect(active("/plan?view=budgets")).toEqual(["month"]);
    expect(active("/plan?view=recurring")).toEqual(["month"]);
    expect(active("/plan?view=foundations")).toEqual(["safety"]);
    expect(active("/plan?view=protection")).toEqual(["safety"]);
    expect(active("/plan?view=goals")).toEqual(["future"]);
    expect(active("/plan?view=future")).toEqual(["future"]);
    expect(active("/plan")).toEqual(["month"]);
  });
});

describe("page width", () => {
  it("caps Activity, Trends, Settings, Categories and Tour; everything else uses the full width", () => {
    for (const p of ["/activity", "/trends", "/settings", "/categories", "/tour"]) expect(isNarrowPage(p), p).toBe(true);
    for (const p of ["/", "/money", "/plan", "/you"]) expect(isNarrowPage(p), p).toBe(false);
  });
});
