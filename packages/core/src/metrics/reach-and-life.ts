// The reach, project-life, test-share and release metrics, computed from the data file. Repo-level figures (stars,
// forks, repos contributed to, project life) cover public and named repos only, the ones with entries of their own: an
// unnamed private repo never enters them, not even as a count.
//
// - reach: stars and forks across those repos, as they were when the file was made; how many of them the user was
//   active in over the span (a day with any commit, PR, review or issue, as activityCounts counts them); and the
//   user's followers, undefined when the file has none.
// - project life: each of those repos with its creation day, the last day the user was active in it, and whether it's
//   active (active within DORMANT_AFTER_DAYS of the span's last day, the file's generated day unless `to` says) or
//   dormant; a repo with no activity in the file is dormant. Also how many were created in each month of the span.
// - test share: lines in test files out of all lines, undefined for a repo whose show level has no lines or a span
//   with no lines.
// - releases: the user's releases over the span, in all and by month, every month from the first with a release to the
//   last.

import { addDays, generatedDay, monthsBetween } from "../dates/day.ts";
import type { DataFile, DataFileRepo } from "../schema/data-file.ts";
import { isActive, type MetricScope, rowsIn, shows } from "./scope.ts";

/** Days without the user's activity after which a repo counts as dormant. */
export const DORMANT_AFTER_DAYS = 180;

export interface Reach {
  readonly stars: number;
  readonly forks: number;
  /** Public and named repos the user was active in over the span. */
  readonly reposContributedTo: number;
  readonly followers: number | undefined;
}

export interface ProjectLife {
  readonly repos: readonly {
    readonly key: string;
    readonly name: string;
    readonly created: string | undefined;
    /** The last day the user was active in it, or undefined for none in the file. */
    readonly lastActive: string | undefined;
    readonly state: "active" | "dormant";
  }[];
  readonly active: number;
  readonly dormant: number;
  /** Repos created in each month of the span, every month from the first creation to the last. */
  readonly startedByMonth: readonly { readonly month: string; readonly count: number }[];
}

export interface TestShare {
  readonly testLines: number;
  readonly lines: number;
  /** Test lines out of all lines, from 0 to 1. */
  readonly share: number;
}

export interface Releases {
  readonly releases: number;
  readonly byMonth: readonly { readonly month: string; readonly count: number }[];
}

type NamedRepo = Extract<DataFileRepo, { kind: "public" | "named" }>;

/** The public and named repos, which have entries of their own. */
function namedRepos(file: DataFile): NamedRepo[] {
  return file.repos.filter((repo): repo is NamedRepo => repo.kind !== "anonymous");
}

/** Each named repo's last active day in the span, by key. */
function lastActiveDays(file: DataFile, from?: string, to?: string): Map<string, string> {
  const last = new Map<string, string>();
  for (const row of file.repoDays) {
    if ((from !== undefined && row.date < from) || (to !== undefined && row.date > to) || !isActive(row)) continue;
    if ((last.get(row.repo) ?? "") < row.date) last.set(row.repo, row.date);
  }
  return last;
}

export function reach(file: DataFile, span: { from?: string; to?: string } = {}): Reach {
  const repos = namedRepos(file);
  const active = lastActiveDays(file, span.from, span.to);
  return {
    stars: repos.reduce((sum, repo) => sum + (repo.stars ?? 0), 0),
    forks: repos.reduce((sum, repo) => sum + (repo.forks ?? 0), 0),
    reposContributedTo: repos.filter((repo) => active.has(repo.key)).length,
    followers: file.followers,
  };
}

export function projectLife(file: DataFile, span: { from?: string; to?: string } = {}): ProjectLife {
  const today = span.to ?? generatedDay(file);
  const cutoff = addDays(today, -DORMANT_AFTER_DAYS);
  const last = lastActiveDays(file, undefined, today);
  const repos = namedRepos(file).map((repo) => {
    const lastActive = last.get(repo.key);
    const state: "active" | "dormant" = lastActive !== undefined && lastActive > cutoff ? "active" : "dormant";
    return { key: repo.key, name: repo.name, created: repo.created, lastActive, state };
  });
  const created = repos.flatMap((repo) =>
    repo.created === undefined || (span.from !== undefined && repo.created < span.from) || repo.created > today
      ? []
      : [repo.created.slice(0, 7)],
  );
  return {
    repos,
    active: repos.filter((repo) => repo.state === "active").length,
    dormant: repos.filter((repo) => repo.state === "dormant").length,
    startedByMonth: monthlyCounts(created.map((month) => ({ month, count: 1 }))),
  };
}

/** Counts summed by month, every month from the first to the last with any, in order. */
function monthlyCounts(items: readonly { month: string; count: number }[]): { month: string; count: number }[] {
  const byMonth = new Map<string, number>();
  for (const { month, count } of items) if (count > 0) byMonth.set(month, (byMonth.get(month) ?? 0) + count);
  const months = [...byMonth.keys()].sort();
  const [first, last] = [months[0], months.at(-1)];
  if (first === undefined || last === undefined) return [];
  return monthsBetween(first, last).map((month) => ({ month, count: byMonth.get(month) ?? 0 }));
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
