import { useSyncExternalStore } from "react";
import { parseTheme, THEME_KEY, type ThemeChoice, themeAttribute } from "./themeChoice";

export { THEME_CHOICES, type ThemeChoice } from "./themeChoice";

export function loadTheme(): ThemeChoice {
  try {
    return parseTheme(window.localStorage.getItem(THEME_KEY));
  } catch {
    return "system";
  }
}

const listeners = new Set<() => void>();

/** Whether the page is showing its dark colours now: pinned Dark, or System on a phone that is in dark mode. */
export function isDark(): boolean {
  const pinned = document.documentElement.dataset.theme;
  return pinned === "dark" || (pinned !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
}

const schemeListeners = new Set<() => void>();

/** Calls `fn` whenever the theme changes, by the person's choice or by the phone's own setting. Returns a way to stop. */
export function onSchemeChange(fn: () => void): () => void {
  schemeListeners.add(fn);
  return () => schemeListeners.delete(fn);
}

/** Browser chrome (the address bar on a phone) follows the page background. */
function paintChrome(): void {
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][data-alfred]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.dataset.alfred = "1";
    document.head.appendChild(meta);
  }
  // The page background as the browser resolved it for the theme now showing (a light-dark() token cannot be read as text).
  meta.content = getComputedStyle(document.body).backgroundColor;
}

export function applyTheme(choice: ThemeChoice): void {
  const attribute = themeAttribute(choice);
  if (attribute) document.documentElement.dataset.theme = attribute;
  else delete document.documentElement.dataset.theme;
  paintChrome();
  for (const fn of schemeListeners) fn();
}

export function setTheme(choice: ThemeChoice): void {
  try {
    if (choice === "system") window.localStorage.removeItem(THEME_KEY);
    else window.localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Storage can be blocked; the choice then lasts until the page closes.
  }
  applyTheme(choice);
  for (const listener of listeners) listener();
}

/** Applies the saved choice, and re-applies the browser chrome colour when the phone's own setting changes under System. */
export function startTheme(): void {
  applyTheme(loadTheme());
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    paintChrome();
    for (const fn of schemeListeners) fn();
  });
}

export function useTheme(): ThemeChoice {
  return useSyncExternalStore(
    (callback) => {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
    loadTheme,
    () => "system",
  );
}
