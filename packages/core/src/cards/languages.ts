// What the Languages card shows, worked out from the data file over the past year (the 365 days ending on the day the
// file was made, as every card counts it): the share of lines changed in each language and how many lines that is.
//
// - languages: up to four by lines changed and Other, from languages.top (at most four, which the card's colors allow)
//   and languages.minShare, each with its share from 0 to 1 and its lines changed (added plus removed).
// - count: how many languages had lines changed, Other not counted as one, before any were folded into Other.
// - lines: all lines changed in the year, across every language.

import { addDays, generatedDay } from "../dates/day.ts";
import { sumLanguageLines } from "../languages/language-lines.ts";
import { OTHER_LANGUAGE } from "../languages/languages.ts";
import { linesAndLanguages } from "../metrics/core-metrics.ts";
import { rowsIn } from "../metrics/scope.ts";
import { CALENDAR_DAYS } from "../metrics/time-and-style.ts";
import type { ResolvedConfig } from "../schema/config.ts";
import type { DataFile } from "../schema/data-file.ts";
import { PROFILE_LANGUAGES } from "./profile.ts";

export interface LanguagesFigures {
  /** Up to four languages and Other, largest first and Other last. */
  readonly languages: readonly { readonly name: string; readonly share: number; readonly lines: number }[];
  readonly count: number;
  readonly lines: number;
}

export function languagesFigures(file: DataFile, config: Pick<ResolvedConfig, "languages">): LanguagesFigures {
  const to = generatedDay(file);
  const span = { from: addDays(to, -(CALENDAR_DAYS - 1)), to };
  const settings = { top: Math.min(config.languages.top, PROFILE_LANGUAGES), minShare: config.languages.minShare };
  const languages = linesAndLanguages(file, settings, span).languages ?? [];
  const all = sumLanguageLines(rowsIn(file, span).map((row) => row.languages));
  return {
    languages: languages.map(({ name, share, added, removed }) => ({ name, share, lines: added + removed })),
    count: all.filter((language) => language.name !== OTHER_LANGUAGE).length,
    lines: all.reduce((sum, language) => sum + language.added + language.removed, 0),
  };
}
