// What the Projects card shows, worked out from the data file over the past year (the 365 days ending on the day the
// file was made, as every card counts it): the user's repos and their reach. Repo-level figures cover public and named
// repos only, the ones with entries of their own (metrics/reach-and-life.ts); an unnamed private repo never enters them.
//
// - reposActive: public and named repos the user was active in over the year.
// - active, quiet: those repos with activity, split by when the user was last active in one: active within the last
//   DORMANT_AFTER_DAYS days (core's active, counted only among them), quiet before that; the two add up to
//   reposActive. quietAfterDays: DORMANT_AFTER_DAYS.
// - stars: across public and named repos, as the file was made; followers: undefined when the file has none.
// - releases: the user's releases in the year, in every repo a source owns.
// - testShare: lines in test files out of all lines changed in the year, from 0 to 1; undefined with none shown.
// - top: up to TOP_REPOS public repos, most stars first (ties by name), each with its stars and its releases in the
//   year. Only public repos are named here, never a named private one.
// - repos: the public repos the file names, and the private ones counted only when private.showCount publishes it.
//
// With a scope (cards/scope.ts), releases and test share count only that group or repo. For one repo, the repo-level
// figures are that repo's: 1 or 0 repos with activity, its state, and its stars. For a group they're undefined, since
// repo entries say nothing of groups. followers is undefined on any scoped card, as an account's figure; top is empty and
// repos undefined, since the card names its scope.

import { DORMANT_AFTER_DAYS, projectLife, reach, releases, testShare } from "../metrics/reach-and-life.ts";
import { isActive, rowsIn } from "../metrics/scope.ts";
import type { DataFile } from "../schema/data-file.ts";
import { type CardScope, type ScopeLabel, scopedYear, scopeLabel } from "./scope.ts";
import { cardRepos, pastYear } from "./year.ts";

/** How many repos the wide card lists. */
export const TOP_REPOS = 3;

export interface ProjectsFigures {
  /** Undefined on a group card, as are active, quiet and stars. */
  readonly reposActive: number | undefined;
  readonly active: number | undefined;
  readonly quiet: number | undefined;
  readonly quietAfterDays: number;
  readonly stars: number | undefined;
  readonly followers: number | undefined;
  readonly releases: number;
  readonly testShare: number | undefined;
  readonly top: readonly { readonly name: string; readonly stars: number; readonly releases: number }[];
  /** Undefined on a scoped card, which names its scope. */
  readonly repos: { readonly public: number; readonly private?: number } | undefined;
  /** The group or repo the card counts, or undefined for all groups together. */
  readonly scope?: ScopeLabel | undefined;
}

export function projectsFigures(file: DataFile, scope?: CardScope): ProjectsFigures {
  if (scope !== undefined) return scopedProjects(file, scope);
  const year = pastYear(file);
  const life = projectLife(file, year);
  const top = file.repos
    .filter(
      (repo): repo is Extract<DataFile["repos"][number], { stars?: number }> & { kind: "public" } =>
        repo.kind === "public",
    )
    .map((repo) => ({ key: repo.key, name: repo.name, stars: repo.stars ?? 0 }))
    .sort((x, y) => y.stars - x.stars || (x.name < y.name ? -1 : x.name > y.name ? 1 : 0))
    .slice(0, TOP_REPOS)
    .map(({ key, name, stars }) => ({ name, stars, releases: releases(file, { ...year, repo: key }).releases }));
  const { stars, followers, reposContributedTo } = reach(file, year);
  // Active repos that had activity in the year, so the split adds up to reposContributedTo whatever DORMANT_AFTER_DAYS is.
  const active = life.repos.filter(
    (repo) => repo.state === "active" && repo.lastActive !== undefined && repo.lastActive >= year.from,
  ).length;
  return {
    reposActive: reposContributedTo,
    active,
    quiet: Math.max(0, reposContributedTo - active),
    quietAfterDays: DORMANT_AFTER_DAYS,
    stars,
    followers,
    releases: releases(file, year).releases,
    testShare: testShare(file, year)?.share,
    top,
    repos: cardRepos(file),
  };
}

function scopedProjects(file: DataFile, scope: CardScope): ProjectsFigures {
  const year = scopedYear(file, scope);
  const shared = {
    quietAfterDays: DORMANT_AFTER_DAYS,
    followers: undefined,
    releases: releases(file, year).releases,
    testShare: testShare(file, year)?.share,
    top: [],
    repos: undefined,
    scope: scopeLabel(file, scope),
  };
  if ("group" in scope) {
    return { ...shared, reposActive: undefined, active: undefined, quiet: undefined, stars: undefined };
  }
  const repo = file.repos.find((r) => r.key === scope.repo);
  const withActivity = rowsIn(file, year).some(isActive) ? 1 : 0;
  const life = projectLife(file, pastYear(file)).repos.find((r) => r.key === scope.repo);
  const active = withActivity === 1 && life?.state === "active" ? 1 : 0;
  return {
    ...shared,
    reposActive: withActivity,
    active,
    quiet: withActivity - active,
    stars: repo !== undefined && repo.kind !== "anonymous" ? (repo.stars ?? 0) : 0,
  };
}
