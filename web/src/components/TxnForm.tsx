import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { addDays } from "../../../src/domain/dates";
import { parsePaise } from "../../../src/domain/money";
import { type Transaction, type TxnType, api, describeError } from "../api";
import { newKey, paiseToInput, rupees, rupeesCompact, shortDate, today } from "../format";
import { clearNewEntryDraft, hasDraftContent, loadNewEntryDraft, saveNewEntryDraft, TYPE_META } from "../newEntryDraft";
import { categoryColor } from "../homeModel";
import { defaultAccountId, describeQuickLine, memoryFor, parseQuickLine, quickFailure, topMerchants } from "../quickLine";
import { useAccounts, useCategories, useEntryHints, useHoldings, useRefreshMoney } from "../queries";
import { Orb } from "./Orb";
import { useToast } from "./toast";
import { AmountInput, Button, ErrorText, Sheet, inputClass } from "./ui";

const isMovement = (type: TxnType) => type === "transfer" || type === "bill_payment";
/** Movements and investments are not income or expense, so they have no category. */
const noCategory = (type: TxnType) => isMovement(type) || type === "investment";

type PickerKey = "amount" | "category" | "account" | "toAccount" | "date" | "merchant" | "note" | "holding" | "countsFor" | null;

export function TxnForm({
  initial,
  onDone,
  onTypeChange,
  onDirtyChange,
}: {
  initial?: Transaction;
  onDone: () => void;
  onTypeChange?: (type: TxnType) => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const accountsQuery = useAccounts(true);
  const categoriesQuery = useCategories();
  const refresh = useRefreshMoney();
  const toast = useToast();
  const idempotencyKey = useRef(newKey());
  const lineRef = useRef<HTMLInputElement>(null);
  const hintsQuery = useEntryHints();
  const holdingsQuery = useHoldings("active");
  const hints = hintsQuery.data;

  const restored = useMemo(() => (initial ? null : loadNewEntryDraft()), [initial]);

  const [type, setType] = useState<TxnType>(initial?.type ?? restored?.type ?? "expense");
  const [amount, setAmount] = useState(initial ? paiseToInput(initial.amountPaise) : (restored?.amount ?? ""));
  const [date, setDate] = useState(initial?.txnDate ?? (restored?.date || today()));
  const [accountId, setAccountId] = useState(initial?.accountId ?? restored?.accountId ?? "");
  const [toAccountId, setToAccountId] = useState(initial?.toAccountId ?? restored?.toAccountId ?? "");
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? restored?.categoryId ?? "");
  const [merchant, setMerchant] = useState(initial?.merchant ?? restored?.merchant ?? "");
  const [note, setNote] = useState(initial?.note ?? restored?.note ?? "");
  const [holdingId, setHoldingId] = useState(initial?.holdingId ?? restored?.holdingId ?? "");
  const [countsFor, setCountsFor] = useState(initial?.countsForDate ?? restored?.countsFor ?? "");
  const [line, setLine] = useState(restored?.line ?? "");
  const [lineNote, setLineNote] = useState<{ text: string; problem: boolean } | null>(null);
  const [accountTouched, setAccountTouched] = useState(false);
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [activePicker, setActivePicker] = useState<PickerKey>(initial ? "amount" : null);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    onTypeChange?.(type);
  }, [type, onTypeChange]);

  useEffect(() => {
    if (initial) return;
    const draft = { type, line, amount, date, accountId, toAccountId, categoryId, merchant, note, holdingId, countsFor };
    saveNewEntryDraft(draft);
    onDirtyChange?.(hasDraftContent(draft));
  }, [initial, type, line, amount, date, accountId, toAccountId, categoryId, merchant, note, holdingId, countsFor, onDirtyChange]);

  useEffect(() => {
    if (initial) return;
    const t = window.setTimeout(() => lineRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [initial]);

  const accounts = useMemo(
    () => (accountsQuery.data ?? []).filter((a) => !a.archived || a.id === initial?.accountId || a.id === initial?.toAccountId),
    [accountsQuery.data, initial],
  );
  const categories = useMemo(
    () => (categoriesQuery.data ?? []).filter((c) => c.kind === type && (!c.archived || c.id === initial?.categoryId)),
    [categoriesQuery.data, type, initial],
  );
  const fromOptions = useMemo(() => accounts.filter((a) => !noCategory(type) || a.kind === "bank"), [accounts, type]);
  const toOptions = useMemo(
    () => accounts.filter((a) => (type === "bill_payment" ? a.kind === "card" : a.kind === "bank") && a.id !== accountId),
    [accounts, type, accountId],
  );
  const effectiveAccount = fromOptions.find((a) => a.id === accountId)?.id ?? defaultAccountId(fromOptions, hints?.lastUsedAccountIds ?? []);

  const kindOf = (t: TxnType): "expense" | "income" => (t === "income" ? "income" : "expense");
  const allowedFrom = (t: TxnType) => accounts.filter((a) => !noCategory(t) || a.kind === "bank");

  const onLine = (text: string) => {
    setLine(text);
    if (!text.trim()) return setLineNote(null);
    const result = parseQuickLine(text, type, {
      today: today(),
      accounts: accounts.filter((a) => !a.archived).map((a) => ({ id: a.id, name: a.name, kind: a.kind })),
      categories: (categoriesQuery.data ?? []).filter((c) => !c.archived).map((c) => ({ id: c.id, name: c.name, kind: c.kind })),
      hints,
    });
    if (!result.ok) return setLineNote({ text: quickFailure(result.reason), problem: true });
    const f = result.fill;
    setType(f.type);
    setAmount(paiseToInput(f.amountPaise));
    setDate(f.txnDate);
    setToAccountId(f.toAccountId ?? "");
    setCategoryId(f.categoryId ?? "");
    setCategoryTouched(false);
    setMerchant(f.merchant ?? "");
    const usable = f.accountId && allowedFrom(f.type).some((a) => a.id === f.accountId) ? f.accountId : "";
    setAccountId(usable);
    setAccountTouched(Boolean(usable) && f.accountNamed);
    setLineNote({
      text: describeQuickLine(
        f,
        { accounts: new Map(accounts.map((a) => [a.id, a.name])), categories: new Map((categoriesQuery.data ?? []).map((c) => [c.id, c.name])) },
        today(),
      ),
      problem: false,
    });
  };

  const applyMemory = (name: string, force = false) => {
    if (initial || noCategory(type)) return;
    const memory = memoryFor(name, hints, kindOf(type), categoriesQuery.data ?? []);
    if (!memory) return;
    if (memory.categoryId && (force || !categoryTouched)) setCategoryId(memory.categoryId);
    if ((force || !accountTouched) && allowedFrom(type).some((a) => a.id === memory.accountId)) setAccountId(memory.accountId);
  };

  const comesBack = type === "income" && ["Refunds", "Repaid by others"].includes((categoriesQuery.data ?? []).find((c) => c.id === categoryId)?.name ?? "");

  const save = useMutation({
    mutationFn: () => {
      const paise = parsePaise(amount);
      if (paise === null) throw new Error("Enter an amount like 450 or 450.50");
      const body = {
        type,
        amountPaise: paise,
        txnDate: date,
        accountId: effectiveAccount,
        toAccountId: isMovement(type) ? toAccountId : null,
        categoryId: noCategory(type) || !categoryId ? null : categoryId,
        merchant: merchant.trim() || null,
        note: note.trim() || null,
        holdingId: type === "investment" && holdingId ? holdingId : null,
        countsForDate: comesBack && countsFor ? countsFor : null,
      };
      return initial
        ? api.patch<Transaction>(`/api/transactions/${initial.id}`, body)
        : api.post<Transaction>("/api/transactions", body, { "Idempotency-Key": idempotencyKey.current });
    },
    onSuccess: async (saved) => {
      if (!initial) clearNewEntryDraft();
      await refresh();
      toast.show(initial ? "Saved" : `Added ${rupees(saved.amountPaise)}`);
      onDone();
    },
  });

  const remove = useMutation({
    mutationFn: () => api.del(`/api/transactions/${initial?.id}`),
    onSuccess: async () => {
      const id = initial?.id;
      await refresh();
      onDone();
      toast.show("Deleted", {
        label: "Undo",
        run: () => {
          void api.post(`/api/transactions/${id}/restore`).then(refresh);
        },
      });
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setLocalError("");
    if (!effectiveAccount) return setLocalError("Add an account first (Money tab).");
    if (isMovement(type) && !toAccountId) {
      return setLocalError(type === "bill_payment" ? "Choose the credit card you are paying." : "Choose the account the money goes to.");
    }
    save.mutate();
  };

  const discard = () => {
    clearNewEntryDraft();
    onDirtyChange?.(false);
    onDone();
  };

  const serverError = save.isError ? (save.error instanceof Error && !("status" in save.error) ? save.error.message : describeError(save.error)) : "";
  const openPicker = (k: Exclude<PickerKey, null>) => setActivePicker(k);
  const closePicker = () => setActivePicker(null);

  const pickerTitle: Record<Exclude<PickerKey, null>, string> = {
    amount: "Amount (₹)",
    account: isMovement(type) ? "Pay from" : type === "investment" ? "Paid from" : "Account",
    toAccount: type === "bill_payment" ? "Credit card" : "To account",
    category: "Category",
    date: "Date",
    merchant: type === "investment" ? "What" : "Merchant",
    holding: "Belongs to",
    countsFor: "For spending on",
    note: "Note",
  };

  const selectedAccount = accounts.find((a) => a.id === effectiveAccount);
  const selectedTo = accounts.find((a) => a.id === toAccountId);
  const selectedCategory = categories.find((c) => c.id === categoryId);
  const selectedHolding = (holdingsQuery.data?.holdings ?? []).find((h) => h.id === holdingId);
  const todayDate = today();
  const yesterdayDate = addDays(todayDate, -1);
  const twoDaysAgoDate = addDays(todayDate, -2);
  const dateLabel = date === todayDate ? "Today" : date === yesterdayDate ? "Yesterday" : shortDate(date);
  const parsedPaise = parsePaise(amount);

  const chipClass = (active: boolean, filled = false) =>
    `inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors ${
      active ? "bg-brand text-white" : filled ? "bg-chip text-ink" : "border border-dashed border-line bg-surface text-soft hover:text-ink"
    }`;

  return (
    <form onSubmit={submit} className="space-y-4">
      {!initial && (
        <div className="flex items-center gap-2.5">
          <Orb size={20} state={line.trim() ? "composing" : "working"} speed={line.trim() ? 1 : 0.35} label="Alfred" />
          <span className="text-xs font-semibold text-soft">
            {restored ? (
              <span className="text-accent">Your draft, as you left it.</span>
            ) : (
              "Type a line or tap chips below"
            )}
          </span>
        </div>
      )}

      {/* 5-type selector: Spent · Came in · Moved · Pay bill · Invest */}
      <div role="radiogroup" aria-label="Kind of entry" className="grid grid-cols-5 gap-1 rounded-xl bg-chip p-1">
        {TYPE_META.map((t) => (
          <button
            key={t.value}
            type="button"
            role="radio"
            aria-checked={type === t.value}
            onClick={() => {
              setType(t.value);
              setCategoryId("");
              setCategoryTouched(false);
              setToAccountId("");
              setActivePicker(null);
            }}
            className={`min-h-10 rounded-lg px-1 text-xs font-bold transition-colors ${
              type === t.value ? "bg-brand text-white" : "text-soft hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Quick-line input */}
      {!initial && (
        <div className="space-y-2">
          <input
            className={`${inputClass} text-lg font-semibold`}
            autoComplete="off"
            ref={lineRef}
            enterKeyHint="done"
            placeholder="450 swiggy hdfc yesterday"
            aria-label="Describe the entry in one line"
            value={line}
            onChange={(e) => onLine(e.target.value)}
          />
          {lineNote && (
            <p className={`rounded-xl px-3 py-2 text-xs font-semibold ${lineNote.problem ? "bg-warn-bg text-warn-ink" : "bg-field text-ink"}`} aria-live="polite">
              {lineNote.text}
            </p>
          )}
          {!line && !noCategory(type) && (hints?.merchants.length ?? 0) > 0 && (
            <div className="flex flex-wrap gap-1.5" aria-label="Frequent merchants">
              {topMerchants(hints, 6).map((m) => (
                <button
                  key={m.merchant}
                  type="button"
                  className="min-h-9 rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink hover:bg-chip"
                  onClick={() => {
                    setMerchant(m.merchant);
                    applyMemory(m.merchant, true);
                  }}
                >
                  {m.merchant}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Summary chips — tap any chip to open a pop-up picker with boxes/tiles */}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Entry details">
        <button type="button" onClick={() => openPicker("amount")} className={chipClass(activePicker === "amount", parsedPaise !== null)}>
          <span className="amt">{parsedPaise !== null ? rupees(parsedPaise) : "₹ Amount"}</span>
        </button>

        <button type="button" onClick={() => openPicker("account")} className={chipClass(activePicker === "account", Boolean(selectedAccount))}>
          <span>{isMovement(type) ? `From: ${selectedAccount?.name ?? "Account"}` : selectedAccount?.name ?? "Account"}</span>
        </button>

        {isMovement(type) && (
          <button type="button" onClick={() => openPicker("toAccount")} className={chipClass(activePicker === "toAccount", Boolean(selectedTo))}>
            <span>{selectedTo ? `To: ${selectedTo.name}` : type === "bill_payment" ? "To card" : "To account"}</span>
          </button>
        )}

        {!noCategory(type) && (
          <button type="button" onClick={() => openPicker("category")} className={chipClass(activePicker === "category", Boolean(selectedCategory))}>
            {selectedCategory && (
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ background: `var(--d-${categoryColor(selectedCategory.name)})` }}
                aria-hidden="true"
              />
            )}
            <span>{selectedCategory?.name ?? "Category"}</span>
          </button>
        )}

        <button type="button" onClick={() => openPicker("date")} className={chipClass(activePicker === "date", true)}>
          <span>{dateLabel}</span>
        </button>

        {!isMovement(type) && (
          <button type="button" onClick={() => openPicker("merchant")} className={chipClass(activePicker === "merchant", Boolean(merchant.trim()))}>
            <span>{merchant.trim() || (type === "investment" ? "What" : "Merchant")}</span>
          </button>
        )}

        {type === "investment" && (holdingsQuery.data?.holdings.length ?? 0) > 0 && (
          <button type="button" onClick={() => openPicker("holding")} className={chipClass(activePicker === "holding", Boolean(selectedHolding))}>
            <span>{selectedHolding ? `Holding: ${selectedHolding.name}` : "Belongs to"}</span>
          </button>
        )}

        {comesBack && (
          <button type="button" onClick={() => openPicker("countsFor")} className={chipClass(activePicker === "countsFor", Boolean(countsFor))}>
            <span>{countsFor ? `For ${shortDate(countsFor)}` : "For spending on"}</span>
          </button>
        )}

        <button type="button" onClick={() => openPicker("note")} className={chipClass(activePicker === "note", Boolean(note.trim()))}>
          <span>{note.trim() ? `Note: ${note.trim().slice(0, 18)}${note.trim().length > 18 ? "…" : ""}` : "Add note"}</span>
        </button>
      </div>

      {/* Pop-up picker Sheet (boxes / colour tiles for every option) */}
      {activePicker && (
        <Sheet title={pickerTitle[activePicker]} onClose={closePicker} guard={false}>
          {activePicker === "amount" && (
            <div className="space-y-4">
              <AmountInput
                className={`${inputClass} text-2xl font-extrabold`}
                placeholder="0"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <Button type="button" className="w-full" onClick={closePicker}>
                Done
              </Button>
            </div>
          )}

          {activePicker === "account" && (
            <div className="grid grid-cols-2 gap-2.5">
              {fromOptions.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    setAccountId(a.id);
                    setAccountTouched(true);
                    closePicker();
                  }}
                  className={`flex min-h-[76px] flex-col justify-between rounded-2xl border p-3.5 text-left transition-colors ${
                    effectiveAccount === a.id ? "border-accent bg-brand text-white" : "border-line bg-field text-ink hover:bg-chip"
                  }`}
                >
                  <span className="truncate text-sm font-bold">{a.name}</span>
                  <span className={`amt text-xs font-semibold ${effectiveAccount === a.id ? "text-white/90" : "text-soft"}`}>
                    {a.kind === "card" ? `${rupeesCompact(a.outstandingPaise)} owed` : rupeesCompact(a.balancePaise)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {activePicker === "toAccount" && (
            <div className="grid grid-cols-2 gap-2.5">
              {toOptions
                .filter((a) => a.id !== effectiveAccount)
                .map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      setToAccountId(a.id);
                      closePicker();
                    }}
                    className={`flex min-h-[76px] flex-col justify-between rounded-2xl border p-3.5 text-left transition-colors ${
                      toAccountId === a.id ? "border-accent bg-brand text-white" : "border-line bg-field text-ink hover:bg-chip"
                    }`}
                  >
                    <span className="truncate text-sm font-bold">{a.name}</span>
                    <span className={`amt text-xs font-semibold ${toAccountId === a.id ? "text-white/90" : "text-soft"}`}>
                      {a.kind === "card" ? `${rupeesCompact(a.outstandingPaise)} owed` : rupeesCompact(a.balancePaise)}
                    </span>
                  </button>
                ))}
            </div>
          )}

          {activePicker === "category" && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => {
                  setCategoryId("");
                  setCategoryTouched(true);
                  closePicker();
                }}
                className={`flex min-h-14 items-center gap-2 rounded-2xl border p-3 text-left text-xs font-bold ${
                  !categoryId ? "border-accent bg-brand text-white" : "border-line bg-field text-ink hover:bg-chip"
                }`}
              >
                <span className="size-3 shrink-0 rounded-full bg-soft" aria-hidden="true" />
                <span>Uncategorized</span>
              </button>
              {categories.map((c) => {
                const col = categoryColor(c.name);
                const selected = categoryId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCategoryId(c.id);
                      setCategoryTouched(true);
                      closePicker();
                    }}
                    className={`flex min-h-14 items-center gap-2 rounded-2xl border p-3 text-left text-xs font-bold transition-colors ${
                      selected ? "border-accent bg-brand text-white" : "border-line bg-field text-ink hover:bg-chip"
                    }`}
                  >
                    <span
                      className="size-3 shrink-0 rounded-full"
                      style={{ background: selected ? "var(--surface)" : `var(--d-${col})` }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{c.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {activePicker === "date" && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Today", value: todayDate },
                  { label: "Yesterday", value: yesterdayDate },
                  { label: shortDate(twoDaysAgoDate), value: twoDaysAgoDate },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setDate(opt.value);
                      closePicker();
                    }}
                    className={`min-h-12 rounded-2xl border px-3 text-xs font-bold ${
                      date === opt.value ? "border-accent bg-brand text-white" : "border-line bg-field text-ink hover:bg-chip"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <input className={inputClass} type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
              <Button type="button" className="w-full" onClick={closePicker}>
                Done
              </Button>
            </div>
          )}

          {activePicker === "merchant" && (
            <div className="space-y-3">
              <input
                className={inputClass}
                maxLength={80}
                autoComplete="off"
                autoFocus
                placeholder={type === "investment" ? "e.g. Parag Parikh or IPO" : "Merchant name"}
                value={merchant}
                onChange={(e) => {
                  setMerchant(e.target.value);
                  applyMemory(e.target.value);
                }}
              />
              {!initial && (hints?.merchants.length ?? 0) > 0 && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {topMerchants(hints, 9).map((m) => (
                    <button
                      key={m.merchant}
                      type="button"
                      onClick={() => {
                        setMerchant(m.merchant);
                        applyMemory(m.merchant, true);
                        closePicker();
                      }}
                      className={`min-h-11 truncate rounded-2xl border px-3 text-left text-xs font-bold ${
                        merchant === m.merchant ? "border-accent bg-brand text-white" : "border-line bg-field text-ink hover:bg-chip"
                      }`}
                    >
                      {m.merchant}
                    </button>
                  ))}
                </div>
              )}
              <Button type="button" className="w-full" onClick={closePicker}>
                Done
              </Button>
            </div>
          )}

          {activePicker === "holding" && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setHoldingId("");
                  closePicker();
                }}
                className={`min-h-14 rounded-2xl border p-3 text-left text-xs font-bold ${
                  !holdingId ? "border-accent bg-brand text-white" : "border-line bg-field text-ink hover:bg-chip"
                }`}
              >
                None
              </button>
              {(holdingsQuery.data?.holdings ?? []).map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    setHoldingId(h.id);
                    closePicker();
                  }}
                  className={`min-h-14 truncate rounded-2xl border p-3 text-left text-xs font-bold ${
                    holdingId === h.id ? "border-accent bg-brand text-white" : "border-line bg-field text-ink hover:bg-chip"
                  }`}
                >
                  {h.name}
                </button>
              ))}
            </div>
          )}

          {activePicker === "countsFor" && (
            <div className="space-y-3">
              <input className={inputClass} type="date" value={countsFor} onChange={(e) => setCountsFor(e.target.value)} />
              <p className="text-xs text-soft">Set to the day you spent the money so that month shows true spending.</p>
              <Button type="button" className="w-full" onClick={closePicker}>
                Done
              </Button>
            </div>
          )}

          {activePicker === "note" && (
            <div className="space-y-3">
              <input className={inputClass} maxLength={280} autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note" />
              <Button type="button" className="w-full" onClick={closePicker}>
                Done
              </Button>
            </div>
          )}
        </Sheet>
      )}

      <ErrorText>{localError || serverError || (remove.isError ? describeError(remove.error) : "")}</ErrorText>

      <div className="flex gap-3 pt-1">
        {!initial ? (
          <Button type="button" variant="secondary" onClick={discard}>
            Discard
          </Button>
        ) : (
          <Button type="button" variant="secondary" disabled={remove.isPending} onClick={() => remove.mutate()}>
            Delete
          </Button>
        )}
        <Button type="submit" className="flex-1" disabled={save.isPending || parsedPaise === null}>
          {save.isPending ? "Saving…" : initial ? "Save changes" : "Add"}
        </Button>
      </div>
    </form>
  );
}
