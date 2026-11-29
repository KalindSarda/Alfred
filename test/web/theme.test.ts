import { describe, expect, it } from "vitest";
import { parseTheme, THEME_CHOICES, themeAttribute } from "../../web/src/themeChoice";

describe("theme choice", () => {
  it("knows System, Light and Dark, and treats anything else as System", () => {
    expect(THEME_CHOICES).toEqual(["system", "light", "dark"]);
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("system")).toBe("system");
    for (const junk of [null, undefined, "", "Dark", "blue", 3, {}]) expect(parseTheme(junk)).toBe("system");
  });

  it("pins light or dark with an attribute, and leaves System to the phone", () => {
    expect(themeAttribute("light")).toBe("light");
    expect(themeAttribute("dark")).toBe("dark");
    expect(themeAttribute("system")).toBeNull();
  });
});
