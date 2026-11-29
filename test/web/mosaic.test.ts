import { describe, expect, it } from "vitest";
import {
  DATA_FILL,
  type DataColor,
  fitOf,
  groupLongTail,
  INK_ON,
  inkFor,
  layoutMosaic,
  type MosaicItem,
  shadeOf,
  squarify,
  tileLabel,
  valueFontPx,
} from "../../web/src/mosaic";

const item = (key: string, rupees: number, color: DataColor = "blue", extra: Partial<MosaicItem> = {}): MosaicItem => ({ key, label: key, paise: rupees * 100, color, ...extra });
const sample = [item("rent", 15000, "indigo"), item("food", 9840, "orange"), item("shop", 7400, "pink"), item("groc", 6200, "green"), item("bills", 4100), item("move", 2800, "purple"), item("fun", 2100, "yellow")];
type Rect = { x: number; y: number; w: number; h: number };
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h - 1e-6 && b.y < a.y + a.h - 1e-6;
const DARK_INK: [number, number, number] = [0x1f, 0x20, 0x23];

function contrastOf(a: [number, number, number], b: [number, number, number]): number {
  const lin = (c: number) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  const lum = (x: [number, number, number]) => 0.2126 * lin(x[0]) + 0.7152 * lin(x[1]) + 0.0722 * lin(x[2]);
  const hi = Math.max(lum(a), lum(b));
  const lo = Math.min(lum(a), lum(b));
  return (hi + 0.05) / (lo + 0.05);
}

describe("squarify", () => {
  it("gives each cell an area proportional to its value, within 1%", () => {
    const box = { x: 0, y: 0, w: 350, h: 320 };
    const cells = squarify(sample.map((i) => ({ key: i.key, value: i.paise })), box);
    const total = sample.reduce((s, i) => s + i.paise, 0);
    expect(cells).toHaveLength(sample.length);
    for (const c of cells) {
      const want = (c.value / total) * box.w * box.h;
      expect(Math.abs(c.w * c.h - want) / want).toBeLessThan(0.01);
    }
  });

  it("fills the box exactly and never overlaps", () => {
    const box = { x: 10, y: 20, w: 400, h: 260 };
    const cells = squarify(sample.map((i) => ({ key: i.key, value: i.paise })), box);
    expect(cells.reduce((s, c) => s + c.w * c.h, 0)).toBeCloseTo(box.w * box.h, 3);
    for (const c of cells) {
      expect(c.x).toBeGreaterThanOrEqual(box.x - 1e-6);
      expect(c.y).toBeGreaterThanOrEqual(box.y - 1e-6);
      expect(c.x + c.w).toBeLessThanOrEqual(box.x + box.w + 1e-6);
      expect(c.y + c.h).toBeLessThanOrEqual(box.y + box.h + 1e-6);
    }
    for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) expect(overlap(cells[i]!, cells[j]!), `${cells[i]!.key} and ${cells[j]!.key}`).toBe(false);
  });

  it("copes with one item, none, zeros and a flat box", () => {
    expect(squarify([{ key: "a", value: 5 }], { x: 0, y: 0, w: 100, h: 50 })).toEqual([{ key: "a", value: 5, x: 0, y: 0, w: 100, h: 50 }]);
    expect(squarify([], { x: 0, y: 0, w: 100, h: 50 })).toEqual([]);
    expect(squarify([{ key: "a", value: 0 }], { x: 0, y: 0, w: 100, h: 50 })).toEqual([]);
    expect(squarify([{ key: "a", value: 1 }], { x: 0, y: 0, w: 0, h: 50 })).toEqual([]);
    const flat = squarify([{ key: "a", value: 3 }, { key: "b", value: 1 }], { x: 0, y: 0, w: 400, h: 20 });
    expect(flat.reduce((s, c) => s + c.w * c.h, 0)).toBeCloseTo(400 * 20, 3);
  });

  it("puts the largest first", () => {
    const cells = squarify([{ key: "small", value: 1 }, { key: "big", value: 9 }], { x: 0, y: 0, w: 100, h: 100 });
    expect(cells[0]?.key).toBe("big");
  });
});

describe("long tail", () => {
  it("folds items under 4% into one Other bits tile when there are two or more", () => {
    const items = [item("a", 9000), item("b", 800), item("c", 120), item("d", 80)];
    const out = groupLongTail(items);
    expect(out.map((i) => i.key)).toEqual(["a", "b", "other-bits"]);
    const other = out.find((i) => i.key === "other-bits")!;
    expect(other.label).toBe("Other bits");
    expect(other.paise).toBe(200 * 100);
    expect(other.children?.map((c) => c.key)).toEqual(["c", "d"]);
    expect(out.reduce((s, i) => s + i.paise, 0)).toBe(items.reduce((s, i) => s + i.paise, 0));
  });

  it("leaves a single small item alone, and does nothing when all are big enough", () => {
    expect(groupLongTail([item("a", 9000), item("b", 100)]).map((i) => i.key)).toEqual(["a", "b"]);
    expect(groupLongTail([item("a", 50), item("b", 50)]).map((i) => i.key)).toEqual(["a", "b"]);
    expect(groupLongTail([])).toEqual([]);
  });

  it("treats exactly 4% as big enough", () => {
    const out = groupLongTail([item("a", 9200), item("b", 400), item("c", 400)]);
    expect(out.map((i) => i.key)).toEqual(["a", "b", "c"]);
  });
});

describe("ink rule: the text colour on each fill", () => {
  it("is white on the five deep colours and ink on the seven light ones", () => {
    const white: DataColor[] = ["blue", "indigo", "purple", "pink", "red"];
    const ink: DataColor[] = ["orange", "yellow", "green", "mint", "teal", "gray", "brown"];
    for (const c of white) expect(inkFor(c), c).toBe("white");
    for (const c of ink) expect(inkFor(c), c).toBe("ink");
    expect(Object.keys(INK_ON).sort()).toEqual(Object.keys(DATA_FILL).sort());
  });

  it("reads at 4.5 to 1 or better on every fill", () => {
    for (const color of Object.keys(DATA_FILL) as DataColor[]) {
      const shade = shadeOf(color, 0, "#ffffff");
      const chosen = INK_ON[color] === "white" ? contrastOf(shade.rgb, [255, 255, 255]) : contrastOf(shade.rgb, DARK_INK);
      expect(chosen, `${color} with ${INK_ON[color]} text`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("is worked out from the colour for a shade inside a drill-in", () => {
    // A deep blue lightened toward white eventually needs ink text; over the dark surface it stays deep for longer.
    const steps = [0, 1, 2, 3, 4].map((s) => shadeOf("blue", s, "#ffffff"));
    expect(steps[0]!.ink).toBe("white");
    expect(steps[4]!.ink).toBe("ink");
    for (const s of steps) {
      const best = Math.max(contrastOf(s.rgb, [255, 255, 255]), contrastOf(s.rgb, DARK_INK));
      expect(best).toBeGreaterThanOrEqual(4.5);
    }
    expect(shadeOf("blue", 4, "#1c1c1e").ink).toBe("white");
  });

  it("steps by 15% of the parent colour, never below 25%", () => {
    expect(shadeOf("green", 1, "#ffffff").css).toBe("color-mix(in oklab, var(--d-green) 85%, var(--surface))");
    expect(shadeOf("green", 9, "#ffffff").css).toBe("color-mix(in oklab, var(--d-green) 25%, var(--surface))");
    expect(shadeOf("green", 0, "#ffffff").css).toBe("var(--d-green)");
  });
});

describe("fit rules", () => {
  it("is full from 92 by 64, small under that, tiny under 58 by 40", () => {
    expect(fitOf(92, 64)).toBe("full");
    expect(fitOf(300, 200)).toBe("full");
    expect(fitOf(91.9, 64)).toBe("small");
    expect(fitOf(92, 63.9)).toBe("small");
    expect(fitOf(58, 40)).toBe("small");
    expect(fitOf(57.9, 100)).toBe("tiny");
    expect(fitOf(100, 39.9)).toBe("tiny");
    expect(fitOf(0, 0)).toBe("tiny");
  });

  it("sizes the value from the tile width, between 10 and 26", () => {
    expect(valueFontPx(1000, 6)).toBe(26);
    expect(valueFontPx(40, 12)).toBe(10);
    expect(valueFontPx(78, 6)).toBeCloseTo(60 / 3.48, 5);
    expect(valueFontPx(100, 0)).toBe(26);
  });
});

describe("layout", () => {
  const tiles = layoutMosaic(sample, 350, 320);

  it("keeps every tile a gap from the next, inside its cell", () => {
    for (const t of tiles) {
      expect(t.rect.w).toBeCloseTo(t.cell.w - 5, 6);
      expect(t.rect.x).toBeCloseTo(t.cell.x + 2.5, 6);
    }
    for (let i = 0; i < tiles.length; i++) for (let j = i + 1; j < tiles.length; j++) expect(overlap(tiles[i]!.rect, tiles[j]!.rect)).toBe(false);
  });

  it("gives each tile its share, fit, text and ink", () => {
    expect(tiles.reduce((s, t) => s + t.pct, 0)).toBeCloseTo(100, 6);
    const rent = tiles.find((t) => t.key === "rent")!;
    expect(rent.ink).toBe("white");
    expect(rent.fit).toBe("full");
    const food = tiles.find((t) => t.key === "food")!;
    expect(food.ink).toBe("ink");
  });

  it("hatches kept money with ink text and debt with white text", () => {
    const t = layoutMosaic([item("a", 5000), item("kept", 3000, "blue", { variant: "kept" }), item("owe", 2000, "red", { variant: "owe" })], 300, 200);
    expect(t.find((x) => x.key === "kept")?.ink).toBe("ink");
    expect(t.find((x) => x.key === "owe")?.ink).toBe("white");
  });

  it("folds the long tail unless told not to", () => {
    const many = [item("a", 9000), item("b", 100), item("c", 100)];
    expect(layoutMosaic(many, 300, 200).map((t) => t.key)).toContain("other-bits");
    expect(layoutMosaic(many, 300, 200, { groupTail: false }).map((t) => t.key).sort()).toEqual(["a", "b", "c"]);
  });

  it("is empty for no money", () => {
    expect(layoutMosaic([], 300, 200)).toEqual([]);
    expect(layoutMosaic([item("a", 0)], 300, 200)).toEqual([]);
  });

  it("describes a tile for a screen reader with its full amount and percent", () => {
    expect(tileLabel({ label: "Food out", paise: 984000 }, 9.4)).toBe("Food out, ₹9,840, 9 percent");
  });
});
