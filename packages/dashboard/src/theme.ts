// The page's theme, which the header's Theme menu picks: the system's (light or dark as the system asks), light or
// dark. theme.css reads it from the page's data-theme; the choice is kept in this browser and nothing about it leaves.
import { useSyncExternalStore } from "react";

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export const THEME_NAMES: Readonly<Record<Theme, string>> = { system: "System", light: "Light", dark: "Dark" };

const KEY = "tallied.theme";
const LIGHT = "(prefers-color-scheme: light)";

/** The theme this browser last picked, or the system's. Storage that can't be read means the system's. */
function saved(): Theme {
  try {
    const value = localStorage.getItem(KEY);
    return THEMES.find((theme) => theme === value) ?? "system";
  } catch {
    return "system";
  }
}

let theme: Theme = "system";
const listeners = new Set<() => void>();

function apply(next: Theme): void {
  theme = next;
  if (next === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = next;
  for (const listener of listeners) listener();
}

/** Puts the saved theme on the page; main.tsx calls it before the first render. */
export function startTheme(): void {
  apply(saved());
}

/** Picks a theme, and keeps it for the next visit where the browser allows. */
export function pickTheme(next: Theme): void {
  apply(next);
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Not kept: the pick still holds for this page.
  }
}

/** The system's scheme, asked once. */
const system = matchMedia(LIGHT);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  system.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    system.removeEventListener("change", listener);
  };
};

/** The theme picked. */
export const useTheme = (): Theme => useSyncExternalStore(subscribe, () => theme);

/** The scheme the page is in: the theme picked, or the system's. */
export const useScheme = (): "light" | "dark" =>
  useSyncExternalStore(subscribe, () => (theme === "system" ? (system.matches ? "light" : "dark") : theme));
