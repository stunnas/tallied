// Settings' Cards section, worked out: how every card looks (layout, preset, mode), how the cards draw languages
// (their colors, marks and logos, and a color of the owner's own for any language), and which trophies the profile
// card shows. Each is a tallied.yml setting under `cards` that the run draws with and publishes in cards/look.json, so
// signed out the section shows that file. None of it shows anything new: it changes how published figures are drawn,
// so nothing here has a mark or waits for approval. Extra cards (cards.scoped) aren't here: the Card studio edits
// them, where the card they make is seen.

import {
  CARD_LANGUAGE_COLORS,
  CARD_LANGUAGE_LOGOS,
  CARD_LANGUAGE_MARKS,
  CARD_LAYOUTS,
  CARD_MODES,
  CARD_PRESET_COLORED,
  type CARD_PRESETS,
  type DataFile,
  MAX_LANGUAGE_COLOR_OVERRIDES,
  OTHER_LANGUAGE,
  SHOWN_TROPHIES,
  shownTrophies,
  TROPHY_GUIDE,
  type Trophy,
  trophies,
} from "@tallied/core";
import type { ConfigEdit } from "@tallied/core/edit-config";

export type Layout = (typeof CARD_LAYOUTS)[number];
export type Preset = (typeof CARD_PRESETS)[number];
export type Mode = (typeof CARD_MODES)[number];
export type LanguageColors = (typeof CARD_LANGUAGE_COLORS)[number];
export type LanguageMarks = (typeof CARD_LANGUAGE_MARKS)[number];
export type LanguageLogos = (typeof CARD_LANGUAGE_LOGOS)[number];

/** The card settings, as tallied.yml resolves them or as cards/look.json publishes them. */
export interface CardSettings {
  readonly layout: Layout;
  readonly preset: Preset;
  readonly mode: Mode;
  /** Undefined while tallied.yml leaves it out: the preset then decides (byPreset). */
  readonly languageColors: LanguageColors | undefined;
  readonly languageMarks: LanguageMarks;
  readonly languageLogos: LanguageLogos;
  /** A color (#rrggbb, lower case) for each language named, in tallied.yml's order. */
  readonly languageColorOverrides: Readonly<Record<string, string>>;
  /** The trophies the profile card shows, in order, by id; empty for the earned ones with the highest levels. */
  readonly trophies: readonly string[];
}

/** Where the cards' language colors come from while tallied.yml leaves it out: the preset's own for a few presets. */
export const byPreset = (preset: Preset): LanguageColors =>
  (CARD_PRESET_COLORED as readonly string[]).includes(preset) ? "preset" : "language";

/** The language colors the cards draw with: tallied.yml's, or the preset's choice. */
export const languageColorsOf = (cards: CardSettings): LanguageColors => cards.languageColors ?? byPreset(cards.preset);

/** Each choice in words, as its pill and Review and save name it. */
export const LAYOUT_WORDS: Readonly<Record<Layout, string>> = {
  signal: "Signal",
  instrument: "Instrument",
  ledger: "Ledger",
};
export const MODE_WORDS: Readonly<Record<Mode, string>> = { auto: "Auto", light: "Light", dark: "Dark" };
export const COLORS_WORDS: Readonly<Record<LanguageColors, string>> = {
  language: "Each language's own",
  preset: "The preset's",
};
export const MARKS_WORDS: Readonly<Record<LanguageMarks, string>> = { logo: "Logo", square: "Square" };
export const LOGOS_WORDS: Readonly<Record<LanguageLogos, string>> = {
  respect: "Keep their own colors",
  recolor: "Recolor every logo",
};

/** A preset's name: deep-sea reads "Deep sea". */
export const presetName = (preset: string): string =>
  preset.charAt(0).toUpperCase() + preset.slice(1).replaceAll("-", " ");

/** The edit that sets one of the look's plain settings. */
export const lookEdit = (key: "layout" | "preset" | "mode" | "languageMarks" | "languageLogos", value: string) => ({
  path: ["cards", key],
  value,
});

/**
 * The edits that make the cards draw languages in `colors`. The preset's own choice leaves the setting out, as a new
 * file has it, so a later preset decides again; the other is written.
 */
export function colorsEdits(cards: CardSettings, colors: LanguageColors): ConfigEdit[] {
  return [{ path: ["cards", "languageColors"], value: colors === byPreset(cards.preset) ? undefined : colors }];
}

/** A color as typed: `#rrggbb` (or `rrggbb`) in either case reads as lower case; anything else is undefined. */
export function parseColor(typed: string): string | undefined {
  const text = typed.trim().replace(/^#?/, "#");
  return /^#[0-9a-fA-F]{6}$/.test(text) ? text.toLowerCase() : undefined;
}

/** The edit that gives `language` its own color, or with `color` undefined, takes it away. */
export const overrideEdit = (language: string, color: string | undefined): ConfigEdit => ({
  path: ["cards", "languageColorOverrides", language],
  value: color,
});

/**
 * The languages that can take a color of their own: the year's, then Other, less those that already have one. A
 * language the cards don't draw this year can still be given one by hand in tallied.yml.
 */
export function colorChoices(year: readonly { readonly name: string }[], cards: CardSettings): string[] {
  const taken = new Set(Object.keys(cards.languageColorOverrides));
  const names = [...year.map((language) => language.name).filter((name) => name !== OTHER_LANGUAGE), OTHER_LANGUAGE];
  return names.filter((name) => !taken.has(name));
}

/** Whether another color can be added: the file takes at most MAX_LANGUAGE_COLOR_OVERRIDES. */
export const roomForColor = (cards: CardSettings): boolean =>
  Object.keys(cards.languageColorOverrides).length < MAX_LANGUAGE_COLOR_OVERRIDES;

/** The edit that makes the profile card show `picked`, in order; none leaves the setting out, for the highest three. */
export const trophiesEdit = (picked: readonly string[]): ConfigEdit => ({
  path: ["cards", "trophies"],
  value: picked.length === 0 ? undefined : [...picked],
});

/**
 * The trophies picked after choosing `id` on the shelf: one already picked comes off, and another joins at the end
 * while there's room. Undefined when there's no room, so the shelf can say so.
 */
export function pickTrophy(picked: readonly string[], id: string): string[] | undefined {
  if (picked.includes(id)) return picked.filter((other) => other !== id);
  if (picked.length >= SHOWN_TROPHIES) return undefined;
  return [...picked, id];
}

/** The trophies picked with the ones at places `a` and `b` swapped. */
export function swapTrophies(picked: readonly string[], a: number, b: number): string[] {
  const next = [...picked];
  const first = next[a];
  const second = next[b];
  if (first === undefined || second === undefined) return next;
  next[a] = second;
  next[b] = first;
  return next;
}

/** One trophy on the shelf: core's reading of it, and its place on the profile card if picked (1 to 3). */
export interface ShelfTrophy {
  readonly trophy: Trophy;
  readonly earned: boolean;
  /** Its place among the picked, from 1, or undefined. */
  readonly place: number | undefined;
  /** Its level in words, as the Overview's tiles say it: "Level 3 of 5", "Earned", "Not yet" or "Needs a setting". */
  readonly level: string;
}

/** A trophy's level in words, as the Overview's trophy tiles say it. */
export function levelWords(trophy: Trophy): string {
  if (trophy.withheld.length > 0) return "Needs a setting";
  if (trophy.level === 0) return "Not yet";
  return trophy.maxLevel === 1 ? "Earned" : `Level ${trophy.level} of ${trophy.maxLevel}`;
}

/** Every trophy, in core's order, with whether it's earned and its place among `picked`. */
export function shelf(file: DataFile, picked: readonly string[]): ShelfTrophy[] {
  return trophies(file).map((trophy) => {
    const at = picked.indexOf(trophy.id);
    return { trophy, earned: trophy.level > 0, place: at === -1 ? undefined : at + 1, level: levelWords(trophy) };
  });
}

/** The trophies the profile card would show with `picked`, by name, as core picks them. */
export function cardTrophies(file: DataFile, picked: readonly string[]): string[] {
  return shownTrophies(trophies(file), picked).map((trophy) => trophy.name);
}

/** Every trophy's name, by its id. */
const TROPHY_NAMES: ReadonlyMap<string, string> = new Map(TROPHY_GUIDE.map((guide) => [guide.id, guide.name]));

/** The trophies picked, in words, as Review and save says them: their names, or the default. */
export function trophiesText(picked: readonly string[]): string {
  return picked.length === 0 ? "Your highest" : picked.map((id) => TROPHY_NAMES.get(id) ?? id).join(", ");
}

/** The section's line in the section list: the preset, then the mode. */
export const cardsSummary = (cards: CardSettings): string => `${presetName(cards.preset)} · ${MODE_WORDS[cards.mode]}`;

/** The choices in each setting's order, for the pills. */
export const CHOICES = {
  layout: CARD_LAYOUTS,
  mode: CARD_MODES,
  languageColors: CARD_LANGUAGE_COLORS,
  languageMarks: CARD_LANGUAGE_MARKS,
  languageLogos: CARD_LANGUAGE_LOGOS,
} as const;
