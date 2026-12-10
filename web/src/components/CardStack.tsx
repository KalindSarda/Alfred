import { useEffect, useRef, useState } from "react";
import { cardFillPct, swatchFor } from "../accountsModel";
import type { CardAccount } from "../api";
import { rupees, rupeesCompact, shortDate } from "../format";

/**
 * Credit card face (design system §5.3): aspect 1.7:1, radius 18px, user-chosen swatch/gradient,
 * name, •• last4, utilisation bar (owed + EMIs to come / limit), owed amount, and due/limit context.
 */
export function CardFace({
  card,
  mini = false,
  onClick,
}: {
  card: CardAccount;
  mini?: boolean;
  onClick?: () => void;
}) {
  const sw = swatchFor(card.color, "indigo");
  const fill = cardFillPct(card);
  const textTone = sw.darkText ? "text-ink" : "text-white";
  const subTone = sw.darkText ? "text-ink/75" : "text-white/80";
  const trackBg = sw.darkText ? "bg-ink/20" : "bg-white/25";
  const barBg = fill >= 80 ? "bg-bad-fill" : sw.darkText ? "bg-ink" : "bg-white";

  if (mini) {
    return (
      <div
        className={`relative flex h-[58px] w-[96px] shrink-0 flex-col justify-between overflow-hidden rounded-xl p-2 ${textTone}`}
        style={{ background: sw.cssBg }}
      >
        <div className="cardface-sheen pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative flex items-center justify-between gap-1 text-[10px] font-bold">
          <span className="truncate">{card.name}</span>
        </div>
        <div className={`relative h-1 w-full overflow-hidden rounded-full ${trackBg}`}>
          <div className={`h-full rounded-full ${barBg}`} style={{ width: `${fill}%` }} />
        </div>
        <div className="relative flex items-center justify-between text-[10px] font-bold">
          <span className="amt">{rupeesCompact(card.outstandingPaise)}</span>
          {card.last4 && <span className={subTone}>••{card.last4}</span>}
        </div>
      </div>
    );
  }

  const content = (
    <div
      className={`relative flex aspect-[1.7/1] w-full flex-col justify-between overflow-hidden rounded-[18px] p-5 text-left shadow-sm ${textTone}`}
      style={{ background: sw.cssBg }}
    >
      <div className="cardface-sheen pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="relative flex items-baseline justify-between gap-2">
        <span className="truncate text-base font-extrabold">{card.name}</span>
        <span className={`shrink-0 text-xs font-bold ${subTone}`}>
          {card.last4 ? `•• ${card.last4}` : "Card"}
          {card.archived ? " · archived" : ""}
        </span>
      </div>

      <div className="relative space-y-2">
        <div className={`h-1.5 w-full overflow-hidden rounded-full ${trackBg}`}>
          <div className={`h-full rounded-full ${barBg}`} style={{ width: `${fill}%` }} />
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-display amt text-2xl font-extrabold">{rupees(card.outstandingPaise)}</span>
          <span className={`text-xs font-semibold ${subTone}`}>
            {card.outstandingPaise > 0
              ? `due ${shortDate(card.nextDueDate)} · ${fill}% used`
              : `nothing owed · limit ${rupeesCompact(card.creditLimitPaise)}`}
          </span>
        </div>
      </div>
    </div>
  );

  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className="block w-full rounded-[18px] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {content}
    </button>
  ) : (
    content
  );
}

/** True when the person has asked their phone for less motion. */
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * The cards, stacked: each one offset 48px so every name shows. Tapping the stack opens the grid of all cards over the page; one
 * card on its own opens its edit sheet straight away.
 */
export function CardStack({ cards, onEdit }: { cards: CardAccount[]; onEdit: (card: CardAccount) => void }) {
  const [open, setOpen] = useState(false);
  if (cards.length === 0) return null;

  if (cards.length === 1) return <CardFace card={cards[0] as CardAccount} onClick={() => onEdit(cards[0] as CardAccount)} />;

  return (
    <>
      <div className="relative" style={{ paddingBottom: `${(cards.length - 1) * 48}px` }}>
        {cards.map((c, idx) => (
          <div
            key={c.id}
            style={idx === 0 ? { position: "relative", zIndex: idx + 1 } : { position: "absolute", inset: "0 0 auto 0", transform: `translateY(${idx * 48}px)`, zIndex: idx + 1 }}
          >
            <CardFace card={c} onClick={() => setOpen(true)} />
          </div>
        ))}
      </div>
      <p className="mt-1 text-center text-xs text-soft">Tap the stack to see all {cards.length}</p>
      {open && <CardGrid cards={cards} onClose={() => setOpen(false)} onEdit={onEdit} />}
    </>
  );
}

/** Every card in a grid over a dimmed, blurred page. Choosing one turns it over, then opens its edit sheet. */
function CardGrid({ cards, onClose, onEdit }: { cards: CardAccount[]; onClose: () => void; onEdit: (card: CardAccount) => void }) {
  const [turning, setTurning] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", key);
      document.body.style.overflow = before;
      window.clearTimeout(timer.current);
    };
  }, [onClose]);

  const choose = (card: CardAccount) => {
    if (turning) return;
    if (reducedMotion()) {
      onClose();
      onEdit(card);
      return;
    }
    setTurning(card.id);
    timer.current = window.setTimeout(() => {
      onClose();
      onEdit(card);
    }, 320);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Your cards"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-scrim p-4 backdrop-blur-md"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-3xl space-y-4 py-6" style={{ perspective: "1200px" }} onClick={(e) => e.target === e.currentTarget && onClose()}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-extrabold text-white">Your cards</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex size-11 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30">
            <span aria-hidden="true" className="text-xl leading-none">×</span>
          </button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {cards.map((c) => (
            <div key={c.id} className="space-y-1.5">
              <div
                className="transition-transform duration-300 ease-in motion-reduce:transition-none"
                style={{ transform: turning === c.id ? "rotateY(90deg) scale(1.05)" : "none", opacity: turning && turning !== c.id ? 0.4 : 1 }}
              >
                <CardFace card={c} onClick={() => choose(c)} />
              </div>
              <p className="px-1 text-xs text-white/85">
                Statement <strong className="amt">{rupees(c.statementOutstandingPaise)}</strong>
                {" · "}Unbilled <strong className="amt">{rupees(c.unbilledPaise)}</strong>
                {c.emiToComePaise > 0 && (
                  <>
                    {" · "}EMIs <strong className="amt">{rupees(c.emiToComePaise)}</strong>
                  </>
                )}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
