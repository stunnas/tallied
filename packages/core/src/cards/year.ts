// What every card counts over: the past year, the 365 days ending on the day the data file was made (the same year the
// trophies read, trophies/year.ts), how many languages a card can show, the color each language takes, and the busiest
// entries of a count (busiestOf), every one of a tie, as the Rhythm and Split cards name their busiest hours.

import { addDays, generatedDay } from "../dates/day.ts";
import { languageColor } from "../languages/languages.ts";
import { CALENDAR_DAYS } from "../metrics/time-and-style.ts";
import type { ResolvedConfig } from "../schema/config.ts";
import type { DataFile } from "../schema/data-file.ts";

/** The most languages a card shows before Other: it has five chart colors, four for languages and one for Other. */
export const CARD_LANGUAGES = 4;

/** Every index holding the largest entry, in order; empty when every entry is 0. A tie gives each of them. */
export function busiestOf(counts: readonly number[]): number[] {
  const most = Math.max(0, ...counts);
  return most === 0 ? [] : counts.flatMap((n, i) => (n === most ? [i] : []));
}

/** The past year's first and last days. */
export function pastYear(file: DataFile): { readonly from: string; readonly to: string } {
  const to = generatedDay(file);
  return { from: addDays(to, -(CALENDAR_DAYS - 1)), to };
}

/** languages.top capped at CARD_LANGUAGES, languages.minShare and languages.hide, as linesAndLanguages takes them. */
export function cardLanguageSettings(config: Pick<ResolvedConfig, "languages">) {
  return {
    top: Math.min(config.languages.top, CARD_LANGUAGES),
    minShare: config.languages.minShare,
    hide: config.languages.hide,
  };
}

/**
 * A card's language with its color added: the one tallied.yml picks for it, marked `colorChosen`, or else Linguist's
 * where it gives one. Other and colorless languages get none unless tallied.yml picks one.
 */
export function withColor<L extends { readonly name: string }>(
  language: L,
  overrides: ResolvedConfig["cards"]["languageColorOverrides"] = {},
): L & { readonly color?: string; readonly colorChosen?: true } {
  if (Object.hasOwn(overrides, language.name)) {
    const chosen = overrides[language.name];
    if (chosen !== undefined) return { ...language, color: chosen, colorChosen: true };
  }
  const color = languageColor(language.name);
  return color === undefined ? language : { ...language, color };
}

/**
 * The repos a card counts: the public repos the file names, and the private ones by number only when the file publishes
 * it (private.showCount), never by name.
 */
export function cardRepos(file: DataFile): { readonly public: number; readonly private?: number } {
  return {
    public: file.repos.filter((repo) => repo.kind === "public").length,
    ...(file.privateRepos === undefined ? {} : { private: file.privateRepos }),
  };
}

/**
 * The days in a span with contributions elsewhere (the data file's `elsewhere`, UTC days, published once approved), and
 * their total: work in private repos no source reads, which counts toward a card's active days and streaks. None for
 * a scoped card, since that work belongs to no group or repo.
 */
export function elsewhereIn(
  file: DataFile,
  span: { readonly from: string; readonly to: string },
  scoped: boolean,
): { readonly days: ReadonlySet<string>; readonly contributions: number } {
  if (scoped) return { days: new Set(), contributions: 0 };
  const inSpan = (file.elsewhere ?? []).filter((day) => day.date >= span.from && day.date <= span.to);
  return {
    days: new Set(inSpan.map((day) => day.date)),
    contributions: inSpan.reduce((sum, day) => sum + day.contributions, 0),
  };
}
