import { describe, expect, it } from "vitest";
import {
  clearNewEntryDraft,
  hasDraftContent,
  loadNewEntryDraft,
  type NewEntryDraft,
  saveNewEntryDraft,
  titleForType,
} from "../../web/src/newEntryDraft";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

describe("newEntryDraft", () => {
  it("maps each of the five types to its v6 heading", () => {
    expect(titleForType("expense")).toBe("What did you spend?");
    expect(titleForType("income")).toBe("What came in?");
    expect(titleForType("transfer")).toBe("What did you move?");
    expect(titleForType("bill_payment")).toBe("Which card bill?");
    expect(titleForType("investment")).toBe("What did you invest in?");
  });

  it("saves, restores, and clears non-empty drafts", () => {
    const store = memoryStorage();
    const draft: NewEntryDraft = {
      type: "expense",
      line: "450 swiggy hdfc",
      amount: "450",
      date: "2026-12-01",
      accountId: "a1",
      toAccountId: "",
      categoryId: "c1",
      merchant: "Swiggy",
      note: "",
      holdingId: "",
      countsFor: "",
    };
    saveNewEntryDraft(draft, store);
    expect(loadNewEntryDraft(store)).toEqual(draft);

    clearNewEntryDraft(store);
    expect(loadNewEntryDraft(store)).toBeNull();
  });

  it("does not persist empty drafts", () => {
    const store = memoryStorage();
    const empty: NewEntryDraft = {
      type: "expense",
      line: "",
      amount: "",
      date: "2026-12-01",
      accountId: "a1",
      toAccountId: "",
      categoryId: "",
      merchant: "",
      note: "",
      holdingId: "",
      countsFor: "",
    };
    expect(hasDraftContent(empty)).toBe(false);
    saveNewEntryDraft(empty, store);
    expect(loadNewEntryDraft(store)).toBeNull();
  });
});
