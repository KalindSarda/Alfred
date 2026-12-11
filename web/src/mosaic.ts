/**
 * The maths behind the mosaic (design system 5.2): a squarified treemap where each tile's area is its share, long tails
 * folded into "Other bits", rules for how much a tile of a given size may show, and the text colour that each fill needs.
 * Pure functions only, so they are tested without a screen. `components/Mosaic.tsx` draws what these decide.
 */
import { formatRupees } from "../../src/domain/money";
import { glance } from "./format";

/** The twelve data colours (index.css, `--d-*`). Each fill has one text colour that is readable on it. */
export type DataColor = "blue" | "indigo" | "purple" | "pink" | "red" | "orange" | "yellow" | "green" | "mint" | "teal" | "coral" | "lime" | "gray" | "brown";

/** The fills as written in the design system (section 2.2). The same in light and dark. */
export const DATA_FILL: Record<DataColor, string> = {
  blue: "#1a6df0",
  indigo: "#a99cf5",
  purple: "#d68bf0",
  pink: "#ff86b1",
  red: "#d62839",
  orange: "#ffb74d",
  yellow: "#ffd54f",
  green: "#bfebcb",
  mint: "#4dd0b8",
  teal: "#4fc3e8",
  coral: "#ff8a65",
  lime: "#b5de5c",
  gray: "#cbd2dc",
  brown: "#e5c29a",
};

/**
 * The text colour required on each fill: the two meaning colours blue (money in) and red (over, owed) take white, every category colour takes ink.
 * Each pairing is checked to reach 4.5:1 in test/web/contrast.test.ts.
 */
export const INK_ON: Record<DataColor, "white" | "ink"> = {
  blue: "white",
  indigo: "ink",
  purple: "ink",
  pink: "ink",
  red: "white",
  orange: "ink",
  yellow: "ink",
  green: "ink",
  mint: "ink",
  teal: "ink",
  coral: "ink",
  lime: "ink",
  gray: "ink",
  brown: "ink",
};

export const INK_HEX = { white: "#ffffff", ink: "#1f2023" } as const;

export function inkFor(color: DataColor): "white" | "ink" {
  return INK_ON[color];
}

// ---------------------------------------------------------------------------------------------------------------------
// Colour maths, for shades inside a drill-in: the parent fill mixed toward the surface, about 15% a step. The text colour
// for the result is computed from its luminance, not guessed.

type Rgb = [number, number, number];

function hexToRgb(hex: string): Rgb {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

const toLinear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (v: number) => {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, c)) * 255);
};

/** WCAG relative luminance of a colour, 0 (black) to 1 (white). */
export function luminance(rgb: Rgb): number {
  return 0.2126 * toLinear(rgb[0]) + 0.7152 * toLinear(rgb[1]) + 0.0722 * toLinear(rgb[2]);
}

/** WCAG contrast ratio between two colours. */
export function contrast(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function toOklab(rgb: Rgb): [number, number, number] {
  const r = toLinear(rgb[0]);
  const g = toLinear(rgb[1]);
  const b = toLinear(rgb[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

function fromOklab(lab: [number, number, number]): Rgb {
  const l = (lab[0] + 0.3963377774 * lab[1] + 0.2158037573 * lab[2]) ** 3;
  const m = (lab[0] - 0.1055613458 * lab[1] - 0.0638541728 * lab[2]) ** 3;
  const s = (lab[0] - 0.0894841775 * lab[1] - 1.291485548 * lab[2]) ** 3;
  return [fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}

/** `color-mix(in oklab, parent, surface)`, worked out. `share` is how much of the parent colour remains (0 to 1). */
export function mixOklab(parent: Rgb, surface: Rgb, share: number): Rgb {
  const a = toOklab(parent);
  const b = toOklab(surface);
  return fromOklab([b[0] + (a[0] - b[0]) * share, b[1] + (a[1] - b[1]) * share, b[2] + (a[2] - b[2]) * share]);
}

/** How much of the parent fill remains at a step inside a drill-in: 100%, then 85%, 70% and so on, never below 25%. */
export const shadeShare = (step: number): number => Math.max(0.25, 1 - step * 0.15);

/** The surface a mosaic sits on (`--surface` in index.css; a test checks they match). */
export const SURFACE_HEX = { light: "#ffffff", dark: "#1c1c1e" } as const;

/**
 * The fills the mosaic tiles take in the dark theme. A big pastel slab glares on a dark page, so each colour is made darker
 * (same hue and colour strength) only as far as it takes for white text to read on it (4.6 to 1). Blue and red are
 * deep already and only come down a little. The stylesheet carries these as `--tile-*` (a test keeps the two in step).
 */
export const TILE_FILL_DARK: Record<DataColor, string> = (() => {
  const out = {} as Record<DataColor, string>;
  for (const color of Object.keys(DATA_FILL) as DataColor[]) {
    const parent = hexToRgb(DATA_FILL[color]);
    const [l, a, b] = toOklab(parent);
    // Blue (money in) and red (owed) are deep already, but a little softer reads calmer on a dark page.
    let lightness = color === "blue" || color === "red" ? Math.min(l, 0.5) : l;
    let rgb = lightness === l ? parent : fromOklab([lightness, a, b]);
    // Darker at the same hue and colour strength, so it stays rich instead of going grey.
    const minContrast = color === "mint" ? 5.2 : 4.6;
    while (lightness > 0.3 && contrast(rgb, [255, 255, 255]) < minContrast) {
      lightness = Math.round((lightness - 0.005) * 1000) / 1000;
      rgb = fromOklab([lightness, a, b]);
    }
    out[color] = `#${rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
  }
  return out;
})();

export interface Shade {
  /** A CSS colour for the tile. */
  css: string;
  /** The text colour that reads on it. */
  ink: "white" | "ink";
  /** The worked-out colour, for tests. */
  rgb: Rgb;
}

/** The shade of a data colour at a step (0 is the parent itself), over a surface colour, with the text colour computed. */
export function shadeOf(color: DataColor, step: number, surfaceHex: string): Shade {
  const parent = hexToRgb(DATA_FILL[color]);
  if (step === 0) return { css: `var(--tile-${color})`, ink: INK_ON[color], rgb: parent };
  const surface = hexToRgb(surfaceHex);
  const inkRgb = hexToRgb(INK_HEX.ink);
  const reads = (rgb: Rgb) => Math.max(contrast(rgb, [255, 255, 255]), contrast(rgb, inkRgb)) >= 4.5;
  // A mid-tone can be too light for white text and too dark for ink text. When a step lands there, keep more of the parent
  // colour (a point or two at a time) until one of the two reads, so no tile is ever left with unreadable text.
  let share = shadeShare(step);
  let rgb = mixOklab(parent, surface, share);
  for (let i = 0; i < 40 && !reads(rgb) && share < 1; i++) {
    share = Math.min(1, share + 0.01);
    rgb = mixOklab(parent, surface, share);
  }
  const css = `color-mix(in oklab, var(--d-${color}) ${Math.round(share * 100)}%, var(--surface))`;
  return { css, ink: contrast(rgb, [255, 255, 255]) >= contrast(rgb, inkRgb) ? "white" : "ink", rgb };
}

// ---------------------------------------------------------------------------------------------------------------------
// Layout

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MosaicItem {
  key: string;
  label: string;
  /** Integer paise. */
  paise: number;
  color: DataColor;
  /** Optional subtitle shown in place of `%` on full-size tiles. */
  sub?: string;
  /** "over" draws the caption as a dark pill (a budget that is exceeded). */
  subTone?: "over";
  /** How a tile is filled: plain colour, solid soft green for money left to spend, hatched red for debt. */
  variant?: "plain" | "kept" | "owe";
  /** Opens one level down (holdings in a broker). Without children a tap opens the details instead. */
  children?: MosaicItem[];
  /** A step into a drill-in, for the shade. 0 or missing means the colour itself. */
  shade?: number;
}

export interface Cell extends Box {
  key: string;
  value: number;
}

/** Squarified treemap (Bruls, Huizing, van Wijk). Returns one cell per item, largest first, filling `box` exactly. */
export function squarify(items: readonly { key: string; value: number }[], box: Box): Cell[] {
  const live = items.filter((i) => i.value > 0 && Number.isFinite(i.value));
  const total = live.reduce((s, i) => s + i.value, 0);
  if (live.length === 0 || total <= 0 || box.w <= 0 || box.h <= 0) return [];
  const scale = (box.w * box.h) / total;
  const nodes = live.map((i) => ({ key: i.key, value: i.value, area: i.value * scale })).sort((a, b) => b.area - a.area);
  const out: Cell[] = [];
  let { x: rx, y: ry, w: rw, h: rh } = box;
  let row: typeof nodes = [];

  const worst = (r: typeof nodes, side: number) => {
    const sum = r.reduce((s, n) => s + n.area, 0);
    let max = 0;
    let min = Infinity;
    for (const n of r) {
      max = Math.max(max, n.area);
      min = Math.min(min, n.area);
    }
    return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min));
  };
  const place = (r: typeof nodes) => {
    const sum = r.reduce((s, n) => s + n.area, 0);
    if (rw >= rh) {
      const colW = sum / rh;
      let cy = ry;
      for (const n of r) {
        const h = n.area / colW;
        out.push({ key: n.key, value: n.value, x: rx, y: cy, w: colW, h });
        cy += h;
      }
      rx += colW;
      rw -= colW;
    } else {
      const rowH = sum / rw;
      let cx = rx;
      for (const n of r) {
        const w = n.area / rowH;
        out.push({ key: n.key, value: n.value, x: cx, y: ry, w, h: rowH });
        cx += w;
      }
      ry += rowH;
      rh -= rowH;
    }
  };

  for (const n of nodes) {
    const side = Math.min(rw, rh);
    if (row.length === 0 || worst([...row, n], side) <= worst(row, side)) row.push(n);
    else {
      place(row);
      row = [n];
    }
  }
  if (row.length > 0) place(row);
  return out;
}

/** Items under this share of the total fold into "Other bits" (when two or more of them). */
export const TAIL_SHARE = 0.04;
export const TAIL_KEY = "other-bits";

/** Folds a long tail into one "Other bits" item, so no tile is unreadably small. One small item on its own stays as it is. */
export function groupLongTail(items: readonly MosaicItem[], share = TAIL_SHARE, label = "Other bits"): MosaicItem[] {
  const total = items.reduce((s, i) => s + Math.max(0, i.paise), 0);
  if (total <= 0) return [...items];
  const small = items.filter((i) => i.paise > 0 && i.paise / total < share);
  if (small.length < 2) return [...items];
  const keep = items.filter((i) => !small.includes(i));
  const other: MosaicItem = {
    key: TAIL_KEY,
    label,
    paise: small.reduce((s, i) => s + i.paise, 0),
    color: "gray",
    children: small.map((i) => ({ ...i })),
  };
  return [...keep, other];
}

export type Fit = "full" | "small" | "tiny";

/** The lines inside a tile, in px: padding 8 + 8, the name, the value (its font size times VALUE_LINE) and the caption. */
export const TILE_PAD = 16;
export const NAME_LINE = 17;
export const CAPTION_LINE = 15;
export const VALUE_LINE = 1.15;
/** Under this width a tile shows its value only. */
export const TINY_WIDTH = 58;
/** A caption also needs room across the tile. */
export const CAPTION_WIDTH = 92;

export const VALUE_MIN_PX = 10;
export const VALUE_MAX_PX = 26;

/** The value's font size from the tile's width: clamp(10, (width - 18) / (characters x 0.58), 26). */
export function valueFontPx(tileWidth: number, chars: number): number {
  if (chars <= 0) return VALUE_MAX_PX;
  return Math.min(VALUE_MAX_PX, Math.max(VALUE_MIN_PX, (tileWidth - 18) / (chars * 0.58)));
}

/**
 * What a tile may show, worked out from its real height and the value's font size so the lines never overlap:
 * 1. full (name, value and caption) when the height is at least padding + name + value x 1.15 + caption;
 * 2. otherwise drop the caption (small: name and value);
 * 3. otherwise shrink the value, down to 10 px, to keep the name;
 * 4. otherwise tiny: the value alone, sized to the height, with no name.
 */
export function fitTile(w: number, h: number, chars: number): { fit: Fit; fontPx: number } {
  const ideal = valueFontPx(w, chars);
  if (w < TINY_WIDTH) return { fit: "tiny", fontPx: Math.min(ideal, Math.max(VALUE_MIN_PX, (h - 8) / VALUE_LINE)) };
  if (w >= CAPTION_WIDTH && h >= TILE_PAD + NAME_LINE + ideal * VALUE_LINE + CAPTION_LINE) return { fit: "full", fontPx: ideal };
  if (h >= TILE_PAD + NAME_LINE + ideal * VALUE_LINE) return { fit: "small", fontPx: ideal };
  const shrunk = (h - TILE_PAD - NAME_LINE) / VALUE_LINE;
  if (shrunk >= VALUE_MIN_PX) return { fit: "small", fontPx: shrunk };
  return { fit: "tiny", fontPx: Math.min(ideal, Math.max(VALUE_MIN_PX, (h - 8) / VALUE_LINE)) };
}

export interface Tile {
  key: string;
  item: MosaicItem;
  /** The share of the whole, 0 to 100. */
  pct: number;
  /** The cell the layout gave it: areas are proportional to value. */
  cell: Box;
  /** The cell drawn smaller by half the gap on every side, so tiles are `gap` apart. */
  rect: Box;
  fit: Fit;
  /** Compact text for the tile (₹9.8 K style), and the font size that fits it. */
  text: string;
  fontPx: number;
  ink: "white" | "ink";
  css: string;
}

export const MOSAIC_GAP = 5;

/** The whole layout: long tail folded, cells squarified, each tile given its fit, text size and ink. */
export function layoutMosaic(items: readonly MosaicItem[], width: number, height: number, opts: { gap?: number; surfaceHex?: string; groupTail?: boolean } = {}): Tile[] {
  const gap = opts.gap ?? MOSAIC_GAP;
  const surface = opts.surfaceHex ?? "#ffffff";
  const folded = opts.groupTail === false ? [...items] : groupLongTail(items);
  const total = folded.reduce((s, i) => s + Math.max(0, i.paise), 0);
  const cells = squarify(folded.map((i) => ({ key: i.key, value: i.paise })), { x: 0, y: 0, w: width, h: height });
  const byKey = new Map(folded.map((i) => [i.key, i]));
  const half = gap / 2;
  return cells.map((cell) => {
    const item = byKey.get(cell.key) as MosaicItem;
    const rect: Box = { x: cell.x + half, y: cell.y + half, w: Math.max(0, cell.w - gap), h: Math.max(0, cell.h - gap) };
    const text = glance(item.paise);
    const shade = shadeOf(item.color, item.shade ?? 0, surface);
    const variant = item.variant ?? "plain";
    return {
      key: cell.key,
      item,
      pct: total > 0 ? (item.paise / total) * 100 : 0,
      cell: { x: cell.x, y: cell.y, w: cell.w, h: cell.h },
      rect,
      ...fitTile(rect.w, rect.h, text.length),
      text,
      // Debt is hatched red with white text; kept money is solid soft green with ink.
      ink: variant === "owe" ? "white" : variant === "kept" ? "ink" : shade.ink,
      css: shade.css,
    };
  });
}

/** What a screen reader hears for a tile: "Food out, ₹9,840, 9 percent". */
export function tileLabel(item: Pick<MosaicItem, "label" | "paise">, pct: number): string {
  return `${item.label}, ${formatRupees(item.paise)}, ${Math.round(pct)} percent`;
}
