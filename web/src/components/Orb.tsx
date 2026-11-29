import { useEffect, useRef } from "react";
import { MODE_FRAMES, type OrbState, resolvePreset } from "../vendor/thinking-orbs/engine";
import { isDark, onSchemeChange } from "../theme";

export type { OrbState };

/** Alfred's moments and the orb animation that shows each (design system 5.1). */
export const ORB_MOMENTS = {
  calm: { state: "working", speed: 0.35 },
  writing: { state: "composing", speed: 1 },
  prices: { state: "searching", speed: 1 },
  statement: { state: "solving", speed: 1 },
  linking: { state: "connecting", speed: 1 },
  listening: { state: "listening", speed: 1 },
  parsing: { state: "composing", speed: 1 },
} as const satisfies Record<string, { state: OrbState; speed: number }>;

type Rgb = [number, number, number];
interface Tint {
  near: Rgb;
  far: Rgb;
  floor: number;
}

/** Dots take a tint by depth: the near ones strong, the far ones paler (design system 5.1). */
export const ORB_TINTS: { light: Tint; dark: Tint } = {
  light: { near: [0, 64, 160], far: [88, 86, 214], floor: 0.1 },
  dark: { near: [190, 215, 255], far: [120, 118, 255], floor: 0.12 },
};

export function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
}

/** How much to fatten the dots: a large orb has room for bolder ones. */
export const orbGrow = (size: number): number => (size >= 160 ? 2.1 : size >= 40 ? 1.15 : 1);

/** The frame shown when motion is reduced, and before the first animation tick. */
const STILL_AT = 0.6;

/** Draws one instant of an orb into a canvas that is already sized for `size` CSS pixels at `dpr`. */
export function paintOrb(ctx: CanvasRenderingContext2D, size: number, dpr: number, state: OrbState, seconds: number, speed: number, tint: Tint): void {
  const { mode, speed: base, opts } = resolvePreset(state, size >= 40 ? 64 : 20);
  const frame = MODE_FRAMES[mode](size, seconds * base * speed, opts);
  const grow = orbGrow(size);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  for (const l of frame.lines) {
    const v = 1 - Math.min(1, Math.max(0, l.white));
    const [r, g, b] = tint.near;
    ctx.strokeStyle = `rgba(${r},${g},${b},${(l.a ?? 1) * (0.25 + 0.75 * v)})`;
    ctx.lineWidth = l.w * grow;
    ctx.beginPath();
    ctx.moveTo(l.x1, l.y1);
    ctx.lineTo(l.x2, l.y2);
    ctx.stroke();
  }
  for (const d of frame.dots) {
    const v = 1 - Math.min(1, Math.max(0, d.white)); // 1 = nearest, strongest ink
    const depth = Math.max(0, Math.min(1, (d.z + 1) / 2));
    const [r, g, b] = mixRgb(tint.far, tint.near, depth);
    ctx.fillStyle = `rgba(${r},${g},${b},${(d.a ?? 1) * (tint.floor + (1 - tint.floor) * v)})`;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r * grow, 0, Math.PI * 2);
    ctx.fill();
  }
}

interface Live {
  canvas: HTMLCanvasElement;
  size: number;
  dpr: number;
  state: OrbState;
  speed: number;
  onDark: boolean;
  visible: boolean;
}

const live = new Set<Live>();
let looping = false;
const reducedQuery = () => window.matchMedia("(prefers-reduced-motion: reduce)");

function draw(o: Live, seconds: number): void {
  const ctx = o.canvas.getContext("2d");
  if (!ctx) return;
  paintOrb(ctx, o.size, o.dpr, o.state, seconds, o.speed, o.onDark || isDark() ? ORB_TINTS.dark : ORB_TINTS.light);
}

function tick(): void {
  if (live.size === 0) {
    looping = false;
    return;
  }
  // Nothing is drawn while the tab is hidden, an orb is off screen, or motion is reduced (one still frame is kept instead).
  if (document.visibilityState !== "hidden" && !reducedQuery().matches) {
    const t = performance.now() / 1000;
    for (const o of live) if (o.visible) draw(o, t);
  }
  requestAnimationFrame(tick);
}

function ensureLoop(): void {
  if (looping) return;
  looping = true;
  requestAnimationFrame(tick);
}

function repaintStill(): void {
  for (const o of live) draw(o, STILL_AT);
}

/**
 * Alfred as a quiet living presence: a dotted orb drawn from the vendored thinking-orbs engine, tinted by depth. It pauses
 * offscreen and on a hidden tab, shows one still frame when motion is reduced, and reads as an image with a label.
 * `onDark` forces the light-on-dark tint, for an orb that sits on a dark panel in either theme.
 */
export function Orb({ state = "working", size = 64, speed = 0.35, onDark = false, label, className = "" }: { state?: OrbState; size?: number; speed?: number; onDark?: boolean; label?: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const entry = useRef<Live | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const o: Live = { canvas, size, dpr, state, speed, onDark, visible: true };
    entry.current = o;
    live.add(o);
    draw(o, STILL_AT);
    const watcher = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([hit]) => (o.visible = hit?.isIntersecting ?? true));
    watcher?.observe(canvas);
    ensureLoop();
    return () => {
      watcher?.disconnect();
      live.delete(o);
      entry.current = null;
    };
    // Redrawn from scratch when the size changes; state, speed and tint are read live below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size]);

  useEffect(() => {
    const o = entry.current;
    if (!o) return;
    o.state = state;
    o.speed = speed;
    o.onDark = onDark;
    if (reducedQuery().matches) draw(o, STILL_AT);
  }, [state, speed, onDark]);

  return <canvas ref={ref} role="img" aria-label={label ?? `Alfred is ${state}`} style={{ width: size, height: size }} className={`inline-block shrink-0 ${className}`} />;
}

// A change of theme or of the phone's motion setting repaints the still frame at once.
if (typeof window !== "undefined") {
  onSchemeChange(repaintStill);
  reducedQuery().addEventListener("change", repaintStill);
}
