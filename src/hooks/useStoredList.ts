import { useCallback, useState } from 'react';

/** A set of choices remembered in localStorage, in `allowed` order (falls back silently if blocked). */
export function useStoredList<T extends string>(key: string, allowed: readonly T[]): [T[], (v: T[]) => void] {
  const [value, setValue] = useState<T[]>(() => {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
      return Array.isArray(raw) ? allowed.filter((a) => raw.includes(a)) : [];
    } catch {
      return [];
    }
  });

  const set = useCallback(
    (v: T[]) => {
      const ordered = allowed.filter((a) => v.includes(a));
      setValue(ordered);
      try {
        localStorage.setItem(key, JSON.stringify(ordered));
      } catch {
        // Storage blocked (e.g. some private modes): keep the in-memory choice.
      }
    },
    [key, allowed],
  );

  return [value, set];
}
