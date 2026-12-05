// The color each language on a card takes, from the source its look names (colorSource):
// - "language": the language's own color, so the language, its mark and its bar segment read as one. For a logo drawn
//   in its own colors, that's the logo's main color, so the segment matches what's drawn; otherwise it's GitHub's color
//   for the language (core's languageColor). Each color is fitted to the card in each mode: darkened on light cards and
//   lightened on dark ones only as far as a bar segment needs to reach MIN_CONTRAST against the card, the rule chart
//   colors meet (the token tests check it on both card and page; marks here are drawn on the card). Languages are kept
//   at least MIN_DISTANCE apart (OKLab) where a color allows: a language whose candidates are all too close to colors
//   already taken takes a chart color no one on the card uses, the farthest from the rest when none is far enough
//   (chart.4 again when none is free, which only more than four languages reach).
// - "preset": the preset's chart colors, in order.
// A color tallied.yml picks for a language (its figures' colorChosen) is used in place of either, fitted the same way,
// and taken first, so the card's other languages keep apart from it: from "language", as above; from "preset", by
// passing over any chart color within MIN_DISTANCE of a pick. Two picked colors may be as close as they're picked.
// Monochrome and high-contrast take "preset" unless the look says otherwise, so their palettes stay theirs; every other
// preset takes "language". Other takes the last chart color unless tallied.yml picks its color or a pick is too close to
// the last, and a language with no color of its own a chart color. A choice is made with both modes in view, so a language keeps one color across light and dark. Picked colors
// become classes (`fill-lang-1`...), with a value per mode, which the card's style writes beside the preset's roles.

import { contrastRatio, linearRgb } from "../../../../../tokens/contrast.ts";
import type { CardLook, LanguageColorSource } from "../../card/render.tsx";
import { type ColorRole, colors, type ExtraColor, type Mode, type Preset, slug } from "../../card/theme.ts";
import type { LanguageLogo } from "../language-logos.ts";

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
export const PRESET_COLORED: readonly Preset[] = ["monochrome", "high-contrast"];

/** Where this card's language colors come from: the look's choice, or by preset when it makes none. */
export function colorSource(look: CardLook): LanguageColorSource {
  return look.languageColors ?? (PRESET_COLORED.includes(look.preset) ? "preset" : "language");
}

/** What a language brings to the choice: its name, its color (GitHub's, or tallied.yml's with `colorChosen`), and its logo. */
export interface ColorCandidate {
  readonly name: string;
  readonly color?: string;
  /** Set when tallied.yml picked `color`, so it's used whatever the source and however close to the others. */
  readonly colorChosen?: true;
  readonly logo: LanguageLogo | undefined;
}

/** Each language's color as its marks and bar segment paint it, and the classes the card must add. */
export interface LanguagePaints {
  /** Each language's class suffix, as its marks and bar segment use it: `chart-2`, or `lang-1` for its own color. */
  readonly paints: readonly string[];
  readonly classes: readonly ExtraColor[];
}

type PerMode = Record<Mode, string>;

/**
 * The modes a choice is made in: both, always, so a language takes the same color whether a card is fixed to light,
 * fixed to dark or follows the reader; the card's style then writes the values for the modes it shows.
 */
const MODES: readonly Mode[] = ["light", "dark"];
const perMode = (value: (mode: Mode) => string): PerMode => ({ light: value("light"), dark: value("dark") });
/** How close `values` comes to any of `colors`, in either mode: the smallest OKLab distance (Infinity for none). */
const gap = (colors: readonly PerMode[], values: PerMode) =>
  Math.min(Infinity, ...colors.flatMap((c) => MODES.map((m) => distance(c[m], values[m]))));

export function languagePaints(languages: readonly ColorCandidate[], look: CardLook): LanguagePaints {
  const theme = perModeTheme(look.preset);
  const classes: ExtraColor[] = [];
  const addClass = (values: PerMode) => {
    const name = `lang-${classes.length + 1}`;
    classes.push({ name, values });
    return name;
  };
  const fittedValues = (color: string) => perMode((m) => fitted(color, theme[m]["surface.card"], m));
  const picked = languages.map((l) =>
    l.colorChosen === true && l.color !== undefined ? fittedValues(l.color.toLowerCase()) : undefined,
  );
  // Picked colors are taken first, so the languages left keep apart from them.
  const picks = picked.filter((p) => p !== undefined);
  const gapToPicks = (role: ColorRole) =>
    gap(
      picks,
      perMode((m) => theme[m][role]),
    );
  const nearPick = (role: ColorRole) => gapToPicks(role) < MIN_DISTANCE;
  // Other keeps the last chart color unless a pick is too close to it.
  const otherKeepsLast = !nearPick("chart.5");
  if (colorSource(look) === "preset") {
    // The chart colors in order, passing over any too close to a picked one; Other keeps the last unless it's too
    // close, when it takes the next one left. With none left, the chart color farthest from the picks, which may be
    // Other's.
    const roles = CHART_ROLES.slice(0, -1).filter((r) => !nearPick(r));
    const farthest = CHART_ROLES.reduce((a, b) => (gapToPicks(b) > gapToPicks(a) ? b : a));
    let next = 0;
    const paints = languages.map((l, i) => {
      const own = picked[i];
      if (own !== undefined) return addClass(own);
      if (l.name === OTHER && otherKeepsLast) return slug("chart.5");
      const role = roles[next] ?? farthest;
      next += 1;
      return slug(role);
    });
    return { paints, classes };
  }
  const taken: PerMode[] = [...picks];
  const usedRoles = new Set<ColorRole>();
  const nearest = (values: PerMode) => gap(taken, values);
  const takeRole = (role: ColorRole) => {
    usedRoles.add(role);
    taken.push(perMode((m) => theme[m][role]));
    return slug(role);
  };
  // Other's color is the preset's last chart color: reserved first, so languages are kept apart from it where a color
  // allows. With a pick too close to it, Other has no color of its own and takes a free chart color like any such.
  if (otherKeepsLast && languages.some((l, i) => l.name === OTHER && picked[i] === undefined)) takeRole("chart.5");
  const paints = languages.map((language, i): string => {
    const own = picked[i];
    if (own !== undefined) return addClass(own);
    if (language.name === OTHER && otherKeepsLast) return slug("chart.5");
    for (const color of candidates(language)) {
      const values = fittedValues(color);
      if (nearest(values) < MIN_DISTANCE) continue;
      taken.push(values);
      return addClass(values);
    }
    const free = CHART_ROLES.slice(0, -1).filter((r) => !usedRoles.has(r));
    if (free.length === 0) return slug("chart.4");
    const spread = free.map((role) => ({ role, gap: nearest(perMode((m) => theme[m][role])) }));
    const pick = spread.find((s) => s.gap >= MIN_DISTANCE) ?? spread.reduce((a, b) => (b.gap > a.gap ? b : a));
    return takeRole(pick.role);
  });
  return { paints, classes };
}

/**
 * A language's colors to try, in order: for a logo drawn in its own colors, the logo's opaque, colorful colors (in the
 * order the generator lists them: fills in file order, the svg's own fill last), then GitHub's; for any other, GitHub's
 * alone.
 */
function candidates(language: ColorCandidate): string[] {
  const own =
    language.logo?.color === "own"
      ? language.logo.colors.flatMap(([c, alpha]) => {
          const hex = sixDigits(c);
          return alpha === 1 && hex !== undefined && chroma(hex) >= MIN_CHROMA ? [hex] : [];
        })
      : [];
  const github = language.color === undefined ? [] : [language.color.toLowerCase()];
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
  const [r, g, b] = linearRgb(hex);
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
