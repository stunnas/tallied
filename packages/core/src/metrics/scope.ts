// Which rows a metric reads, shared by every metric: all groups together (the default), one group by its label, or one
// shown repo by its key, and an optional span of dates, both ends included; what makes a day active; and adding up
// bins (binCounts), with size bins, which a repo whose show level has no lines doesn't show.

import { COMMIT_SIZE_RANGES } from "../commits/commit-style.ts";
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

/** A span of days, both ends included, for a metric over the whole file rather than one group or repo. */
export type MetricSpan = Pick<MetricScope, "from" | "to"> & { readonly group?: never; readonly repo?: never };

/** Whether a YYYY-MM-DD date is in a span, both ends included. */
export function inSpan(date: string, span: Pick<MetricScope, "from" | "to">): boolean {
  return (span.from === undefined || date >= span.from) && (span.to === undefined || date <= span.to);
}

/** The rows a scope picks, in date order. */
export function rowsIn(file: DataFile, scope: MetricScope): Row[] {
  if (scope.repo !== undefined) {
    const key = scope.repo;
    return file.repoDays.filter((row) => row.repo === key && inSpan(row.date, scope));
  }
  const group = scope.group ?? null;
  return file.days.filter((row) => row.group === group && inSpan(row.date, scope));
}

/** Whether the scope's rows can show lines and languages: always for groups, by the row's level for a repo. */
export function shows(file: DataFile, scope: MetricScope): { lines: boolean; languages: boolean } {
  if (scope.repo === undefined) return { lines: true, languages: true };
  const rows = file.repoDays.filter((row) => row.repo === scope.repo);
  // A repo's rows all share its show level, so any row tells; a repo with no rows shows nothing either way.
  return { lines: rows.some((row) => "linesAdded" in row), languages: rows.some((row) => "languages" in row) };
}

/** Whether a row has any activity: a commit, PR opened or merged, review or issue opened. Active days count these. */
export function isActive(row: Row): boolean {
  return row.commits + row.prsOpened + row.prsMerged + row.reviews + row.issuesOpened > 0;
}

/** A count in one bin: values from `from` to `to`, both ends included; `to` is undefined for the last. */
export interface CountBin {
  readonly from: number;
  readonly to: number | undefined;
  readonly count: number;
}

/** A count in one size bin: lines changed from `from` to `to`. */
export type SizeBin = CountBin;

/** Rows' counts in one bin field added up bin by bin, as `ranges` names the bins. */
export function binCounts(
  rows: readonly Row[],
  ranges: readonly { readonly from: number; readonly to: number | undefined }[],
  countsOf: (row: Row) => readonly number[] | undefined,
): CountBin[] {
  const counts = ranges.map(() => 0);
  for (const row of rows) {
    countsOf(row)?.forEach((n, bin) => {
      counts[bin] = (counts[bin] ?? 0) + n;
    });
  }
  return ranges.map((range, bin) => ({ ...range, count: counts[bin] ?? 0 }));
}

/** The scope's sizes added up bin by bin, or undefined when its rows show no lines. */
export function sizeBins(
  file: DataFile,
  scope: MetricScope,
  sizesOf: (row: Row) => readonly number[] | undefined,
): SizeBin[] | undefined {
  if (!shows(file, scope).lines) return undefined;
  return binCounts(rowsIn(file, scope), COMMIT_SIZE_RANGES, sizesOf);
}
