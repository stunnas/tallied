// The color each language on a card takes, from the source its look names (colorSource):
// - "language": the language's own color, so the language, its mark and its bar segment read as one. For a logo drawn
//   in its own colors, that's the logo's main color, so the segment matches what's drawn; otherwise it's GitHub's color
//   for the language (core's languageColor). Each color is fitted to the card in each mode: darkened on light cards and
//   lightened on dark ones only as far as a bar segment needs to reach MIN_CONTRAST against the card, the rule chart
//   colors meet (the token tests check it on both card and page; marks here are drawn on the card). Languages are kept
//   at least MIN_DISTANCE apart (OKLab) where a color allows: a language whose candidates are all too close to colors
//   already taken takes a chart color no one on the card uses, the farthest from the rest when none is far enough.
// - "preset": the preset's chart colors, in order.
// Monochrome and high-contrast take "preset" unless the look says otherwise, so their palettes stay theirs; every other
// preset takes "language". Other always takes the last chart color, and a language with no color of its own a chart
// color. A choice is made with both modes in view, so a language keeps one color across light and dark. Picked colors
// become classes (`fill-lang-1`...), with a value per mode, which the card's style writes beside the preset's roles.

import { contrastRatio } from "../../../../../tokens/contrast.ts";
import type { CardLook, LanguageColorSource } from "../../card/render.tsx";
import { type ColorRole, colors, type ExtraColor, type Mode, type Preset, slug } from "../../card/theme.ts";
import type { LanguageLogo } from "../language-logos.ts";

export { LANGUAGE_COLOR_SOURCES, type LanguageColorSource } from "../../card/render.tsx";

/** The chart colors in order; the last is Other's. */
export const CHART_ROLES: readonly ColorRole[] = ["chart.1", "chart.2", "chart.3", "chart.4", "chart.5"];

/** How far apart (OKLab) two languages' colors are kept: closer, and a reader could take one for the other. */
export const MIN_DISTANCE = 0.1;
/** The contrast a bar segment reaches against the card: the rule chart colors meet. */
export const MIN_CONTRAST = 3;
/** A logo color with less chroma than this (OKLab) is black, white or a grey: it says nothing about the language. */
export const MIN_CHROMA = 0.03;

/** The name core gives the languages folded together (core's OTHER_LANGUAGE). */
export const OTHER = "Other";

/** Presets whose own palette is their point, so they take the preset's colors unless the look says otherwise. */
const PRESET_COLORED: ReadonlySet<Preset> = new Set<Preset>(["monochrome", "high-contrast"]);

/** Where this card's language colors come from: the look's choice, or by preset when it makes none. */
export function colorSource(look: CardLook): LanguageColorSource {
  return look.languageColors ?? (PRESET_COLORED.has(look.preset) ? "preset" : "language");
}

/** What a language brings to the choice: its name, GitHub's color for it, and its logo. */
export interface ColorCandidate {
  readonly name: string;
  readonly color?: string;
  readonly logo: LanguageLogo | undefined;
}

/** Each language's color as its marks and bar segment paint it, and the classes the card must add. */
export interface LanguagePaints {
  readonly paints: readonly Paint[];
  readonly classes: readonly ExtraColor[];
}

export interface Paint {
  /** The class suffix its marks and bar segment use: `chart-2`, or `lang-1` for its own color. */
  readonly name: string;
  /** Whether the color is one its logo is drawn in, so the logo already shows which bar segment is its language's. */
  readonly fromLogo: boolean;
}

type PerMode = Record<Mode, string>;

/**
 * The modes a choice is made in: both, always, so a language takes the same color whether a card is fixed to light,
 * fixed to dark or follows the reader; the card's style then writes the values for the modes it shows.
 */
const MODES: readonly Mode[] = ["light", "dark"];
const perMode = (value: (mode: Mode) => string): PerMode => ({ light: value("light"), dark: value("dark") });

export function languagePaints(languages: readonly ColorCandidate[], look: CardLook): LanguagePaints {
  if (colorSource(look) === "preset") {
    const last = CHART_ROLES.length - 1;
    const paints = languages.map((l, i) => ({
      name: slug(CHART_ROLES[l.name === OTHER ? last : Math.min(i, last - 1)] ?? "chart.5"),
      fromLogo: false,
    }));
    return { paints, classes: [] };
  }
  const theme = perModeTheme(look.preset);
  const taken: PerMode[] = [];
  const usedRoles = new Set<ColorRole>();
  const nearest = (values: PerMode) =>
    Math.min(Infinity, ...taken.flatMap((t) => MODES.map((m) => distance(t[m], values[m]))));
  const takeRole = (role: ColorRole) => {
    usedRoles.add(role);
    taken.push(perMode((m) => theme[m][role]));
    return { name: slug(role), fromLogo: false };
  };
  // Other's color is the preset's last chart color: reserved first, so no language comes close to it.
  if (languages.some((l) => l.name === OTHER)) takeRole("chart.5");
  const classes: ExtraColor[] = [];
  const paints = languages.map((language): Paint => {
    if (language.name === OTHER) return { name: slug("chart.5"), fromLogo: false };
    for (const { color, fromLogo } of candidates(language)) {
      const values = perMode((m) => fitted(color, theme[m]["surface.card"], m));
      if (nearest(values) < MIN_DISTANCE) continue;
      taken.push(values);
      const name = `lang-${classes.length + 1}`;
      classes.push({ name, values });
      return { name, fromLogo };
    }
    const free = CHART_ROLES.slice(0, -1).filter((r) => !usedRoles.has(r));
    if (free.length === 0) return { name: slug("chart.4"), fromLogo: false };
    const spread = free.map((role) => ({ role, gap: nearest(perMode((m) => theme[m][role])) }));
    const pick = spread.find((s) => s.gap >= MIN_DISTANCE) ?? spread.reduce((a, b) => (b.gap > a.gap ? b : a));
    return takeRole(pick.role);
  });
  return { paints, classes };
}

/**
 * A language's colors to try, in order: for a logo drawn in its own colors, the logo's opaque, colorful colors (in the
 * order its file first paints them, as the generator lists them), then GitHub's; for any other, GitHub's alone.
 */
function candidates(language: ColorCandidate): { color: string; fromLogo: boolean }[] {
  const own =
    language.logo?.color === "own"
      ? language.logo.colors.flatMap(([c, alpha]) => {
          const hex = sixDigits(c);
          return alpha === 1 && hex !== undefined && chroma(hex) >= MIN_CHROMA ? [{ color: hex, fromLogo: true }] : [];
        })
      : [];
  const github = language.color === undefined ? [] : [{ color: language.color.toLowerCase(), fromLogo: false }];
  return [...own, ...github];
}

const perModeTheme = (preset: Preset) => ({ light: colors(preset, "light"), dark: colors(preset, "dark") });

/**
 * `hex`, darkened on light cards or lightened on dark ones, in small steps toward black or white, until it reaches
 * MIN_CONTRAST against `card`; unchanged when it already does. Every preset's card reaches it at black or white.
 */
export function fitted(hex: string, card: string, mode: Mode): string {
  const to = mode === "dark" ? 255 : 0;
  for (let step = 0; step <= 50; step++) {
    const color = mix(hex.toLowerCase(), to, step / 50);
    if (contrastRatio(color, card) >= MIN_CONTRAST) return color;
  }
  return mode === "dark" ? "#ffffff" : "#000000";
}

/** A logo's color as lowercase #rrggbb (#rgb widened), or undefined for anything else. */
export function sixDigits(color: string): string | undefined {
  const c = color.toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(c)) return c;
  if (/^#[0-9a-f]{3}$/.test(c)) return `#${[...c.slice(1)].map((d) => d + d).join("")}`;
  return undefined;
}

const channels = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const toHex = (values: readonly number[]) =>
  `#${values.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const mix = (hex: string, to: number, t: number) => toHex(channels(hex).map((v) => v + (to - v) * t));

/** OKLab (Björn Ottosson's) of an sRGB #rrggbb. */
function oklab(hex: string): [number, number, number] {
  const [r, g, b] = channels(hex).map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** The distance between two colors in OKLab: about 0.1 is where two start to look like one. */
export function distance(a: string, b: string): number {
  const [x, y] = [oklab(a), oklab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/** How colorful a color is (OKLab chroma): near 0 for black, white and greys. */
export function chroma(hex: string): number {
  const [, a, b] = oklab(hex);
  return Math.hypot(a, b);
}
