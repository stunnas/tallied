// What the Projects card shows, worked out from the data file over the past year (the 365 days ending on the day the
// file was made, as every card counts it): the user's repos and their reach. Repo-level figures cover public and named
// repos only, the ones with entries of their own (metrics/reach-and-life.ts); an unnamed private repo never enters them.
//
// - reposActive: public and named repos the user was active in over the year.
// - active, quiet: those repos by state as the file's day sees it: active within the last DORMANT_AFTER_DAYS days,
//   or quiet (core's dormant).
// - stars: across public and named repos, as the file was made; followers: undefined when the file has none.
// - releases: the user's releases in the year, in every repo a source owns.
// - testShare: lines in test files out of all lines changed in the year, from 0 to 1; undefined with none shown.
// - top: up to TOP_REPOS public repos, most stars first (ties by name), each with its stars and its releases in the
//   year. Only public repos are named here, never a named private one.
// - repos: the public repos the file names, and the private ones counted only when private.showCount publishes it.

import { projectLife, reach, releases, testShare } from "../metrics/reach-and-life.ts";
import type { DataFile } from "../schema/data-file.ts";
import { cardRepos, pastYear } from "./year.ts";

/** How many repos the wide card lists. */
export const TOP_REPOS = 3;

export interface ProjectsFigures {
  readonly reposActive: number;
  readonly active: number;
  readonly quiet: number;
  readonly stars: number;
  readonly followers: number | undefined;
  readonly releases: number;
  readonly testShare: number | undefined;
  readonly top: readonly { readonly name: string; readonly stars: number; readonly releases: number }[];
  readonly repos: { readonly public: number; readonly private?: number };
}

export function projectsFigures(file: DataFile): ProjectsFigures {
  const year = pastYear(file);
  const life = projectLife(file, year);
  const top = file.repos
    .filter((repo): repo is Extract<DataFile["repos"][number], { kind: "public" | "named" }> => repo.kind === "public")
    .map((repo) => ({
      name: repo.name,
      stars: repo.stars ?? 0,
      releases: releases(file, { ...year, repo: repo.key }).releases,
    }))
    .sort((a, b) => b.stars - a.stars || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .slice(0, TOP_REPOS);
  const { stars, followers, reposContributedTo } = reach(file, year);
  return {
    reposActive: reposContributedTo,
    active: life.active,
    quiet: life.dormant,
    stars,
    followers,
    releases: releases(file, year).releases,
    testShare: testShare(file, year)?.share,
    top,
    repos: cardRepos(file),
  };
}
