// The reach, project-life, test-share and release metrics, computed from the data file. Repo-level figures (stars,
// forks, repos contributed to, project life) cover public and named repos only, the ones with entries of their own: an
// unnamed private repo never enters them, not even as a count. reach and projectLife take only a span of days
// (MetricSpan), since repo entries carry no group; testShare and releases take any scope (scope.ts).
//
// - reach: stars and forks across those repos, as they were when the file was made; how many of them the user was
//   active in over the span (a day with any commit, PR, review or issue, as activityCounts counts them); and the
//   user's followers, undefined when the file has none.
// - project life: each of those repos that existed by the span's last day (the file's generated day unless `to` says
//   otherwise; a repo with no creation day is always listed), with its creation day, the last day by then the user was active in it, and whether it's active (last
//   active fewer than DORMANT_AFTER_DAYS days before) or dormant, as is a repo with no activity by then. The span's
//   first day doesn't change a repo's state. Also how many were created in each month, every month from the first
//   creation in the span to the last.
// - test share: lines in test files out of all lines; 0 when there are lines but none in tests, undefined for a repo
//   whose show level has no lines or a span with no lines.
// - releases: the user's releases over the span, in all and by month, every month from the first with a release to the
//   last.

import { addDays, filledMonths, generatedDay } from "../dates/day.ts";
import type { DataFile, DataFileRepo } from "../schema/data-file.ts";
import { inSpan, isActive, type MetricScope, type MetricSpan, rowsIn, shows } from "./scope.ts";

/** Days without the user's activity after which a repo counts as dormant. */
export const DORMANT_AFTER_DAYS = 180;

export interface Reach {
  readonly stars: number;
  readonly forks: number;
  /** Public and named repos the user was active in over the span. */
  readonly reposContributedTo: number;
  readonly followers: number | undefined;
}

export type ProjectState = "active" | "dormant";

export interface ProjectLifeRepo {
  readonly key: string;
  readonly name: string;
  readonly created: string | undefined;
  /** The last day, up to the span's last, the user was active in it; undefined for none by then. */
  readonly lastActive: string | undefined;
  readonly state: ProjectState;
}

/** A count for one month, YYYY-MM. */
export interface MonthCount {
  readonly month: string;
  readonly count: number;
}

export interface ProjectLife {
  readonly repos: readonly ProjectLifeRepo[];
  readonly active: number;
  readonly dormant: number;
  /** Repos created in each month of the span, every month from the first creation to the last. */
  readonly startedByMonth: readonly MonthCount[];
}

export interface TestShare {
  readonly testLines: number;
  readonly lines: number;
  /** Test lines out of all lines, from 0 to 1. */
  readonly share: number;
}

export interface Releases {
  readonly releases: number;
  readonly byMonth: readonly MonthCount[];
}

/** A repo with an entry of its own: public, or private and named. */
export type PublicOrNamedRepo = Extract<DataFileRepo, { kind: "public" | "named" }>;

/** The public and named repos, which have entries of their own. */
function publicAndNamedRepos(file: DataFile): PublicOrNamedRepo[] {
  return file.repos.filter((repo): repo is PublicOrNamedRepo => repo.kind !== "anonymous");
}

/** The last day in the span the user was active in each public or named repo, by key; no other repo is in it. */
function lastActiveDays(file: DataFile, span: MetricSpan): Map<string, string> {
  const keys = new Set(publicAndNamedRepos(file).map((repo) => repo.key));
  const last = new Map<string, string>();
  for (const row of file.repoDays) {
    if (!keys.has(row.repo) || !inSpan(row.date, span) || !isActive(row)) continue;
    if ((last.get(row.repo) ?? "") < row.date) last.set(row.repo, row.date);
  }
  return last;
}

/** Counts summed by month, every month from the first to the last with any, in order. */
function monthlyCounts(items: readonly MonthCount[]): MonthCount[] {
  const byMonth = new Map<string, number>();
  for (const { month, count } of items) if (count > 0) byMonth.set(month, (byMonth.get(month) ?? 0) + count);
  return filledMonths(byMonth, () => 0).map(({ month, value }) => ({ month, count: value }));
}

export function reach(file: DataFile, span: MetricSpan = {}): Reach {
  const repos = publicAndNamedRepos(file);
  const active = lastActiveDays(file, span);
  return {
    stars: repos.reduce((sum, repo) => sum + (repo.stars ?? 0), 0),
    forks: repos.reduce((sum, repo) => sum + (repo.forks ?? 0), 0),
    reposContributedTo: active.size,
    followers: file.followers,
  };
}

export function projectLife(file: DataFile, span: MetricSpan = {}): ProjectLife {
  const asOf = span.to ?? generatedDay(file);
  const cutoff = addDays(asOf, -DORMANT_AFTER_DAYS);
  const last = lastActiveDays(file, { to: asOf });
  const repos: ProjectLifeRepo[] = publicAndNamedRepos(file)
    .filter((repo) => repo.created === undefined || repo.created <= asOf)
    .map((repo) => {
      const lastActive = last.get(repo.key);
      const state: ProjectState = lastActive !== undefined && lastActive > cutoff ? "active" : "dormant";
      return { key: repo.key, name: repo.name, created: repo.created, lastActive, state };
    });
  return {
    repos,
    active: repos.filter((repo) => repo.state === "active").length,
    dormant: repos.filter((repo) => repo.state === "dormant").length,
    startedByMonth: monthlyCounts(
      repos.flatMap((repo) =>
        repo.created === undefined || !inSpan(repo.created, { ...span, to: asOf })
          ? []
          : [{ month: repo.created.slice(0, 7), count: 1 }],
      ),
    ),
  };
}

export function testShare(file: DataFile, scope: MetricScope = {}): TestShare | undefined {
  if (!shows(file, scope).lines) return undefined;
  let testLines = 0;
  let lines = 0;
  for (const row of rowsIn(file, scope)) {
    testLines += row.testLines ?? 0;
    lines += (row.linesAdded ?? 0) + (row.linesRemoved ?? 0);
  }
  return lines === 0 ? undefined : { testLines, lines, share: testLines / lines };
}

export function releases(file: DataFile, scope: MetricScope = {}): Releases {
  const items = rowsIn(file, scope).map((row) => ({ month: row.date.slice(0, 7), count: row.releases ?? 0 }));
  return { releases: items.reduce((sum, item) => sum + item.count, 0), byMonth: monthlyCounts(items) };
}
