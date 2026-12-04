import { useCallback, useState } from "react";

/** A small preference kept on this device (not in the account): the value and a setter that remembers it. */
export function useLocalPref<T extends string>(key: string, fallback: T, allowed: readonly T[]): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return allowed.find((a) => a === raw) ?? fallback;
    } catch {
      return fallback;
    }
  });
  const set = useCallback(
    (next: T) => {
      setValue(next);
      try {
        localStorage.setItem(key, next);
      } catch {
        // ignore storage errors
      }
    },
    [key],
  );
  return [value, set];
}
