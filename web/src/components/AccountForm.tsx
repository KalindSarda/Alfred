import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { parsePaise } from "../../../src/domain/money";
import { ACCOUNT_SWATCHES, type AccountColorKey, openingFromCurrent, suggestAccountColor, swatchFor } from "../accountsModel";
import { type Account, api, describeError } from "../api";
import { paiseToInput, parseSignedPaise, rupeesCompact } from "../format";
import { useAccounts, useRefreshMoney } from "../queries";
import { useToast } from "./toast";
import { AmountInput, Button, ErrorText, Field, Sheet, Toggle, inputClass } from "./ui";

const entriesText = (n: number) => `${n} ${n === 1 ? "entry" : "entries"}`;

export function AccountForm({ initial, onDone, kind: fixedKind }: { initial?: Account; onDone: () => void; /** Skips the bank/card choice when the caller already knows. */ kind?: "bank" | "card" }) {
  const refresh = useRefreshMoney();
  const client = useQueryClient();
  const toast = useToast();
  const all = useAccounts(true);
  const [kind, setKind] = useState<"bank" | "card">(initial?.kind ?? fixedKind ?? "bank");
  const [name, setName] = useState(initial?.name ?? "");
  const [last4, setLast4] = useState(initial?.last4 ?? "");

  const usedColors = new Set(
    (all.data ?? [])
      .filter((a) => !a.archived && a.id !== initial?.id)
      .map((a) => (a.color as AccountColorKey | null) ?? (a.kind === "card" ? "indigo" : a.isEmergency ? "green" : a.countsTowardSafeToSpend ? "blue" : "graphite")),
  );
  const availableSwatches = ACCOUNT_SWATCHES.filter((sw) => !usedColors.has(sw.key) || sw.key === initial?.color);
  const firstFree = availableSwatches[0]?.key ?? (kind === "card" ? "indigo" : "blue");

  const [color, setColor] = useState<AccountColorKey>((initial?.color as AccountColorKey | null) ?? firstFree);
  const [colorTouched, setColorTouched] = useState(Boolean(initial?.color));
  const [pickingColor, setPickingColor] = useState(false);
  const [opening, setOpening] = useState(initial?.kind === "bank" ? paiseToInput(initial.balancePaise) : "");
  const [counts, setCounts] = useState(initial?.kind === "bank" ? initial.countsTowardSafeToSpend : true);
  const [emergency, setEmergency] = useState(initial?.kind === "bank" ? initial.isEmergency : false);
  const [limit, setLimit] = useState(initial?.kind === "card" ? paiseToInput(initial.creditLimitPaise) : "");
  const [statementDay, setStatementDay] = useState(initial?.kind === "card" ? String(initial.statementDay) : "");
  const [dueDay, setDueDay] = useState(initial?.kind === "card" ? String(initial.dueDay) : "");
  const [outstanding, setOutstanding] = useState(
    initial?.kind === "card" ? paiseToInput(initial.outstandingPaise) : "",
  );
  const [localError, setLocalError] = useState("");

  const onNameChange = (next: string) => {
    setName(next);
    if (!colorTouched) {
      const suggested = suggestAccountColor(next);
      if (suggested && !usedColors.has(suggested)) setColor(suggested);
    }
  };

  const save = useMutation({
    mutationFn: () => {
      const common = { name: name.trim(), last4: last4.trim() || null, color };
      let body: Record<string, unknown>;
      if (kind === "bank") {
        const typed = parseSignedPaise(opening);
        if (typed === null) throw new LocalError("Balance looks wrong. Use a number like 25000 or -1500.");
        const openingBalancePaise = initial?.kind === "bank" ? openingFromCurrent(typed, { balancePaise: initial.balancePaise, openingPaise: initial.openingBalancePaise }) : typed;
        body = { ...common, openingBalancePaise, countsTowardSafeToSpend: counts, isEmergency: emergency };
      } else {
        const creditLimitPaise = parsePaise(limit);
        const typedOwed = parseSignedPaise(outstanding);
        if (creditLimitPaise === null) throw new LocalError("Enter the credit limit, for example 200000.");
        if (typedOwed === null || typedOwed < 0) {
          throw new LocalError("The amount owed must be zero or more.");
        }
        const openingOutstandingPaise = initial?.kind === "card" ? openingFromCurrent(typedOwed, { balancePaise: initial.outstandingPaise, openingPaise: initial.openingOutstandingPaise }) : typedOwed;
        if (openingOutstandingPaise < 0) throw new LocalError("The entries on this card already add up to more than that. Record a payment instead of lowering the amount here.");
        body = {
          ...common,
          creditLimitPaise,
          statementDay: Number(statementDay),
          dueDay: Number(dueDay),
          openingOutstandingPaise,
        };
      }
      return initial ? api.patch(`/api/accounts/${initial.id}`, body) : api.post("/api/accounts", { kind, ...body });
    },
    onSuccess: async () => {
      await refresh();
      toast.show(initial ? "Saved" : "Account added");
      onDone();
    },
  });

  const archive = useMutation({
    mutationFn: () => api.post(`/api/accounts/${initial?.id}/${initial?.archived ? "unarchive" : "archive"}`),
    onSuccess: async () => {
      await refresh();
      await client.invalidateQueries({ queryKey: ["accounts"] });
      onDone();
    },
  });

  const remove = useMutation({
    mutationFn: () => api.del(`/api/accounts/${initial?.id}`),
    onSuccess: async () => {
      await refresh();
      toast.show("Account deleted");
      onDone();
    },
  });

  const [merging, setMerging] = useState(false);
  const [target, setTarget] = useState("");
  const candidates = (all.data ?? []).filter((a) => initial && a.kind === initial.kind && a.id !== initial.id && !a.archived);
  const into = candidates.find((a) => a.id === target);
  const merge = useMutation({
    mutationFn: () => api.post<{ movedEntries: number; removedTransfers: number }>(`/api/accounts/${initial?.id}/merge`, { intoId: target }),
    onSuccess: async (r) => {
      await refresh();
      toast.show(`Merged into ${into?.name ?? "the other account"}. ${entriesText(r.movedEntries)} moved.`);
      onDone();
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setLocalError("");
    save.mutate();
  };

  const error = save.error instanceof LocalError ? save.error.message : save.isError ? describeError(save.error) : "";

  return (
    <form onSubmit={submit} className="space-y-4">
      {!initial && !fixedKind && (
        <div role="radiogroup" aria-label="Account type" className="grid grid-cols-2 gap-1 rounded-xl bg-sunk p-1">
          {(["bank", "card"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              onClick={() => setKind(k)}
              className={`min-h-11 rounded-lg text-sm font-medium ${kind === k ? "bg-card shadow-sm" : "text-soft"}`}
            >
              {k === "bank" ? "Bank account" : "Credit card"}
            </button>
          ))}
        </div>
      )}

      <Field label="Name">
        <input className={inputClass} required maxLength={40} value={name} onChange={(e) => onNameChange(e.target.value)} placeholder={kind === "bank" ? "HDFC Bank" : "HDFC Millennia"} />
      </Field>

      {kind === "card" && (
        <div
          className={`relative flex aspect-[1.9/1] w-full flex-col justify-between overflow-hidden rounded-2xl p-4 shadow-sm ${swatchFor(color).darkText ? "text-ink" : "text-white"}`}
          style={{ background: swatchFor(color).cssBg }}
        >
          <div className="cardface-sheen pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="relative flex items-baseline justify-between text-sm font-extrabold">
            <span className="truncate">{name.trim() || "Your card"}</span>
            <span className="opacity-80">•• {last4 || "0000"}</span>
          </div>
          <div className="relative flex items-baseline justify-between text-xs font-bold opacity-85">
            <span className="amt">{parsePaise(limit) ? `Limit ${rupeesCompact(parsePaise(limit)!)}` : "Credit limit"}</span>
            <span>{swatchFor(color).label}</span>
          </div>
        </div>
      )}

      {initial ? (
        <div className="flex items-center justify-between rounded-xl border border-line bg-field px-3.5 py-2.5">
          <span className="text-sm font-medium text-ink">Colour</span>
          <button
            type="button"
            onClick={() => setPickingColor(true)}
            className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-surface px-3 text-xs font-bold text-ink shadow-sm hover:bg-chip"
          >
            <span className="size-4 rounded-md" style={{ background: swatchFor(color).cssBg }} aria-hidden="true" />
            <span>{swatchFor(color).label}</span>
          </button>
        </div>
      ) : (
        <div>
          <div className="mb-1.5 flex items-baseline justify-between">
            <span className="text-sm font-medium text-ink">Colour ({availableSwatches.length} available)</span>
            {!colorTouched && suggestAccountColor(name) && !usedColors.has(suggestAccountColor(name)!) && (
              <span className="text-xs text-soft">suggested {swatchFor(color).label}</span>
            )}
          </div>
          <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label="Account colour">
            {availableSwatches.map((sw) => (
              <button
                key={sw.key}
                type="button"
                role="radio"
                aria-checked={color === sw.key}
                aria-label={sw.label}
                title={sw.label}
                onClick={() => {
                  setColor(sw.key);
                  setColorTouched(true);
                }}
                className={`h-10 rounded-xl transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  color === sw.key ? "scale-105 ring-2 ring-ink ring-offset-2 ring-offset-surface" : "hover:scale-105"
                }`}
                style={{ background: sw.cssBg }}
              />
            ))}
          </div>
        </div>
      )}

      {pickingColor && (
        <Sheet title="Choose an available colour" onClose={() => setPickingColor(false)} guard={false}>
          <div className="grid grid-cols-3 gap-2.5">
            {availableSwatches.map((sw) => (
              <button
                key={sw.key}
                type="button"
                onClick={() => {
                  setColor(sw.key);
                  setColorTouched(true);
                  setPickingColor(false);
                }}
                className={`flex min-h-14 items-center gap-2.5 rounded-2xl border p-3 text-left text-xs font-bold transition-colors ${
                  color === sw.key ? "border-accent bg-chip text-ink" : "border-line bg-field text-ink hover:bg-chip"
                }`}
              >
                <span className="size-5 shrink-0 rounded-lg" style={{ background: sw.cssBg }} aria-hidden="true" />
                <span>{sw.label}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}

      <Field label="Last 4 digits (optional)" hint="Only the last four digits are ever stored. Never enter a full card or account number.">
        <input className={inputClass} inputMode="numeric" maxLength={4} pattern="\d{4}|" value={last4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, ""))} />
      </Field>

      {kind === "bank" ? (
        <>
          <Field
            label="Current balance (₹)"
            hint={initial ? "What the account holds right now. If you change it, Alfred adjusts the starting figure behind it so your entries stay as they are." : "What the account holds right now. Entries you add from here on are applied on top of it."}
          >
            <AmountInput allowNegative className={inputClass} placeholder="0" value={opening} onChange={(e) => setOpening(e.target.value)} />
          </Field>
          <Toggle label="Count this account toward safe-to-spend" checked={counts} onChange={setCounts} />
          <div>
            <Toggle label="Part of my emergency fund" checked={emergency} onChange={setEmergency} />
            <p className="text-xs text-soft">It is still money in the bank, and still counts toward safe-to-spend if that is on. This only tells Alfred what your fund is made of.</p>
          </div>
        </>
      ) : (
        <>
          <Field label="Credit limit (₹)">
            <AmountInput className={inputClass} required value={limit} onChange={(e) => setLimit(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Statement day">
              <input className={inputClass} type="number" min={1} max={31} required value={statementDay} onChange={(e) => setStatementDay(e.target.value)} />
            </Field>
            <Field label="Payment due day">
              <input className={inputClass} type="number" min={1} max={31} required value={dueDay} onChange={(e) => setDueDay(e.target.value)} />
            </Field>
          </div>
          <p className="-mt-2 text-xs text-soft">
            If the due day is later than the statement day it falls in the same month; otherwise in the next month.
          </p>
          <Field
            label="Currently owed (₹)"
            hint={initial ? "What the card owes right now. If you change it, Alfred adjusts the starting figure behind it so your entries stay as they are." : "Leave empty if you are starting fresh."}
          >
            <AmountInput className={inputClass} placeholder="0" value={outstanding} onChange={(e) => setOutstanding(e.target.value)} />
          </Field>
        </>
      )}

      <ErrorText>
        {localError ||
          error ||
          (archive.isError ? describeError(archive.error) : remove.isError ? describeError(remove.error) : merge.isError ? describeError(merge.error) : "")}
      </ErrorText>

      <div className="flex gap-3">
        <Button type="submit" className="flex-1" disabled={save.isPending}>
          {save.isPending ? "Saving…" : initial ? "Save changes" : "Add account"}
        </Button>
        {initial && (
          <Button type="button" variant="secondary" disabled={archive.isPending} onClick={() => archive.mutate()}>
            {initial.archived ? "Unarchive" : "Archive"}
          </Button>
        )}
      </div>

      {initial && (
        <div className="space-y-3 border-t border-line pt-4">
          <p className="text-sm text-soft">
            {entriesText(initial.entryCount)} use this {initial.kind === "bank" ? "account" : "card"}.
          </p>

          {candidates.length > 0 &&
            (!merging ? (
              <Button type="button" variant="secondary" onClick={() => setMerging(true)}>
                Merge into another {initial.kind === "bank" ? "account" : "card"}…
              </Button>
            ) : (
              <div className="space-y-3">
                <Field label="Merge into">
                  <select className={inputClass} value={target} onChange={(e) => setTarget(e.target.value)}>
                    <option value="">Choose…</option>
                    {candidates.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </Field>
                {into && (
                  <p className="rounded-lg bg-warn-bg px-3 py-2 text-sm text-warn-ink">
                    All entries move to {into.name}, and {initial.name} is removed. Its {initial.kind === "bank" ? "starting balance is added to" : "starting amount owed is added to"} {into.name}, so totals stay the same
                    {initial.archived ? " once it is included again" : ""}. Transfers between the two cancel out and are removed.
                    {initial.kind === "card" ? ` Statements follow ${into.name}'s statement and due days.` : ""} This cannot be undone.
                  </p>
                )}
                <Button type="button" disabled={!into || merge.isPending} onClick={() => merge.mutate()}>
                  Merge and remove {initial.name}
                </Button>
              </div>
            ))}

          {initial.entryCount === 0 ? (
            <Button
              type="button"
              variant="danger"
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm(`Delete ${initial.name}? This cannot be undone.`)) remove.mutate();
              }}
            >
              Delete
            </Button>
          ) : (
            <p className="text-xs text-soft">An account with entries cannot be deleted. Merge it into another, or archive it to hide it.</p>
          )}
        </div>
      )}
    </form>
  );
}

class LocalError extends Error {}
