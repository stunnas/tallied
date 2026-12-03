// The first v1 metrics, read from the data file alone, so cards, widgets and trophies all compute them the same way:
//
// - counts: commits, PRs opened and merged, reviews and issues opened, and active days (days with any of them);
// - lines and languages: lines added and removed, imported lines apart, and the languages by lines changed (added plus
//   removed), the top `languages.top` by name and the rest, with any under `languages.minShare` of the total, as Other;
// - languages over time: the same languages' lines changed in each calendar month, every month from the first active
//   one to the last, so a series has no gaps.
//
// A scope picks the rows: all groups together (the default), one group by label, or one shown repo by its key, and an
// optional span of dates, both ends included. A repo row shows what its show level allows: an anonymous row at
// "counts" has no lines and one at "counts" or "lines" no languages, and the metrics say so with undefined rather than
// report zero.

import { OTHER_LANGUAGE } from "../languages/languages.ts";
import { DEFAULTS } from "../schema/config.ts";
import type { DataFile } from "../schema/data-file.ts";

export interface Scope {
  /** A group's label, or null (the default) for all groups together. Ignored when `repo` is given. */
  readonly group?: string | null;
  /** A shown repo's key in the data file (r1, r2, ...). */
  readonly repo?: string;
  /** The first day counted, as YYYY-MM-DD; the whole file when left out. */
  readonly from?: string;
  /** The last day counted, as YYYY-MM-DD. */
  readonly to?: string;
}

export interface LanguageOptions {
  /** How many languages are named before Other. Default DEFAULTS.languagesTop. */
  readonly top?: number;
  /** A language under this share of all lines changed goes to Other. Default DEFAULTS.languagesMinShare. */
  readonly minShare?: number;
}

export interface Counts {
  readonly commits: number;
  readonly prsOpened: number;
  readonly prsMerged: number;
  readonly reviews: number;
  readonly issuesOpened: number;
  readonly activeDays: number;
}

export interface LanguageShare {
  readonly name: string;
  readonly added: number;
  readonly removed: number;
  /** Lines changed (added plus removed) as a share of all languages' lines changed, from 0 to 1. */
  readonly share: number;
}

export interface LinesAndLanguages {
  /** Undefined for a repo row whose show level has no lines. */
  readonly lines:
    | {
        readonly added: number;
        readonly removed: number;
        readonly importedAdded: number;
        readonly importedRemoved: number;
      }
    | undefined;
  /** Largest first, Other last. Undefined for a repo row whose show level has no languages. */
  readonly languages: readonly LanguageShare[] | undefined;
}

export interface LanguagesOverTime {
  /** The languages in the series, largest over the whole span first, Other last when present. */
  readonly languages: readonly string[];
  /** One entry per calendar month, YYYY-MM, with each language's lines changed that month (0 when none). */
  readonly months: readonly { readonly month: string; readonly lines: Readonly<Record<string, number>> }[];
}

interface Row {
  readonly date: string;
  readonly commits: number;
  readonly prsOpened: number;
  readonly prsMerged: number;
  readonly reviews: number;
  readonly issuesOpened: number;
  readonly linesAdded?: number;
  readonly linesRemoved?: number;
  readonly importedAdded?: number;
  readonly importedRemoved?: number;
  readonly languages?: readonly { readonly name: string; readonly added: number; readonly removed: number }[];
}

/** The rows a scope picks, in date order. */
function rowsIn(file: DataFile, scope: Scope): Row[] {
  const inSpan = (date: string) =>
    (scope.from === undefined || date >= scope.from) && (scope.to === undefined || date <= scope.to);
  if (scope.repo !== undefined) {
    const key = scope.repo;
    return file.repoDays.filter((row) => row.repo === key && inSpan(row.date));
  }
  const group = scope.group ?? null;
  return file.days.filter((row) => row.group === group && inSpan(row.date));
}

export function counts(file: DataFile, scope: Scope = {}): Counts {
  const result = { commits: 0, prsOpened: 0, prsMerged: 0, reviews: 0, issuesOpened: 0, activeDays: 0 };
  for (const row of rowsIn(file, scope)) {
    result.commits += row.commits;
    result.prsOpened += row.prsOpened;
    result.prsMerged += row.prsMerged;
    result.reviews += row.reviews;
    result.issuesOpened += row.issuesOpened;
    if (row.commits + row.prsOpened + row.prsMerged + row.reviews + row.issuesOpened > 0) result.activeDays += 1;
  }
  return result;
}

/** Whether the scope's rows can show lines and languages: always for groups, by the row's level for a repo. */
function shows(file: DataFile, scope: Scope): { lines: boolean; languages: boolean } {
  if (scope.repo === undefined) return { lines: true, languages: true };
  const rows = file.repoDays.filter((row) => row.repo === scope.repo);
  // A repo's rows all share its show level, so any row tells; a repo with no rows shows nothing either way.
  return { lines: rows.some((row) => "linesAdded" in row), languages: rows.some((row) => "languages" in row) };
}

export function linesAndLanguages(file: DataFile, scope: Scope = {}, options: LanguageOptions = {}): LinesAndLanguages {
  const rows = rowsIn(file, scope);
  const visible = shows(file, scope);
  const lines = { added: 0, removed: 0, importedAdded: 0, importedRemoved: 0 };
  for (const row of rows) {
    lines.added += row.linesAdded ?? 0;
    lines.removed += row.linesRemoved ?? 0;
    lines.importedAdded += row.importedAdded ?? 0;
    lines.importedRemoved += row.importedRemoved ?? 0;
  }
  return {
    lines: visible.lines ? lines : undefined,
    languages: visible.languages ? folded(sumLanguages(rows), options) : undefined,
  };
}

export function languagesOverTime(file: DataFile, scope: Scope = {}, options: LanguageOptions = {}): LanguagesOverTime {
  const rows = rowsIn(file, scope);
  if (!shows(file, scope).languages) return { languages: [], months: [] };
  const named = folded(sumLanguages(rows), options).map((language) => language.name);
  const shown = new Set(named);
  const byMonth = new Map<string, Record<string, number>>();
  for (const row of rows) {
    const month = row.date.slice(0, 7);
    const lines = byMonth.get(month) ?? Object.fromEntries(named.map((name) => [name, 0]));
    for (const language of row.languages ?? []) {
      const name = shown.has(language.name) ? language.name : OTHER_LANGUAGE;
      lines[name] = (lines[name] ?? 0) + language.added + language.removed;
    }
    byMonth.set(month, lines);
  }
  const active = [...byMonth.keys()].sort();
  const [first, last] = [active[0], active.at(-1)];
  if (first === undefined || last === undefined) return { languages: named, months: [] };
  return {
    languages: named,
    months: monthsBetween(first, last).map((month) => ({
      month,
      lines: byMonth.get(month) ?? Object.fromEntries(named.map((name) => [name, 0])),
    })),
  };
}

function sumLanguages(rows: readonly Row[]): Map<string, { added: number; removed: number }> {
  const totals = new Map<string, { added: number; removed: number }>();
  for (const row of rows) {
    for (const language of row.languages ?? []) {
      const total = totals.get(language.name) ?? { added: 0, removed: 0 };
      totals.set(language.name, { added: total.added + language.added, removed: total.removed + language.removed });
    }
  }
  return totals;
}

/** The top languages by name, then Other holding the rest, any under the minimum share, and Other itself. */
function folded(totals: Map<string, { added: number; removed: number }>, options: LanguageOptions): LanguageShare[] {
  const top = options.top ?? DEFAULTS.languagesTop;
  const minShare = options.minShare ?? DEFAULTS.languagesMinShare;
  const all = [...totals.entries()].map(([name, t]) => ({ name, added: t.added, removed: t.removed }));
  const total = all.reduce((sum, language) => sum + language.added + language.removed, 0);
  if (total === 0) return [];
  const share = (language: { added: number; removed: number }) => (language.added + language.removed) / total;
  const ranked = all
    .filter((language) => language.name !== OTHER_LANGUAGE)
    .sort((a, b) => b.added + b.removed - (a.added + a.removed) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const named = ranked.filter((language) => share(language) >= minShare).slice(0, top);
  const namedSet = new Set(named.map((language) => language.name));
  const other = all
    .filter((language) => !namedSet.has(language.name))
    .reduce((sum, language) => ({ added: sum.added + language.added, removed: sum.removed + language.removed }), {
      added: 0,
      removed: 0,
    });
  const result = named.map((language) => ({ ...language, share: share(language) }));
  if (other.added + other.removed > 0) result.push({ name: OTHER_LANGUAGE, ...other, share: share(other) });
  return result;
}

/** Every month from `first` to `last`, both YYYY-MM, in order. */
function monthsBetween(first: string, last: string): string[] {
  const months: string[] = [];
  let [year, month] = first.split("-").map(Number) as [number, number];
  for (;;) {
    const current = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
    months.push(current);
    if (current >= last) return months;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
}
