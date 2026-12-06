// The Languages card's trophies. Shares are of all language lines, Other included, but Other is never a language of its
// own here.

import { OTHER_LANGUAGE } from "../languages/languages.ts";
import { type Definition, earnedIf, LINES_FROM, ladder, MIN_LINES, sum, type Year } from "./year.ts";

const linesOf = (language: { added: number; removed: number }) => language.added + language.removed;

/** Each named language's share of all language lines, or undefined with fewer than MIN_LINES. */
function shares(year: Year): number[] | undefined {
  const total = sum(year.languages.map(linesOf));
  if (total < MIN_LINES) return undefined;
  return year.languages.filter((l) => l.name !== OTHER_LANGUAGE).map((l) => linesOf(l) / total);
}

const withShares = (rule: (shares: number[]) => boolean) => (year: Year) => {
  const all = shares(year);
  return all === undefined ? undefined : earnedIf(rule(all));
};

export const LANGUAGE_TROPHIES: readonly Definition[] = [
  {
    id: "polyglot",
    name: "Polyglot",
    about: "Languages with lines changed",
    card: "languages",
    // Languages with lines changed, by name.
    levels: ladder(2, 3, 5, 7, 10),
    measure: (year) => year.languages.filter((l) => l.name !== OTHER_LANGUAGE && linesOf(l) > 0).length,
  },
  {
    id: "well-rounded",
    name: "Well Rounded",
    about: "3 languages each over 10% of lines",
    detail: "Three languages, each over 10% of lines changed",
    from: LINES_FROM,
    card: "languages",
    // Three languages each over 10%.
    measure: withShares((all) => all.filter((share) => share > 0.1).length >= 3),
  },
  {
    id: "specialist",
    name: "Specialist",
    about: "80%+ of lines in one language",
    detail: "80% or more of lines changed in one language",
    from: LINES_FROM,
    card: "languages",
    // One language with 80% or more.
    measure: withShares((all) => all.some((share) => share >= 0.8)),
  },
  {
    id: "bilingual",
    name: "Bilingual",
    about: "2 languages each over 30% of lines",
    detail: "Two languages, each over 30% of lines changed",
    from: LINES_FROM,
    card: "languages",
    // Two languages each over 30%.
    measure: withShares((all) => all.filter((share) => share > 0.3).length >= 2),
  },
];
