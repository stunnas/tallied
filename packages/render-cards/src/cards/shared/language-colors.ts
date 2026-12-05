// The color each language on a card takes, from the source its look names:
// - "language" (the default): the language's own color, GitHub's (core's languageColor), so the language, its logo and
//   its bar segment read as one. Each color is fitted to the card in each mode it's shown in: darkened on light cards
//   and lightened on dark ones only as far as a bar segment needs to reach 3:1 against the card, the contrast chart
//   colors meet. Two languages on one card never take colors a reader could confuse (closer than MIN_DISTANCE in
//   OKLab): a language whose color is too close to one already taken tries its logo's own colors, then takes a chart
//   color no one on the card uses. Other, and a language with no color, take chart colors too.
// - "preset": the preset's chart colors, in order, as before.
// Other always takes the last chart color, whatever the source. A choice is made with both modes in view, so a language
// keeps one color across light and dark. Picked colors become classes (`fill-lang-1`...), with a
// value per mode, which the card's style writes beside the preset's role classes.

import { contrastRatio } from "../../../../../tokens/contrast.ts";
import type { CardLook } from "../../card/render.tsx";
import { type ColorRole, colors, type ExtraColor, type Mode, slug } from "../../card/theme.ts";
import type { LanguageLogo } from "../language-logos.ts";

/** Where a card's language colors come from (core's CARD_LANGUAGE_COLORS; the Action's test keeps the two equal). */
export const LANGUAGE_COLOR_SOURCES = ["language", "preset"] as const;
export type LanguageColorSource = (typeof LANGUAGE_COLOR_SOURCES)[number];

/** A color class a card adds to its style: its name, and its value in each mode. */
export type ColorClass = ExtraColor;

/** The chart colors in order; the last is Other's. */
export const CHART_ROLES: readonly ColorRole[] = ["chart.1", "chart.2", "chart.3", "chart.4", "chart.5"];

/** How far apart (OKLab) two languages' colors must be: closer, and a reader could take one for the other. */
export const MIN_DISTANCE = 0.1;
/** The contrast a bar segment reaches against the card, as chart colors do. */
export const MIN_CONTRAST = 3;

const OTHER = "Other";

/** What a language brings to the choice: its name, GitHub's color for it, and its logo. */
export interface ColorCandidate {
  readonly name: string;
  readonly color?: string;
  readonly logo: LanguageLogo | undefined;
}

/** Each language's paint (the class suffix its marks and bar segment use), and the classes the card must add. */
export interface LanguagePaints {
  readonly paints: readonly string[];
  readonly classes: readonly ColorClass[];
}

/**
 * The modes a choice is made in: both, always, so a language takes the same color whether a card is fixed to light,
 * fixed to dark or follows the reader; the card's style then writes the values for the modes it shows.
 */
const MODES: readonly Mode[] = ["light", "dark"];

export function languagePaints(languages: readonly ColorCandidate[], look: CardLook): LanguagePaints {
  const source = look.languageColors ?? "language";
  if (source === "preset") {
    const last = CHART_ROLES.length - 1;
    const paints = languages.map((l, i) =>
      slug(CHART_ROLES[l.name === OTHER ? last : Math.min(i, last - 1)] ?? "chart.5"),
    );
    return { paints, classes: [] };
  }
  const modes = MODES;
  const theme = Object.fromEntries(modes.map((m) => [m, colors(look.preset, m)])) as Record<
    Mode,
    ReturnType<typeof colors>
  >;
  const taken: Record<Mode, string[]> = { light: [], dark: [] };
  const usedRoles = new Set<ColorRole>();
  const take = (values: Partial<Record<Mode, string>>) => {
    for (const m of modes) taken[m].push(values[m] ?? "");
  };
  const free = (values: Partial<Record<Mode, string>>) =>
    modes.every((m) => taken[m].every((t) => distance(t, values[m] ?? "") >= MIN_DISTANCE));
  // Other's color is the preset's last chart color: reserved first, so no language comes close to it.
  if (languages.some((l) => l.name === OTHER)) {
    usedRoles.add("chart.5");
    take(Object.fromEntries(modes.map((m) => [m, theme[m]["chart.5"]])));
  }
  const classes: ColorClass[] = [];
  const paints = languages.map((language) => {
    if (language.name === OTHER) return slug("chart.5");
    const own =
      language.logo?.color === "own"
        ? language.logo.colors.flatMap(([c, a]) => {
            const hex = sixDigits(c);
            return a === 1 && hex !== undefined ? [hex] : [];
          })
        : [];
    const candidates = [...(language.color === undefined ? [] : [language.color]), ...own];
    for (const candidate of candidates) {
      const values = Object.fromEntries(
        modes.map((m) => [m, fitted(candidate, theme[m]["surface.card"], m)]),
      ) as Partial<Record<Mode, string>>;
      if (!free(values)) continue;
      take(values);
      const name = `lang-${classes.length + 1}`;
      classes.push({ name, values });
      return name;
    }
    const role =
      CHART_ROLES.slice(0, -1).find(
        (r) => !usedRoles.has(r) && free(Object.fromEntries(modes.map((m) => [m, theme[m][r]]))),
      ) ??
      CHART_ROLES.slice(0, -1).find((r) => !usedRoles.has(r)) ??
      "chart.4";
    usedRoles.add(role);
    take(Object.fromEntries(modes.map((m) => [m, theme[m][role]])));
    return slug(role);
  });
  return { paints, classes };
}

/**
 * `hex`, darkened on light cards or lightened on dark ones, in small steps toward black or white, until it reaches
 * MIN_CONTRAST against `card`; unchanged when it already does.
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
function sixDigits(color: string): string | undefined {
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
  const linear = channels(hex).map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const [r, g, b] = linear;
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
