import { type ButtonHTMLAttributes, type InputHTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type CloseState, closesOnBackdrop, isEntryElement, SWIPE_DISTANCE, swipeOutcome } from "../sheetRules";
import { caretAfter, formatAmountInput, formatRupees } from "../../../src/domain/money";
import { glance } from "../format";

export const inputClass =
  "w-full rounded-xl border border-line bg-card px-3 py-3 text-base text-ink placeholder:text-faint focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30";

type Variant = "primary" | "secondary" | "danger" | "ghost";

const variants: Record<Variant, string> = {
  primary: "bg-brand text-white hover:bg-brand-strong disabled:bg-brand/50",
  secondary:
    "border border-line bg-card text-ink hover:bg-hover",
  danger: "bg-bad-fill text-white hover:opacity-90 disabled:bg-bad-fill/50",
  ghost: "text-soft hover:bg-hover",
};

export function Button({
  variant = "primary",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={`min-h-11 rounded-xl px-4 py-2.5 text-base font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed ${variants[variant]} ${className}`}
      {...rest}
    />
  );
}

export function Field({ label, children, hint, error }: { label: string; children: ReactNode; hint?: string; /** What is wrong with this box, shown under it in place of the hint. */ error?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-ink">{label}</span>
      {children}
      {error ? (
        <span role="alert" className="mt-1 block text-xs font-medium text-bad">
          {error}
        </span>
      ) : (
        hint && <span className="mt-1 block text-xs text-soft">{hint}</span>
      )}
    </label>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-lg bg-bad-bg px-3 py-2 text-sm text-bad">
      {children}
    </p>
  );
}

const surfaceClass = "border border-line bg-card shadow-sm";

/** `surface={false}` leaves the background to the caller; Tailwind utility order, not class order, decides conflicts. */
export function Card({
  children,
  className = "",
  surface = true,
  pad = "p-4",
  id,
}: {
  children: ReactNode;
  /** Lets a link point at this card ("#lent"); the page scrolls to it. */
  id?: string;
  className?: string;
  surface?: boolean;
  /** Padding utilities. Passed separately because two padding classes on one element conflict by CSS order. */
  pad?: string;
}) {
  return (
    <section id={id} className={`min-w-0 scroll-mt-4 rounded-2xl ${pad} ${surface ? surfaceClass : ""} ${className}`}>
      {children}
    </section>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A bottom sheet on a phone (grabber, swipe down to close), a centred dialog from 768 px up. It traps focus, returns it to
 * whatever opened it, and closes on Escape or the X. Tapping outside it or swiping it down closes it only while nothing has
 * been typed in it: a half-written form is never thrown away by a stray tap (`guard={false}` turns that off for a sheet that is
 * only a picker or a search; `dirty` lets a caller say the form has changes that are not typed into a box).
 * `origin` (a point on screen, usually the centre of the button that opened it) makes it grow out of that point; it is skipped
 * when the person asks for reduced motion.
 */
export function Sheet({
  title,
  onClose,
  children,
  wide = false,
  dirty = false,
  guard = true,
  origin = null,
  blur = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  dirty?: boolean;
  guard?: boolean;
  origin?: { x: number; y: number } | null;
  /** Blur the page behind, as the card grid does, so opening a card looks the same however you got there. */
  blur?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const touched = useRef(false);
  const pressedOutside = useRef(false);
  const latest = useRef({ dirty, guard });
  latest.current = { dirty, guard };
  // Read when the tap or swipe happens: typing changes `touched` without drawing the sheet again.
  const current = (): CloseState => ({ ...latest.current, touched: touched.current });

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const el = panel.current;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (el && !el.contains(document.activeElement)) el.focus();
    if (el && origin && !reducedMotion()) {
      const box = el.getBoundingClientRect();
      const at = `${Math.round(origin.x - box.left)}px ${Math.round(origin.y - box.top)}px`;
      el.animate([{ clipPath: `circle(0px at ${at})` }, { clipPath: `circle(150vmax at ${at})` }], { duration: 500, easing: "cubic-bezier(.3,.9,.2,1)" });
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
      if (opener?.isConnected) opener.focus();
    };
    // Runs once per opening; `origin` and the close callback are read as they were then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const trapTab = (event: ReactKeyboardEvent) => {
    if (event.key !== "Tab" || !panel.current) return;
    const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null);
    if (items.length === 0) {
      event.preventDefault();
      panel.current.focus();
      return;
    }
    const first = items[0] as HTMLElement;
    const last = items[items.length - 1] as HTMLElement;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === panel.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const nudge = () => {
    if (!reducedMotion()) panel.current?.animate([{ transform: "scale(1)" }, { transform: "scale(1.012)" }, { transform: "scale(1)" }], { duration: 220, easing: "ease-out" });
  };

  // Swipe down on the grabber and title to close (a phone only; the dialog on a desktop has no grabber).
  const drag = useRef<{ startY: number; lastY: number; lastT: number; speed: number } | null>(null);
  const onDragStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    drag.current = { startY: event.clientY, lastY: event.clientY, lastT: event.timeStamp, speed: 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
    if (panel.current) panel.current.style.transition = "";
  };
  const onDragMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || !panel.current) return;
    const dy = Math.max(0, event.clientY - d.startY);
    const dt = Math.max(1, event.timeStamp - d.lastT);
    d.speed = (event.clientY - d.lastY) / dt;
    d.lastY = event.clientY;
    d.lastT = event.timeStamp;
    panel.current.style.transform = `translateY(${dy}px)`;
  };
  const onDragEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    const el = panel.current;
    if (!d || !el) return;
    const dy = Math.max(0, event.clientY - d.startY);
    const outcome = swipeOutcome({ dy, speed: d.speed }, current());
    if (outcome === "close") {
      el.style.transition = "transform 200ms cubic-bezier(.2,.8,.2,1)";
      el.style.transform = "translateY(100%)";
      window.setTimeout(() => close.current(), reducedMotion() ? 0 : 180);
    } else {
      el.style.transition = "transform 350ms cubic-bezier(.2,1.3,.4,1)";
      el.style.transform = "";
      if (dy >= SWIPE_DISTANCE) nudge();
    }
  };

  return (
    <div
      className={`sheet-scrim fixed inset-0 z-50 flex items-end justify-center bg-scrim md:items-center ${blur ? "backdrop-blur-md" : ""}`}
      onPointerDown={(e) => {
        pressedOutside.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const outside = pressedOutside.current && e.target === e.currentTarget;
        pressedOutside.current = false;
        if (!outside) return;
        if (closesOnBackdrop(current())) close.current();
        else nudge();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onKeyDown={trapTab}
        onInput={(e) => {
          if (isEntryElement(e.target as HTMLElement)) touched.current = true;
        }}
        onChange={(e) => {
          if (isEntryElement(e.target as HTMLElement)) touched.current = true;
        }}
        className={`sheet-panel max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-bg px-5 pb-8 shadow-xl focus:outline-none md:rounded-3xl md:pb-6 ${wide ? "md:max-w-5xl" : "md:max-w-md"}`}
      >
        <div className="sticky top-0 z-10 -mx-5 touch-none bg-bg px-5 pt-2 md:touch-auto" onPointerDown={onDragStart} onPointerMove={onDragMove} onPointerUp={onDragEnd} onPointerCancel={onDragEnd}>
          <div aria-hidden="true" className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-line md:hidden" />
          <div className="mb-3 flex items-center justify-between md:pt-3">
            <h2 className="text-lg font-extrabold">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="flex size-11 items-center justify-center rounded-full text-soft hover:bg-hover">
              ✕
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <p role="status" className="py-8 text-center text-sm text-soft">
      {label}…
    </p>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line p-8 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-2 text-sm text-soft">{children}</div>}
    </div>
  );
}

const icons: Record<string, ReactNode> = {
  home: (
    <>
      <path d="M3 11l9-8 9 8" />
      <path d="M5 10v10h5v-6h4v6h5V10" />
    </>
  ),
  cashflow: (
    <>
      <polyline points="3 17 9 11 13 15 21 7" />
      <polyline points="14 7 21 7 21 14" />
    </>
  ),
  transactions: (
    <>
      <line x1="8" y1="6" x2="21" y2="6" />
      <line x1="8" y1="12" x2="21" y2="12" />
      <line x1="8" y1="18" x2="21" y2="18" />
      <line x1="3" y1="6" x2="3.01" y2="6" />
      <line x1="3" y1="12" x2="3.01" y2="12" />
      <line x1="3" y1="18" x2="3.01" y2="18" />
    </>
  ),
  budgets: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  accounts: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <line x1="2" y1="10" x2="22" y2="10" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <line x1="21" y1="21" x2="16.5" y2="16.5" />
    </>
  ),
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  plus: (
    <>
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </>
  ),
  shield: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
  sunrise: (
    <>
      <path d="M17 18a5 5 0 0 0-10 0" />
      <line x1="12" y1="2" x2="12" y2="9" />
      <line x1="4.22" y1="10.22" x2="5.64" y2="11.64" />
      <line x1="1" y1="18" x2="3" y2="18" />
      <line x1="21" y1="18" x2="23" y2="18" />
      <line x1="18.36" y1="11.64" x2="19.78" y2="10.22" />
      <line x1="23" y1="22" x2="1" y2="22" />
      <polyline points="8 6 12 2 16 6" />
    </>
  ),
  heart: <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />,
  pie: (
    <>
      <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
      <path d="M22 12A10 10 0 0 0 12 2v10z" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
    </>
  ),
  repeat: (
    <>
      <polyline points="17 1 21 5 17 9" />
      <path d="M3 11V9a4 4 0 0 1 4-4h14" />
      <polyline points="7 23 3 19 7 15" />
      <path d="M21 13v2a4 4 0 0 1-4 4H3" />
    </>
  ),
};

export function Icon({ name, className = "size-6" }: { name: keyof typeof icons; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {icons[name]}
    </svg>
  );
}

/**
 * A rupee figure for a glance: "₹74.5K", "₹1.5L". Tapping or clicking it (or Enter or Space) swaps it for the exact figure and
 * back; on desktop the exact figure is also the hover title, and a screen reader always hears it. A figure that is already
 * exact (₹649) is plain text. It carries `.amt`, so hide-amounts blurs it. Do not use it inside a button or a link: a tile or row
 * that opens something shows `glance()` as text, and the exact figure is in what it opens.
 */
export function Amount({ paise, className = "" }: { paise: number; className?: string }) {
  const [exact, setExact] = useState(false);
  const full = formatRupees(paise);
  const short = glance(paise);
  if (short === full) return <span className={`amt ${className}`}>{full}</span>;
  const toggle = () => setExact((v) => !v);
  return (
    <span
      role="button"
      tabIndex={0}
      title={full}
      aria-label={full}
      aria-pressed={exact}
      className={`amt cursor-pointer ${className}`}
      onClick={(e) => {
        e.stopPropagation();
        toggle();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          toggle();
        }
      }}
    >
      {exact ? full : short}
    </span>
  );
}

/**
 * An on/off switch (v6 style) over a real checkbox with role="switch", so keyboards, screen readers and form behaviour are the
 * browser's own. Off is a grey track with a 2 px border (3 to 1 or better against the page); on is the accent fill.
 */
export function Toggle({ label, checked, onChange, className = "" }: { label: ReactNode; checked: boolean; onChange: (checked: boolean) => void; className?: string }) {
  return (
    <label className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-medium text-ink ${className}`}>
      <span>{label}</span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="relative h-[31px] w-[51px] shrink-0 cursor-pointer appearance-none rounded-full border-2 border-soft bg-field transition-colors checked:border-accent-fill checked:bg-accent-fill after:absolute after:top-px after:left-px after:size-[23px] after:rounded-full after:bg-soft after:transition-transform after:content-[''] checked:after:translate-x-5 checked:after:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none motion-reduce:after:transition-none"
      />
    </label>
  );
}

/**
 * A box for a rupee amount that groups the digits the Indian way as they are typed (1234567 becomes 12,34,567), keeps up to
 * two decimals, and keeps the caret beside the digit being typed. A drop-in for an input: callers read `e.target.value`, which
 * is the grouped text, and the amount parsers already ignore the commas. For quantities, percentages and days use a plain input.
 */
export function AmountInput({ allowNegative = false, onChange, ...rest }: InputHTMLAttributes<HTMLInputElement> & { allowNegative?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (caret.current !== null && el && document.activeElement === el) el.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });
  return (
    <input
      ref={ref}
      inputMode="decimal"
      autoComplete="off"
      {...rest}
      onChange={(e) => {
        const el = e.target;
        const typed = el.value.slice(0, el.selectionStart ?? el.value.length).replace(/[^0-9.]/g, "").length;
        const formatted = formatAmountInput(el.value, allowNegative);
        if (formatted !== el.value) el.value = formatted;
        const at = caretAfter(formatted, typed);
        el.setSelectionRange(at, at);
        caret.current = at;
        onChange?.(e);
      }}
    />
  );
}

/** A small chevron that points down and turns over when `open`, for things that expand in place. */
export function Chevron({ open, className = "" }: { open: boolean; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""} ${className}`}
    >
      <path d="M3.5 6l4.5 4.5L12.5 6" />
    </svg>
  );
}
