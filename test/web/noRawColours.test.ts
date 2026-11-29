import { describe, expect, it } from "vitest";

/**
 * The design system's rule: screens never use raw colours. Every colour in web/src is a token from index.css
 * (`var(--d-blue)`, `bg-accent`, ...). The only places a literal colour may appear are the stylesheet that defines the
 * tokens, the vendored orb engine, mosaic.ts (it needs the numbers to work out text contrast; contrast.test.ts checks they
 * match the stylesheet) and Orb.tsx (a canvas cannot read CSS variables, so it paints with numbers from design system 5.1).
 */
const files = import.meta.glob(["../../web/src/**/*.ts", "../../web/src/**/*.tsx"], { query: "?raw", import: "default", eager: true });

const ALLOWED = [/\/vendor\//, /\/web\/src\/mosaic\.ts$/, /\/web\/src\/components\/Orb\.tsx$/];
const LITERAL = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/g;

describe("colours in the web source", () => {
  it("reads every source file", () => {
    expect(Object.keys(files).length).toBeGreaterThan(50);
  });

  it("has no hard-coded colour outside the tokens", () => {
    const found: string[] = [];
    for (const [path, source] of Object.entries(files)) {
      const clean = path.replace(/\\/g, "/");
      if (ALLOWED.some((re) => re.test(clean))) continue;
      source.split("\n").forEach((line, i) => {
        // `color-mix(in oklab, ...)` names a colour space, not a colour; strip it before looking.
        const stripped = line.replace(/color-mix\(in \w+/g, "color-mix(");
        for (const m of stripped.matchAll(LITERAL)) found.push(`${clean.split("/web/src/")[1]}:${i + 1}  ${m[0]}`);
      });
    }
    expect(found, `raw colours:\n${found.join("\n")}`).toEqual([]);
  });
});
