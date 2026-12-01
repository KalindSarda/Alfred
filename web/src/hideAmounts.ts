import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "alfred.hideAmounts";
const EVENT = "alfred:hide-amounts";

function readStored(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function applyHideAmounts(hidden: boolean): void {
  if (typeof document === "undefined") return;
  if (hidden) document.documentElement.dataset.hideAmounts = "true";
  else delete document.documentElement.dataset.hideAmounts;
}

/** Persists the "hide amounts" eye toggle in localStorage and mirrors it onto <html> for `.amt` blurring. */
export function useHideAmounts(): [boolean, () => void] {
  const [hidden, setHidden] = useState<boolean>(() => {
    const v = readStored();
    applyHideAmounts(v);
    return v;
  });

  useEffect(() => {
    const sync = () => {
      const v = readStored();
      applyHideAmounts(v);
      setHidden(v);
    };
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const toggle = useCallback(() => {
    const next = !readStored();
    try {
      localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
    } catch {
      // ignore storage errors
    }
    applyHideAmounts(next);
    setHidden(next);
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return [hidden, toggle];
}
