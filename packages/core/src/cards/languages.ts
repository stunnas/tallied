// What the Languages card shows, worked out from the data file over the past year (the 365 days ending on the day the
// file was made, as every card counts it): the share of lines changed in each language and how many lines that is.
//
// - languages: up to four by lines changed and Other, from languages.top (at most four, which the card's colors allow; year.ts's CARD_LANGUAGES)
//   and languages.minShare, each with its share from 0 to 1 and its lines changed (added plus removed).
// - count: how many languages had lines changed, Other not counted as one, before any were folded into Other.
// - lines: all lines changed in the year, across every language.
//
// With a scope (cards/scope.ts), every figure counts only that group or repo, and `scope` names it.

import { sumLanguageLines } from "../languages/language-lines.ts";
import { OTHER_LANGUAGE } from "../languages/languages.ts";
import { linesAndLanguages } from "../metrics/core-metrics.ts";
import { rowsIn } from "../metrics/scope.ts";
import type { ResolvedConfig } from "../schema/config.ts";
import type { DataFile } from "../schema/data-file.ts";
import { type CardScope, type ScopeLabel, scopedYear, scopeLabel } from "./scope.ts";
import { cardLanguageSettings, withColor } from "./year.ts";

export interface LanguagesFigures {
  /** Up to four languages and Other, largest first and Other last, each with its color as year.ts's withColor gives it. */
  readonly languages: readonly {
    readonly name: string;
    readonly share: number;
    readonly lines: number;
    readonly color?: string;
    /** Set when tallied.yml picked the color (cards.languageColorOverrides). */
    readonly colorChosen?: true;
  }[];
  readonly count: number;
  readonly lines: number;
  /** The group or repo the card counts, or undefined for all groups together. */
  readonly scope?: ScopeLabel | undefined;
}

export function languagesFigures(
  file: DataFile,
  config: Pick<ResolvedConfig, "languages"> & {
    readonly cards?: Pick<ResolvedConfig["cards"], "languageColorOverrides">;
  },
  scope?: CardScope,
): LanguagesFigures {
  const span = scopedYear(file, scope);
  const languages = linesAndLanguages(file, cardLanguageSettings(config), span).languages ?? [];
  const all = sumLanguageLines(rowsIn(file, span).map((row) => row.languages));
  return {
    languages: languages.map(({ name, share, added, removed }) =>
      withColor({ name, share, lines: added + removed }, config.cards?.languageColorOverrides),
    ),
    count: all.filter((language) => language.name !== OTHER_LANGUAGE).length,
    lines: all.reduce((sum, language) => sum + language.added + language.removed, 0),
    scope: scopeLabel(file, scope),
  };
}
