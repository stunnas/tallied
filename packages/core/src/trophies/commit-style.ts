// The Commit style card's trophies. Like the card, they skip merges: the commit-style metric they read counts only
// non-merge commits (metrics/time-and-style.ts), so Committed counts those and Tidy History's share is of those. The
// profile card's commit total counts merges, so Committed can be lower than it by the merges.

import type { CommitType } from "../commits/commit-style.ts";
import { type Definition, earnedIf, ladder, MIN_SAMPLE, medianOf, percent, sum, type Year } from "./year.ts";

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
    card: "commit-style",
    levels: ladder(50, 100, 250, 500, 1000),
    measure: (year) => year.style.commits,
  },
  {
    id: "tidy-history",
    name: "Tidy History",
    card: "commit-style",
    // The share of Conventional Commits, in percent, from 10 commits or more.
    levels: ladder(50, 60, 70, 80, 90),
    measure: (year) => (year.style.commits < MIN_SAMPLE ? undefined : percent(year.style.conventionalShare)),
  },
  {
    id: "small-steps",
    name: "Small Steps",
    card: "commit-style",
    // A median commit under 50 lines changed.
    measure: (year) => medianUnder(year.style.sizes ?? [], 50),
  },
  {
    id: "clear-subjects",
    name: "Clear Subjects",
    card: "commit-style",
    // A median subject under 50 characters.
    measure: (year) => medianUnder(year.style.subjectLengths, 50),
  },
  {
    id: "fixer",
    name: "Fixer",
    card: "commit-style",
    levels: ladder(5, 10, 25, 50, 100),
    measure: (y) => typeCount(y, "fix"),
  },
  {
    id: "builder",
    name: "Builder",
    card: "commit-style",
    levels: ladder(5, 10, 25, 50, 100),
    measure: (y) => typeCount(y, "feat"),
  },
  {
    id: "docs-keeper",
    name: "Docs Keeper",
    card: "commit-style",
    levels: ladder(3, 5, 10, 25, 50),
    measure: (y) => typeCount(y, "docs"),
  },
  {
    id: "refactorer",
    name: "Refactorer",
    card: "commit-style",
    levels: ladder(3, 5, 10, 25, 50),
    measure: (y) => typeCount(y, "refactor"),
  },
];
