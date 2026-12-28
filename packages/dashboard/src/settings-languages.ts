// Settings' Languages section, worked out: the languages the last publish counts over the cards' year (the past 365
// days, all groups together), each with its share of lines changed, whether the cards name it, and what the draft
// does to it; the languages tallied.yml hides that the last publish doesn't have; and the names the Languages card
// would give. Every name here is one tallied.json already publishes, or one tallied.yml lists, so nothing in this
// section is private: tallied.json keeps every language, and hiding one only keeps it off the cards and the dashboard.
//
// The cards name at most CARD_LANGUAGES before Other (core's cardLanguageSettings), whatever languages.top says, so the
// preview and the marks follow what the cards do: a top past that cap names no more.

import {
  CARD_LANGUAGES,
  type DataFile,
  LANGUAGES_MIN_SHARE_RANGE,
  LANGUAGES_TOP_RANGE,
  languagesFigures,
  linesAndLanguages,
  OTHER_LANGUAGE,
  pastYear,
} from "@tallied/core";
import type { ConfigEdit } from "@tallied/core/edit-config";

/** The languages settings, as tallied.yml resolves them or as cards/look.json publishes them. */
export interface LanguageSettings {
  readonly top: number;
  readonly minShare: number;
  readonly hide: readonly string[];
}

/** One of the year's languages, with its share of every line changed (Other's included) and those lines. */
export interface YearLanguage {
  readonly name: string;
  readonly share: number;
  readonly lines: number;
}

/** The past year's languages over all groups, largest first, without Other, which isn't a language. */
export function yearLanguages(file: DataFile): YearLanguage[] {
  const every = { top: Number.POSITIVE_INFINITY, minShare: 0, hide: [] };
  const counted = linesAndLanguages(file, every, pastYear(file)).languages ?? [];
  return counted
    .filter((language) => language.name !== OTHER_LANGUAGE)
    .map(({ name, share, added, removed }) => ({ name, share, lines: added + removed }));
}

/**
 * What the draft does to a language: it shows as before, stays hidden, is newly hidden (Shows less), or is shown again
 * (Shows more). Signed out, with nothing opened, a language is shown or hidden.
 */
export type LanguageState = "shown" | "hidden" | "hiding" | "showing";

/** Where a language goes on the cards: named, into Other for its share or its rank, or kept off by name. */
export type LanguagePlace = "named" | "below" | "past-top" | "hidden";

/** One row of the list: a language, its share, what the draft does to it, and where the cards put it. */
export interface LanguageRow extends YearLanguage {
  readonly state: LanguageState;
  readonly place: LanguagePlace;
}

/** How many languages the cards name for a Languages before Other: no more than they have room for. */
export const namedCount = (top: number) => Math.min(top, CARD_LANGUAGES);

/** The numbers tallied.yml takes for Languages before Other and the smallest share named, as the run checks them. */
export const TOP_RANGE = LANGUAGES_TOP_RANGE;
export const SHARE_RANGE = LANGUAGES_MIN_SHARE_RANGE;

/** What Languages before Other's row says about that room. */
export const CARD_LANGUAGES_NOTE = `The cards have room for ${CARD_LANGUAGES}, so a higher number names ${CARD_LANGUAGES}.`;

/** The most languages the list shows before Show all. */
export const LIST_TOP = 10;

/** The languages the cards name, by the settings: the Languages card's own pick, capped as the cards cap it. */
export function cardNames(file: DataFile, settings: LanguageSettings): string[] {
  return languagesFigures(file, { languages: settings }).languages.map((language) => language.name);
}

/**
 * The list's rows: each of the year's languages with its state, by the settings and, on a draft, the hidden languages
 * as opened, and its place on the cards, from `cards`, the names the cards give (cardNames), so the list and the preview
 * follow core's one pick.
 */
export function languageRows(
  languages: readonly YearLanguage[],
  settings: LanguageSettings,
  openedHide: readonly string[] | undefined,
  cards: readonly string[],
): LanguageRow[] {
  const hidden = new Set(settings.hide);
  const was = new Set(openedHide ?? settings.hide);
  const named = new Set(cards);
  return languages.map((language) => {
    const hides = hidden.has(language.name);
    const hid = was.has(language.name);
    const state: LanguageState = hides ? (hid ? "hidden" : "hiding") : hid ? "showing" : "shown";
    const place: LanguagePlace = hides
      ? "hidden"
      : named.has(language.name)
        ? "named"
        : language.share < settings.minShare
          ? "below"
          : "past-top";
    return { ...language, state, place };
  });
}

/** The hidden languages the year doesn't have, in tallied.yml's order: Stop hiding takes each off. */
export function hiddenElsewhere(languages: readonly YearLanguage[], hide: readonly string[]): string[] {
  const counted = new Set(languages.map((language) => language.name));
  return hide.filter((name) => !counted.has(name));
}

/**
 * What the preview says under the names: which languages moved up into the cards because one was hidden, when any
 * did, and that hidden languages still count. `named` is what the cards name with the settings, `unhidden` what they'd
 * name with nothing hidden.
 */
export function previewNote(named: readonly string[], unhidden: readonly string[], hide: readonly string[]): string {
  const keeps = "Hidden languages still count in every total and in Other.";
  const moved = named.filter((name) => name !== OTHER_LANGUAGE && !unhidden.includes(name));
  const off = unhidden.filter((name) => name !== OTHER_LANGUAGE && hide.includes(name));
  if (moved.length === 0 || off.length === 0) return keeps;
  return `${listOf(off)} hidden, so ${listOf(moved)} ${moved.length === 1 ? "moves" : "move"} up. ${keeps}`;
}

const listOf = (names: readonly string[]) =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** A share as Settings writes it: one decimal place, as a percentage. */
export const shareText = (share: number) => `${(share * 100).toFixed(1)}%`;

/**
 * The smallest share as typed in its field, a percentage: "1", "1%" and "0.5 %" read as 0.01, 0.01 and 0.005. Anything
 * else, or a blank field, reads as undefined, which the field then says, as the draft takes only a number.
 */
export function parsePercent(typed: string): number | undefined {
  const match = /^\s*(\d+(?:\.\d+)?|\.\d+)\s*%?\s*$/.exec(typed);
  if (match?.[1] === undefined) return undefined;
  // Rounded, so 0.7% is 0.007 rather than 0.006999999999999999.
  return Math.round(Number(match[1]) * 1000) / 100000;
}

/** A share as its field shows it: a percentage without trailing zeros, such as "1%" or "0.5%". */
export const percentText = (share: number) => `${Number((share * 100).toFixed(3))}%`;

/** Languages before Other as typed: a whole number, or undefined for anything else. */
export function parseWhole(typed: string): number | undefined {
  return /^\s*\d+\s*$/.test(typed) ? Number(typed) : undefined;
}

/** The hidden languages' place in tallied.yml, which edits go by. */
const HIDE = ["languages", "hide"] as const;

/** Hides a language: added at the end of tallied.yml's list. */
export const hideEdits = (hide: readonly string[], name: string): ConfigEdit[] => [
  { path: [...HIDE, hide.length], value: name },
];

/**
 * Shows a language again: takes off every place tallied.yml lists it, the last first, so each removal leaves the
 * places before it where they were.
 */
export const showEdits = (hide: readonly string[], name: string): ConfigEdit[] =>
  hide
    .flatMap((each, i) => (each === name ? [i] : []))
    .reverse()
    .map((i) => ({ path: [...HIDE, i] }));
