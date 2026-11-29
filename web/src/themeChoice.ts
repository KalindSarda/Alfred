/** System follows the phone; Light and Dark pin it. Kept in localStorage under "alfred.theme" (a per-device preference). */
export type ThemeChoice = "system" | "light" | "dark";

export const THEME_KEY = "alfred.theme";
export const THEME_CHOICES: readonly ThemeChoice[] = ["system", "light", "dark"];

/** Anything that is not a known choice means System. */
export function parseTheme(value: unknown): ThemeChoice {
  return value === "light" || value === "dark" ? value : "system";
}

/** The `data-theme` attribute for a choice: none for System, so `prefers-color-scheme` decides. */
export function themeAttribute(choice: ThemeChoice): "light" | "dark" | null {
  return choice === "system" ? null : choice;
}
