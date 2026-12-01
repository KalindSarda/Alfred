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

/**
 * Spreading card stack (design system §5.3): collapsed cards offset 48px each; tapping spreads them
 * with a spring to show statement due, unbilled, and EMIs to come; "Stack up" collapses.
 */
export function CardStack({
  cards,
  spread,
  onToggleSpread,
  onEdit,
}: {
  cards: CardAccount[];
  spread: boolean;
  onToggleSpread: (next: boolean) => void;
  onEdit: (card: CardAccount) => void;
}) {
  if (cards.length === 0) return null;

  if (!spread && cards.length > 1) {
    return (
      <div className="space-y-2.5">
        <div className="relative" style={{ paddingBottom: `${(cards.length - 1) * 48}px` }}>
          {cards.map((c, idx) => (
            <div
              key={c.id}
              className="transition-transform duration-500 ease-[cubic-bezier(.2,1.3,.4,1)]"
              style={
                idx === 0
                  ? { position: "relative", zIndex: idx + 1 }
                  : { position: "absolute", inset: "0 0 auto 0", transform: `translateY(${idx * 48}px)`, zIndex: idx + 1 }
              }
            >
              <CardFace card={c} onClick={() => onToggleSpread(true)} />
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => onToggleSpread(true)}
          className="flex min-h-11 w-full items-center justify-center rounded-xl bg-chip text-xs font-bold text-accent hover:bg-field"
        >
          {cards.length} cards · tap to spread out
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {cards.map((c) => (
        <div key={c.id} className="space-y-2">
          <CardFace card={c} onClick={() => onEdit(c)} />
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-soft">
            <span>
              Statement <strong className="amt text-ink">{rupees(c.statementOutstandingPaise)}</strong>
              {" · "}Unbilled <strong className="amt text-ink">{rupees(c.unbilledPaise)}</strong>
              {c.emiToComePaise > 0 && (
                <>
                  {" · "}EMIs <strong className="amt text-ink">{rupees(c.emiToComePaise)}</strong>
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() => onEdit(c)}
              className="min-h-9 font-bold text-accent hover:underline"
            >
              Edit ›
            </button>
          </div>
        </div>
      ))}
      {cards.length > 1 && (
        <button
          type="button"
          onClick={() => onToggleSpread(false)}
          className="flex min-h-11 w-full items-center justify-center rounded-xl bg-chip text-xs font-bold text-soft hover:text-ink"
        >
          Stack up
        </button>
      )}
    </div>
  );
}
