// The first v1 metrics, computed from the data file's rows, so cards, widgets and trophies all get the same numbers.
// The language split also takes the user's configured top and minimum share (`languages` in tallied.yml), which the
// data file doesn't hold, so every caller passes the resolved config's.
//
// - activity counts: commits, PRs opened and merged, reviews and issues opened, and active days (days with any of them);
// - lines and languages: lines added and removed, imported lines apart, and the languages by lines changed (added plus
//   removed), the top `languages.top` by name and the rest, with any under `languages.minShare` of the total, as Other;
// - languages over time: the same languages' lines changed in each calendar month, every month from the first with any
//   language lines to the last, so a series has no gaps.
//
// A scope picks the rows: all groups together (the default), one group by label, or one shown repo by its key, and an
// optional span of dates, both ends included. A repo row shows what its show level allows: an anonymous row at
// "counts" has no lines and one at "counts" or "lines" no languages, and the metrics say so with undefined rather than
// report zero.

import { byLinesChanged, type LanguageLineCount, sumLanguageLines } from "../languages/language-lines.ts";
import { OTHER_LANGUAGE } from "../languages/languages.ts";
import type { ResolvedConfig } from "../schema/config.ts";
import type { DataFile, GroupDayRow, RepoDayRow } from "../schema/data-file.ts";

/** Which rows a metric reads: all groups (no target), one group, or one shown repo, and an optional span of days. */
export type MetricScope = (
  | { readonly group?: string | null; readonly repo?: never }
  | { readonly repo: string; readonly group?: never }
) & {
  /** The first day counted, as YYYY-MM-DD; the whole file when left out. */
  readonly from?: string;
  /** The last day counted, as YYYY-MM-DD. */
  readonly to?: string;
};

/** The user's language settings, as the resolved config holds them. */
export type LanguageSettings = ResolvedConfig["languages"];

export interface ActivityCounts {
  readonly commits: number;
  readonly prsOpened: number;
  readonly prsMerged: number;
  readonly reviews: number;
  readonly issuesOpened: number;
  readonly activeDays: number;
}

export interface LanguageShare extends LanguageLineCount {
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

type Row = GroupDayRow | RepoDayRow;

/** The rows a scope picks, in date order. */
function rowsIn(file: DataFile, scope: MetricScope): Row[] {
  const inSpan = (date: string) =>
    (scope.from === undefined || date >= scope.from) && (scope.to === undefined || date <= scope.to);
  if (scope.repo !== undefined) {
    const key = scope.repo;
    return file.repoDays.filter((row) => row.repo === key && inSpan(row.date));
  }
  const group = scope.group ?? null;
  return file.days.filter((row) => row.group === group && inSpan(row.date));
}

export function activityCounts(file: DataFile, scope: MetricScope = {}): ActivityCounts {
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
function shows(file: DataFile, scope: MetricScope): { lines: boolean; languages: boolean } {
  if (scope.repo === undefined) return { lines: true, languages: true };
  const rows = file.repoDays.filter((row) => row.repo === scope.repo);
  // A repo's rows all share its show level, so any row tells; a repo with no rows shows nothing either way.
  return { lines: rows.some((row) => "linesAdded" in row), languages: rows.some((row) => "languages" in row) };
}

export function linesAndLanguages(
  file: DataFile,
  settings: LanguageSettings,
  scope: MetricScope = {},
): LinesAndLanguages {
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
    languages: visible.languages ? folded(sumLanguageLines(rows.map((row) => row.languages)), settings) : undefined,
  };
}

export function languagesOverTime(
  file: DataFile,
  settings: LanguageSettings,
  scope: MetricScope = {},
): LanguagesOverTime {
  const rows = rowsIn(file, scope);
  if (!shows(file, scope).languages) return { languages: [], months: [] };
  const named = folded(sumLanguageLines(rows.map((row) => row.languages)), settings).map((language) => language.name);
  const listed = new Set(named);
  const emptyMonth = () => Object.fromEntries(named.map((name) => [name, 0])) as Record<string, number>;
  const byMonth = new Map<string, Record<string, number>>();
  for (const row of rows) {
    for (const language of row.languages ?? []) {
      const lines = language.added + language.removed;
      const name = listed.has(language.name) ? language.name : OTHER_LANGUAGE;
      if (lines === 0 || !listed.has(name)) continue;
      const month = row.date.slice(0, 7);
      const counted = byMonth.get(month) ?? emptyMonth();
      counted[name] = (counted[name] ?? 0) + lines;
      byMonth.set(month, counted);
    }
  }
  const active = [...byMonth.keys()].sort();
  const [first, last] = [active[0], active.at(-1)];
  if (first === undefined || last === undefined) return { languages: named, months: [] };
  return {
    languages: named,
    months: monthsBetween(first, last).map((month) => ({ month, lines: byMonth.get(month) ?? emptyMonth() })),
  };
}

/** The top languages by name, then Other holding the rest, any under the minimum share, and Other itself. */
function folded(all: readonly LanguageLineCount[], settings: LanguageSettings): LanguageShare[] {
  const total = all.reduce((sum, language) => sum + language.added + language.removed, 0);
  if (total === 0) return [];
  const share = (language: LanguageLineCount) => (language.added + language.removed) / total;
  const named = all
    .filter((language) => language.name !== OTHER_LANGUAGE && share(language) >= settings.minShare)
    .sort(byLinesChanged)
    .slice(0, settings.top);
  const namedSet = new Set(named.map((language) => language.name));
  const rest = all.filter((language) => !namedSet.has(language.name));
  const other = {
    name: OTHER_LANGUAGE,
    added: rest.reduce((sum, language) => sum + language.added, 0),
    removed: rest.reduce((sum, language) => sum + language.removed, 0),
  };
  const result = named.map((language) => ({ ...language, share: share(language) }));
  if (other.added + other.removed > 0) result.push({ ...other, share: share(other) });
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
