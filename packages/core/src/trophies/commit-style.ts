// The Commit style card's trophies. Like the card, they skip merges: the commit-style metric they read counts only
// non-merge commits (metrics/time-and-style.ts), so Committed counts those, as the profile card's commit total does,
// and Tidy History's share is of those.

import type { CommitType } from "../commits/commit-style.ts";
import {
  COMMITS_FROM,
  type Definition,
  earnedIf,
  ladder,
  MIN_SAMPLE,
  medianOf,
  percent,
  sum,
  type Year,
} from "./year.ts";

const typeCount = (year: Year, type: CommitType) => year.style.types.find((t) => t.type === type)?.commits ?? 0;

/** Whether the median of these bins is under `limit`: its bin ends below it. Undefined from fewer than MIN_SAMPLE. */
function medianUnder(bins: readonly { from: number; to: number | undefined; count: number }[], limit: number) {
  if (sum(bins.map((bin) => bin.count)) < MIN_SAMPLE) return undefined;
  const median = medianOf(bins);
  return earnedIf(median?.to !== undefined && median.to < limit);
}

export const COMMIT_STYLE_TROPHIES: readonly Definition[] = [
  {
    id: "committed",
    name: "Committed",
    about: "Commits, merges skipped",
    detail: "Commits in the year, merges skipped",
    card: "commit-style",
    levels: ladder(50, 100, 250, 500, 1000),
    measure: (year) => year.style.commits,
  },
  {
    id: "tidy-history",
    name: "Tidy History",
    about: "Share of Conventional Commits",
    detail: "Share of commits following Conventional Commits",
    from: COMMITS_FROM,
    unit: "%",
    card: "commit-style",
    // The share of Conventional Commits, in percent, from 10 commits or more.
    levels: ladder(50, 60, 70, 80, 90),
    measure: (year) => (year.style.commits < MIN_SAMPLE ? undefined : percent(year.style.conventionalShare)),
  },
  {
    id: "small-steps",
    name: "Small Steps",
    about: "A median commit under 50 lines",
    from: COMMITS_FROM,
    card: "commit-style",
    // A median commit under 50 lines changed.
    measure: (year) => medianUnder(year.style.sizes ?? [], 50),
  },
  {
    id: "clear-subjects",
    name: "Clear Subjects",
    about: "Median subject under 50 characters",
    detail: "A median commit subject under 50 characters",
    from: COMMITS_FROM,
    card: "commit-style",
    // A median subject under 50 characters.
    measure: (year) => medianUnder(year.style.subjectLengths, 50),
  },
  {
    id: "fixer",
    name: "Fixer",
    about: "Commits typed fix",
    card: "commit-style",
    levels: ladder(5, 10, 25, 50, 100),
    measure: (y) => typeCount(y, "fix"),
  },
  {
    id: "builder",
    name: "Builder",
    about: "Commits typed feat",
    card: "commit-style",
    levels: ladder(5, 10, 25, 50, 100),
    measure: (y) => typeCount(y, "feat"),
  },
  {
    id: "docs-keeper",
    name: "Docs Keeper",
    about: "Commits typed docs",
    card: "commit-style",
    levels: ladder(3, 5, 10, 25, 50),
    measure: (y) => typeCount(y, "docs"),
  },
  {
    id: "refactorer",
    name: "Refactorer",
    about: "Commits typed refactor",
    card: "commit-style",
    levels: ladder(3, 5, 10, 25, 50),
    measure: (y) => typeCount(y, "refactor"),
  },
];
