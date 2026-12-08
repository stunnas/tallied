// The dashboard's backgrounds, which the reader picks from the header's Background menu on any page: the page's own
// glow, or an animated one (backdrop-layer.tsx, its own script, loaded only once one is picked). The choice is kept in
// this browser, so it stays across visits and pages; nothing about it leaves the browser.

/** The backgrounds: the page's glow first, the default. */
export const BACKDROPS = ["glow", "shape-waves", "crt-warp", "pixel-blast", "faulty-terminal"] as const;
export type Backdrop = (typeof BACKDROPS)[number];

export const BACKDROP_NAMES: Readonly<Record<Backdrop, string>> = {
  glow: "Glow",
  "shape-waves": "Shape waves",
  "crt-warp": "CRT warp",
  "pixel-blast": "Pixel blast",
  "faulty-terminal": "Faulty terminal",
};

/**
 * The colors an animated background takes, each #rrggbb: the Card studio's chosen preset's while it's open; elsewhere
 * the published look's preset (cards/look.json); and the page's own where that can't be read.
 */
export interface Tint {
  readonly accent: string;
  readonly play: string;
  readonly page: string;
}

const KEY = "tallied.backdrop";

export const isBackdrop = (value: unknown): value is Backdrop => BACKDROPS.some((backdrop) => backdrop === value);

/** The background this browser last picked, or the glow. Storage that can't be read (blocked, or private) means the glow. */
export function savedBackdrop(): Backdrop {
  try {
    const value = localStorage.getItem(KEY);
    return isBackdrop(value) ? value : "glow";
  } catch {
    return "glow";
  }
}

/** Keeps the pick for the next visit, where the browser allows it; where it doesn't, it lasts until the page closes. */
export function saveBackdrop(backdrop: Backdrop): void {
  try {
    localStorage.setItem(KEY, backdrop);
  } catch {
    // Not kept: the pick still holds for this page.
  }
}

/** The tint of a preset by name in a scheme, from the build's table (PRESET_TINTS), or undefined for an unknown one. */
export function presetTint(preset: string, scheme: "light" | "dark"): Tint | undefined {
  return Object.hasOwn(TINTS, preset) ? TINTS[preset]?.[scheme] : undefined;
}

/** The build's table of every preset's tint, read once. */
const TINTS = JSON.parse(PRESET_TINTS) as Readonly<Record<string, Readonly<Record<"light" | "dark", Tint>>>>;

/** The page's own colors, from theme.css: what a background takes where there's no preset to take. */
export function pageTint(): Tint {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => style.getPropertyValue(name).trim();
  return { accent: read("--accent"), play: read("--play"), page: read("--page") };
}
