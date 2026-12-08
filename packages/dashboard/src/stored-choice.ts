// A choice the page keeps in this browser (the header's theme and background): read back only if it's one of the
// choices, else the default; and storage that can't be read or written (blocked, or a private window) leaves the
// default, or the pick for this page only. Nothing about it leaves the browser.

/** The choice stored under `key` if it's one of `choices`, else `fallback`. */
export function storedChoice<T extends string>(key: string, choices: readonly T[], fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return choices.find((choice) => choice === value) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Keeps `value` under `key` for the next visit, where the browser allows it. */
export function storeChoice(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not kept: the pick still holds for this page.
  }
}
