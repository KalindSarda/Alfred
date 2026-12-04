import { type CSSProperties, type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { layoutMosaic, type MosaicItem, SURFACE_HEX, TAIL_KEY, type Tile, tileLabel } from "../mosaic";
import { isDark } from "../theme";

const TILT_MAX = 14;

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Money drawn as things you can touch (design system 5.2): a squarified mosaic whose tile areas are shares. Small tiles
 * show less, tiny ones only a value, and a hidden list repeats every tile for a screen reader. A tile with `children` opens
 * one level down, with a "‹ All" way back; any other tile calls `onOpen`. Dragging tilts it a little, then it springs back.
 * Used in three places only: Home's month, Money > Accounts and Money > Investments.
 */
export function Mosaic({
  items,
  label,
  height = 320,
  rootLabel = "All",
  onOpen,
  className = "",
}: {
  items: readonly MosaicItem[];
  /** What the mosaic shows, for a screen reader: "Where November's money went". */
  label: string;
  height?: number;
  rootLabel?: string;
  onOpen?: (item: MosaicItem) => void;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [path, setPath] = useState<MosaicItem[]>([]);
  const dark = isDark();

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    setWidth(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(([entry]) => setWidth(Math.round(entry?.contentRect.width ?? el.clientWidth)));
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);

  // The items on show: the top level, or the children of the tile drilled into.
  const here = path.length > 0 ? ((path[path.length - 1] as MosaicItem).children ?? []) : items;
  // A drill-in colours its tiles as steps of the parent's colour, lighter as they get smaller.
  const shown = useMemo<MosaicItem[]>(() => {
    if (path.length === 0) return [...here];
    const parent = path[path.length - 1] as MosaicItem;
    const sorted = [...here].sort((a, b) => b.paise - a.paise);
    // The folded tail is a mix of different categories, so each keeps its own colour; holdings in a broker are shades of it.
    if (parent.key === TAIL_KEY) return sorted;
    return sorted.map((c, i) => ({ ...c, color: parent.color, shade: Math.min(i, 4) }));
  }, [here, path]);
  const tiles = useMemo(() => layoutMosaic(shown, width, height, { surfaceHex: dark ? SURFACE_HEX.dark : SURFACE_HEX.light, groupTail: path.length === 0 }), [shown, width, height, dark, path.length]);

  // Tilt: while pressed and dragging, lean up to 14 degrees toward the pointer, then spring back.
  const pressed = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);
  const tilt = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = pressed.current;
    const el = event.currentTarget;
    if (!start) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) moved.current = true;
    if (reduced() || !moved.current) return;
    const r = el.getBoundingClientRect();
    const dx = ((event.clientX - r.left) / r.width - 0.5) * 2;
    const dy = ((event.clientY - r.top) / r.height - 0.5) * 2;
    el.style.transition = "none";
    el.style.transform = `perspective(900px) rotateX(${(-dy * TILT_MAX).toFixed(1)}deg) rotateY(${(dx * TILT_MAX).toFixed(1)}deg)`;
  };
  const release = (event: ReactPointerEvent<HTMLDivElement>) => {
    pressed.current = null;
    const el = event.currentTarget;
    el.style.transition = "transform 500ms cubic-bezier(.2,1.3,.4,1)";
    el.style.transform = "";
    // The click that follows a drag must not open a tile.
    window.setTimeout(() => (moved.current = false), 0);
  };

  const open = (t: Tile) => {
    if (moved.current) return;
    if (t.item.children && t.item.children.length > 0) setPath([...path, t.item]);
    else onOpen?.(t.item);
  };

  return (
    <div className={className}>
      {path.length > 0 && (
        <div className="mb-2 flex items-center gap-2 text-sm font-bold">
          <button type="button" onClick={() => setPath(path.slice(0, -1))} className="flex min-h-11 items-center rounded-xl bg-chip px-3 text-accent">
            ‹ {path.length > 1 ? (path[path.length - 2] as MosaicItem).label : rootLabel}
          </button>
          <span className="text-soft">{(path[path.length - 1] as MosaicItem).label}</span>
        </div>
      )}
      <div
        ref={box}
        role="group"
        aria-label={label}
        style={{ height, touchAction: "pan-y" }}
        className="relative w-full rounded-[26px]"
        onPointerDown={(e) => {
          pressed.current = { x: e.clientX, y: e.clientY };
          moved.current = false;
        }}
        onPointerMove={tilt}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
      >
        {tiles.map((t, i) => {
          const style: CSSProperties = {
            left: t.rect.x,
            top: t.rect.y,
            width: t.rect.w,
            height: t.rect.h,
            animationDelay: `${i * 45}ms`,
            ...(t.item.variant === "plain" || !t.item.variant ? { background: t.css, color: t.ink === "white" ? "var(--on-fill-white)" : "var(--on-fill-ink)" } : {}),
          };
          const klass = `mosaic-tile absolute overflow-hidden rounded-[18px] text-left ${t.item.variant === "kept" ? "mosaic-kept" : t.item.variant === "owe" ? "mosaic-owe" : ""}`;
          const body = (
            <span className="flex h-full w-full flex-col justify-between p-2 leading-tight">
              {t.fit !== "tiny" && <span className="truncate text-[13px] font-bold">{t.item.label}</span>}
              <span className="amt font-extrabold" style={{ fontSize: t.fontPx }}>
                {t.text}
              </span>
              {t.fit === "full" &&
                (t.item.subTone === "over" ? (
                  <span
                    className={`w-fit max-w-full truncate rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      t.ink === "white" ? "bg-[var(--on-fill-white)] text-[var(--on-fill-ink)]" : "bg-[var(--on-fill-ink)] text-[var(--on-fill-white)]"
                    }`}
                  >{t.item.sub}</span>
                ) : (
                  <span className="truncate text-[11.5px] font-bold opacity-80">{t.item.sub ?? `${Math.round(t.pct)}%`}</span>
                ))}
            </span>
          );
          // A tiny tile only shows its value and cannot be tapped; the hidden list below still names it.
          if (t.fit === "tiny") {
            return (
              <div key={t.key} aria-hidden="true" style={style} className={klass}>
                {body}
              </div>
            );
          }
          return (
            <button key={t.key} type="button" aria-label={tileLabel(t.item, t.pct)} style={style} className={`${klass} cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`} onClick={() => open(t)}>
              {body}
            </button>
          );
        })}
      </div>
      <ul className="sr-only" aria-label={`${label}, as a list`}>
        {tiles.map((t) => (
          <li key={t.key}>{tileLabel(t.item, t.pct)}</li>
        ))}
      </ul>
    </div>
  );
}
