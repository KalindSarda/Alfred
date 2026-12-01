import type { TxnType } from "./api";

export const NEW_ENTRY_DRAFT_KEY = "alfred.newEntryDraft";

export interface NewEntryDraft {
  type: TxnType;
  line: string;
  amount: string;
  date: string;
  accountId: string;
  toAccountId: string;
  categoryId: string;
  merchant: string;
  note: string;
  holdingId: string;
  countsFor: string;
}

export const TYPE_META: { value: TxnType; label: string; title: string }[] = [
  { value: "expense", label: "Spent", title: "What did you spend?" },
  { value: "income", label: "Came in", title: "What came in?" },
  { value: "transfer", label: "Moved", title: "What did you move?" },
  { value: "bill_payment", label: "Pay bill", title: "Which card bill?" },
  { value: "investment", label: "Invest", title: "What did you invest in?" },
];

export function titleForType(type: TxnType): string {
  return TYPE_META.find((t) => t.value === type)?.title ?? "New transaction";
}

export function hasDraftContent(d: Partial<NewEntryDraft>): boolean {
  return Boolean(
    d.line?.trim() ||
      d.amount?.trim() ||
      d.merchant?.trim() ||
      d.note?.trim() ||
      d.categoryId ||
      d.toAccountId ||
      d.holdingId ||
      d.countsFor,
  );
}

export function loadNewEntryDraft(storage?: Pick<Storage, "getItem">): NewEntryDraft | null {
  try {
    const store = storage ?? (typeof sessionStorage !== "undefined" ? sessionStorage : undefined);
    const raw = store?.getItem(NEW_ENTRY_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<NewEntryDraft>;
    if (!parsed || typeof parsed !== "object" || !parsed.type) return null;
    if (!hasDraftContent(parsed)) return null;
    return {
      type: parsed.type,
      line: parsed.line ?? "",
      amount: parsed.amount ?? "",
      date: parsed.date ?? "",
      accountId: parsed.accountId ?? "",
      toAccountId: parsed.toAccountId ?? "",
      categoryId: parsed.categoryId ?? "",
      merchant: parsed.merchant ?? "",
      note: parsed.note ?? "",
      holdingId: parsed.holdingId ?? "",
      countsFor: parsed.countsFor ?? "",
    };
  } catch {
    return null;
  }
}

export function saveNewEntryDraft(draft: NewEntryDraft, storage?: Pick<Storage, "setItem" | "removeItem">): void {
  try {
    const store = storage ?? (typeof sessionStorage !== "undefined" ? sessionStorage : undefined);
    if (!store) return;
    if (!hasDraftContent(draft)) {
      store.removeItem(NEW_ENTRY_DRAFT_KEY);
      return;
    }
    store.setItem(NEW_ENTRY_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // ignore storage errors
  }
}

export function clearNewEntryDraft(storage?: Pick<Storage, "removeItem">): void {
  try {
    const store = storage ?? (typeof sessionStorage !== "undefined" ? sessionStorage : undefined);
    store?.removeItem(NEW_ENTRY_DRAFT_KEY);
  } catch {
    // ignore storage errors
  }
}
