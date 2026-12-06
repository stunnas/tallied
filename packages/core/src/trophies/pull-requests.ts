// The Pull requests and reviews card's trophies.

import { type Definition, earnedIf, ladder, MIN_SAMPLE, medianOf, sum } from "./year.ts";

export const PULL_REQUEST_TROPHIES: readonly Definition[] = [
  {
    id: "first-merge",
    name: "First Merge",
    about: "A pull request merged",
    card: "pull-requests",
    measure: (year) => earnedIf(year.flow.merged > 0),
  },
  {
    id: "merge-train",
    name: "Merge Train",
    about: "Pull requests merged",
    card: "pull-requests",
    levels: ladder(5, 10, 25, 50, 100),
    measure: (year) => year.flow.merged,
  },
  {
    id: "fast-lane",
    name: "Fast Lane",
    about: "A median merge under an hour",
    from: `${MIN_SAMPLE + 1} merges or more`,
    card: "pull-requests",
    // A median merge under an hour, over 10 merges.
    measure: (year) => {
      if (year.flow.merged <= MIN_SAMPLE) return undefined;
      const median = medianOf(year.flow.timeToMerge.bins);
      // A time bin's toHours isn't in it, so a bin ending at 1 holds merges under an hour.
      return earnedIf(median?.toHours !== undefined && median.toHours <= 1);
    },
  },
  {
    id: "second-pair-of-eyes",
    name: "Second Pair of Eyes",
    about: "Reviews given",
    card: "pull-requests",
    levels: ladder(5, 10, 25, 50, 100),
    measure: (year) => year.depth.reviews,
  },
  {
    id: "thorough",
    name: "Thorough",
    about: "2 comments per review",
    from: `${MIN_SAMPLE + 1} reviews or more`,
    card: "pull-requests",
    // Two comments per review, over 10 reviews.
    measure: (year) => (year.depth.reviews <= MIN_SAMPLE ? undefined : earnedIf(year.depth.commentsPerReview >= 2)),
  },
  {
    id: "well-reviewed",
    name: "Well Reviewed",
    about: "A median first review under a day",
    detail: "A median wait under a day for others' first review of your pull requests",
    from: `${MIN_SAMPLE} first reviews or more`,
    card: "pull-requests",
    needs: ["firstReviewTimes"],
    // A median wait under a day for others' first review of your PRs, from 10 first reviews or more.
    measure: (year) => {
      const wait = year.flow.firstReviewWait;
      if (wait === undefined || sum(wait.bins.map((bin) => bin.count)) < MIN_SAMPLE) return undefined;
      const median = medianOf(wait.bins);
      // toHours isn't in its bin: the bins ending at 24 or sooner hold waits under a day.
      return earnedIf(median?.toHours !== undefined && median.toHours <= 24);
    },
  },
  {
    id: "many-hands",
    name: "Many Hands",
    about: "Repos with a pull request merged",
    card: "pull-requests",
    // Repos with a merged PR, counted from per-repo rows, so never naming one.
    levels: ladder(2, 3, 5, 7, 10),
    measure: (year) => new Set(year.repoRows.filter((row) => row.prsMerged > 0).map((row) => row.repo)).size,
  },
];
