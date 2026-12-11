import { describe, expect, it } from "vitest";
import css from "../../web/src/index.css?raw";
import { contrast, DATA_FILL, type DataColor, INK_HEX, INK_ON, SURFACE_HEX, TILE_FILL_DARK } from "../../web/src/mosaic";

/**
 * Reads the colour tokens from index.css (written once as light-dark(light, dark)) and checks the pairs the design system
 * promises (section 2 and 9): text 4.5 to 1, non-text 3 to 1, in light and dark. If a token is changed to something that
 * does not read, this fails and names the pair.
 */
type Rgb = [number, number, number];
type Theme = "light" | "dark";

const rootBlock = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
const tokens = new Map<string, string>();
for (const m of rootBlock.matchAll(/--([\w-]+):\s*([^;]+);/g)) tokens.set(m[1]!, m[2]!.trim());

function splitTop(args: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of args) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function parseColor(value: string): Rgb {
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) return [parseInt(hex[1]!.slice(0, 2), 16), parseInt(hex[1]!.slice(2, 4), 16), parseInt(hex[1]!.slice(4, 6), 16)];
  throw new Error(`token is not a plain #rrggbb colour: ${value}`);
}

/** The colour a token has in a theme: picks a side of light-dark(), and follows var(--other) aliases. */
function colorOf(name: string, theme: Theme): Rgb {
  const raw = tokens.get(name);
  if (raw === undefined) throw new Error(`no token --${name}`);
  const pair = raw.match(/^light-dark\((.*)\)$/s);
  const value = pair ? splitTop(pair[1]!)[theme === "light" ? 0 : 1]! : raw;
  const alias = value.match(/^var\(--([\w-]+)\)$/);
  return alias ? colorOf(alias[1]!, theme) : parseColor(value);
}

const WHITE: Rgb = [255, 255, 255];

describe("the Daylight tokens", () => {
  it("defines every surface and text token for both themes", () => {
    for (const name of ["bg", "surface", "field", "chip", "ink", "soft", "accent", "accent-fill", "good-text", "bad-text", "bad-fill", "bad-bg", "warn-bg", "warn-ink", "kept-a", "kept-b", "kept-ink"]) {
      expect(tokens.get(name), `--${name}`).toMatch(/^light-dark\(/);
      colorOf(name, "light");
      colorOf(name, "dark");
    }
  });

  it("has each token Tailwind classes ask for (bg-wants-fill, bg-accent-soft, border-line-strong, ...)", () => {
    for (const name of ["accent-soft", "line-strong", "wants-fill", "wants-ink", "good-fill", "good-fill-ink"]) {
      expect(tokens.has(name), `--${name} in :root`).toBe(true);
      expect(css, `--color-${name} in @theme`).toContain(`--color-${name}: var(--${name});`);
    }
  });

  for (const theme of ["light", "dark"] as const) {
    describe(theme, () => {
      const text: [string, string, string[]][] = [
        ["ink", "primary text", ["bg", "surface", "field", "chip"]],
        ["soft", "secondary text", ["bg", "surface", "field", "chip"]],
        ["accent", "links and active labels", ["bg", "surface", "chip"]],
        ["good-text", "money in", ["bg", "surface", "chip"]],
        ["bad-text", "over budget, losses", ["bg", "surface", "chip"]],
        ["warn-ink", "a warning", ["warn-bg"]],
        ["bad-text", "an error message", ["bad-bg"]],
        ["on-navy", "text on Alfred's panel", ["navy"]],
        ["navy-muted", "small text on Alfred's panel", ["navy", "navy-soft"]],
        ["kept-ink", "text on kept money", ["kept-a", "kept-b"]],
      ];
      for (const [fg, what, backgrounds] of text) {
        for (const bg of backgrounds) {
          it(`${what}: --${fg} on --${bg} is at least 4.5 to 1`, () => {
            expect(contrast(colorOf(fg, theme), colorOf(bg, theme))).toBeGreaterThanOrEqual(4.5);
          });
        }
      }

      it("white text on the buttons is at least 4.5 to 1", () => {
        for (const fill of ["accent-fill", "accent-strong", "bad-fill"]) expect(contrast(WHITE, colorOf(fill, theme)), `white on --${fill}`).toBeGreaterThanOrEqual(4.5);
      });

      it("the Wants and saved segments and the best pill: their ink reads on their fill at least 4.5 to 1", () => {
        for (const [fg, bg] of [["wants-ink", "wants-fill"], ["good-fill-ink", "good-fill"]]) expect(contrast(colorOf(fg!, theme), colorOf(bg!, theme)), `--${fg} on --${bg}`).toBeGreaterThanOrEqual(4.5);
      });

      it("white text on hatched debt is at least 4.5 to 1 on both stripes", () => {
        const red = colorOf("d-red", theme);
        expect(contrast(WHITE, red)).toBeGreaterThanOrEqual(4.5);
        // The darker stripe is 78% red mixed with black; darker only helps white text.
        const darker: Rgb = [Math.round(red[0] * 0.78), Math.round(red[1] * 0.78), Math.round(red[2] * 0.78)];
        expect(contrast(WHITE, darker)).toBeGreaterThanOrEqual(4.5);
      });

      it("a focus ring and a button edge are at least 3 to 1 against the page and the cards", () => {
        for (const fg of ["accent", "accent-fill"]) for (const bg of ["bg", "surface"]) expect(contrast(colorOf(fg, theme), colorOf(bg, theme)), `--${fg} on --${bg}`).toBeGreaterThanOrEqual(3);
      });
    });
  }

  describe("data colours", () => {
    for (const color of Object.keys(DATA_FILL) as DataColor[]) {
      it(`${color}: its text colour reads on it at 4.5 to 1`, () => {
        const fill = colorOf(`d-${color}`, "light");
        const ink = colorOf(`d-${color}-ink`, "light");
        expect(contrast(ink, fill)).toBeGreaterThanOrEqual(4.5);
        // The same in dark: data colours do not change with the theme.
        expect(colorOf(`d-${color}`, "dark")).toEqual(fill);
        expect(colorOf(`d-${color}-ink`, "dark")).toEqual(ink);
      });
    }

    for (const color of Object.keys(DATA_FILL) as DataColor[]) {
      it(`${color} tile: the text reads on it at 4.5 to 1 in light and in dark`, () => {
        for (const theme of ["light", "dark"] as const) {
          expect(contrast(colorOf(`tile-${color}-ink`, theme), colorOf(`tile-${color}`, theme)), `${color} tile, ${theme}`).toBeGreaterThanOrEqual(4.5);
        }
        expect(colorOf(`tile-${color}`, "light")).toEqual(parseColor(DATA_FILL[color]));
        expect(colorOf(`tile-${color}`, "dark"), `${color} dark tile`).toEqual(parseColor(TILE_FILL_DARK[color]));
        if (color === "mint") expect(contrast(colorOf("tile-mint-ink", "dark"), colorOf("tile-mint", "dark"))).toBeGreaterThanOrEqual(5.2);
      });
    }

    it("the numbers in mosaic.ts match the stylesheet, so the two cannot drift apart", () => {
      for (const color of Object.keys(DATA_FILL) as DataColor[]) {
        expect(colorOf(`d-${color}`, "light"), color).toEqual(parseColor(DATA_FILL[color]));
        const ink = colorOf(`d-${color}-ink`, "light");
        expect(ink, `${color} ink`).toEqual(parseColor(INK_HEX[INK_ON[color]]));
      }
      expect(colorOf("surface", "light")).toEqual(parseColor(SURFACE_HEX.light));
      expect(colorOf("surface", "dark")).toEqual(parseColor(SURFACE_HEX.dark));
      expect(colorOf("on-fill-white", "light")).toEqual(parseColor(INK_HEX.white));
      expect(colorOf("on-fill-ink", "light")).toEqual(parseColor(INK_HEX.ink));
    });
  });
});
