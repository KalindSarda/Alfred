import { describe, expect, it } from "vitest";
import { planTabFromSearch, searchForPlanTab } from "../../web/src/planView";

describe("planTabFromSearch", () => {
  it("maps new and legacy query views into month, safety, and future", () => {
    expect(planTabFromSearch("")).toBe("month");
    expect(planTabFromSearch("?view=budgets")).toBe("month");
    expect(planTabFromSearch("?view=recurring")).toBe("month");
    expect(planTabFromSearch("?view=safety")).toBe("safety");
    expect(planTabFromSearch("?view=foundations")).toBe("safety");
    expect(planTabFromSearch("?view=protection")).toBe("safety");
    expect(planTabFromSearch("?view=future")).toBe("future");
    expect(planTabFromSearch("?view=goals")).toBe("future");
    expect(searchForPlanTab("month")).toBe("");
    expect(searchForPlanTab("safety")).toBe("?view=safety");
  });
});
