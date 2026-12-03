// Which rows a metric reads, shared by every metric: all groups together (the default), one group by its label, or one
// shown repo by its key, and an optional span of dates, both ends included.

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

export type Row = GroupDayRow | RepoDayRow;

/** The rows a scope picks, in date order. */
export function rowsIn(file: DataFile, scope: MetricScope): Row[] {
  const inSpan = (date: string) =>
    (scope.from === undefined || date >= scope.from) && (scope.to === undefined || date <= scope.to);
  if (scope.repo !== undefined) {
    const key = scope.repo;
    return file.repoDays.filter((row) => row.repo === key && inSpan(row.date));
  }
  const group = scope.group ?? null;
  return file.days.filter((row) => row.group === group && inSpan(row.date));
}

/** Whether the scope's rows can show lines and languages: always for groups, by the row's level for a repo. */
export function shows(file: DataFile, scope: MetricScope): { lines: boolean; languages: boolean } {
  if (scope.repo === undefined) return { lines: true, languages: true };
  const rows = file.repoDays.filter((row) => row.repo === scope.repo);
  // A repo's rows all share its show level, so any row tells; a repo with no rows shows nothing either way.
  return { lines: rows.some((row) => "linesAdded" in row), languages: rows.some((row) => "languages" in row) };
}

/** The day the file was generated, in its own time zone, as YYYY-MM-DD: the "today" a current streak is counted to. */
export function generatedDay(file: DataFile): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: file.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(file.generatedAt));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** The day after (or, with -1, before) a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}
