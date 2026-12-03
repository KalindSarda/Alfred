import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { type CardAccount, type RankedCard, type StatementAnalysis, type StatementSettled, api, describeError } from "../api";
import { rupeesToPaise } from "../filters";
import { rupees, shortDate } from "../format";
import { useAccounts, useRefreshMoney } from "../queries";
import { CardFace } from "./CardStack";
import { useToast } from "./toast";
import { AmountInput, Button, Card, ErrorText, Field, Sheet, inputClass } from "./ui";

/** Which card to use today for a purchase: mini card faces reordered by days-to-pay (design system §5.3). */
export function BestCard() {
  const [amount, setAmount] = useState("");
  const paise = rupeesToPaise(amount);
  const accounts = useAccounts();
  const cardById = new Map((accounts.data ?? []).filter((a): a is CardAccount => a.kind === "card").map((c) => [c.id, c]));
  const ranked = useQuery({
    queryKey: ["card-float", paise ?? 1],
    queryFn: async () => (await api.get<{ items: RankedCard[] }>(`/api/cards/float?amountPaise=${paise ?? 1}`)).items,
  });
  const cards = ranked.data ?? [];
  const best = cards.find((c) => c.fits);

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-extrabold">Which card today?</h2>
        <label className="flex items-center gap-1 rounded-xl border border-line bg-field px-2.5 py-1.5 text-sm font-bold">
          <span className="text-soft">₹</span>
          <AmountInput
            className="w-20 bg-transparent text-right text-sm font-bold text-ink placeholder:text-soft focus:outline-none"
            autoComplete="off"
            placeholder="amount"
            aria-label="Purchase amount in rupees"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
      </div>
      <ul className="divide-y divide-line">
        {cards.map((c, idx) => {
          const fullCard = cardById.get(c.id);
          return (
            <li key={c.id} className={`flex min-h-16 items-center gap-3 py-2.5 transition-opacity ${c.fits ? "" : "opacity-45"}`}>
              {fullCard && <CardFace card={fullCard} mini />}
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate font-bold">{idx === 0 && c.fits ? "Use this one" : c.fits ? c.name : "Not enough room"}</span>
                  {idx === 0 && c.fits && (
                    <span className="rounded-full bg-good-fill px-2.5 py-0.5 text-[11px] font-extrabold text-good-fill-ink">best</span>
                  )}
                </span>
                <span className="block text-xs text-soft">
                  {c.days} days before you pay · bill due {shortDate(c.dueDate)}
                  {!c.fits && ` · only ${rupees(Math.max(0, c.availableCreditPaise))} left`}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      {best?.waitDate && best.waitDays !== null && (
        <p className="rounded-xl bg-field px-3 py-2 text-sm">
          If it can wait until {shortDate(best.waitDate)}, the day after its statement, {best.name} would give {best.waitDays} days instead of {best.days}.
        </p>
      )}
    </Card>
  );
}

/** Compares a card statement's total with what Alfred expected, says what the gap might be, and can book it. */
export function StatementCheckSheet({ cards, onClose }: { cards: CardAccount[]; onClose: () => void }) {
  const refresh = useRefreshMoney();
  const toast = useToast();
  const [cardId, setCardId] = useState(cards[0]?.id ?? "");
  const [typed, setTyped] = useState("");
  const [analysis, setAnalysis] = useState<StatementAnalysis | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const facts = useQuery({ queryKey: ["statement-facts", cardId], queryFn: () => api.get<StatementAnalysis["facts"]>(`/api/cards/statement?cardId=${cardId}`), enabled: cardId !== "" });

  const compare = async () => {
    const paise = rupeesToPaise(typed);
    if (paise === null) return setError("Enter the total amount due on the statement, such as 20988.76.");
    setBusy(true);
    setError("");
    try {
      setAnalysis(await api.post<StatementAnalysis>("/api/cards/statement", { cardId, billedPaise: paise }));
    } catch (e) {
      setError(describeError(e));
    }
    setBusy(false);
  };

  const book = async () => {
    if (!analysis) return;
    setBusy(true);
    setError("");
    try {
      const done = await api.post<StatementSettled>("/api/cards/statement/settle", { cardId, billedPaise: analysis.billedPaise });
      await refresh();
      toast.show(done.kind === null ? "Already matches." : `Booked ${rupees(done.bookedPaise)} on ${done.cardName}.`);
      onClose();
    } catch (e) {
      setError(describeError(e));
      setBusy(false);
    }
  };

  const diff = analysis?.differencePaise ?? 0;
  const label = analysis?.bookAs === "fee" ? `Add ${rupees(Math.abs(diff))} as Fees & Charges` : analysis?.bookAs === "spending" ? `Add ${rupees(Math.abs(diff))} as unlogged spending` : `Add ${rupees(Math.abs(diff))} as a credit`;

  return (
    <Sheet title="Check a statement" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void compare();
        }}
      >
        <Field label="Card">
          <select
            className={inputClass}
            value={cardId}
            onChange={(e) => {
              setCardId(e.target.value);
              setAnalysis(null);
            }}
          >
            {cards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        {facts.data && (
          <p className="text-sm text-soft">
            Its last statement was on {shortDate(facts.data.statementDate)}, with the bill due {shortDate(facts.data.dueDate)}. Alfred makes the total {rupees(facts.data.expectedPaise)}.
          </p>
        )}
        <Field label="Total amount due on the statement (₹)">
          <AmountInput
            className={inputClass}
           
            autoComplete="off"
            autoFocus
            placeholder="20988.76"
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
              setAnalysis(null);
            }}
          />
        </Field>
        {!analysis && (
          <Button type="submit" className="w-full" disabled={busy}>
            Compare
          </Button>
        )}
      </form>

      {analysis && (
        <div className="mt-4 space-y-3">
          <p className="rounded-lg bg-sunk px-3 py-2 text-sm">{analysis.reason}</p>
          {analysis.bookAs !== null && (
            <Button className="w-full" disabled={busy} onClick={() => void book()}>
              {label}
            </Button>
          )}
          <Button variant="secondary" className="w-full" onClick={onClose}>
            {analysis.bookAs === null ? "Close" : "Leave it"}
          </Button>
        </div>
      )}
      <ErrorText>{error}</ErrorText>
    </Sheet>
  );
}
