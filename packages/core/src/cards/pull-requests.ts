// What the Pull requests card shows, worked out from the data file over the past year (the 365 days ending on the day
// the file was made, as every card counts it): what happened to the user's pull requests, how fast they merged, and
// the reviews the user gave.
//
// - opened, merged, closed: the user's PRs opened, merged and closed unmerged in the year. A PR merged or closed in
//   the year may have opened before it, so how many are still open can't be told from these, and isn't shown.
// - mergeTime: the time range holding the middle merged PR (core's PR times are kept only by range, prs/pr-flow.ts's
//   DURATION_HOUR_RANGES), undefined with none merged.
// - reviews and commentsPerReview: the user's reviews of others' PRs, and their comments per review (0 with none).
// - waitTime: the range holding the middle wait, either for someone else's first review of the user's PRs
//   (`firstReview`), where the file publishes those (tallied.yml's firstReviewTimes), or else for the user's response
//   to a review request (`response`); its range undefined with none.
// - repos: the public repos the file names, and the private ones counted only when private.showCount publishes it.
//
// With a scope (cards/scope.ts), every figure counts only that group or repo, and `scope` names it, and repos is
// undefined, since the card names its scope instead.

import { prFlow, reviewDepth, type TimeBins } from "../metrics/pr-and-review.ts";
import type { DataFile } from "../schema/data-file.ts";
import { type CardScope, type ScopeLabel, scopedYear, scopeLabel } from "./scope.ts";
import { cardRepos } from "./year.ts";

/** A time range in hours, from `fromHours` up to `toHours`, which is undefined for the last range, with no end. */
export interface HourRange {
  readonly fromHours: number;
  readonly toHours: number | undefined;
}

interface PullRequestsCounts {
  readonly opened: number;
  readonly merged: number;
  readonly closed: number;
  readonly mergeTime: HourRange | undefined;
  readonly reviews: number;
  readonly commentsPerReview: number;
  readonly waitTime: { readonly kind: "firstReview" | "response"; readonly range: HourRange | undefined };
}

/** The repos counted, as year.ts's cardRepos gives them, on a card over all groups; a scoped card names its scope. */
export type PullRequestsFigures = PullRequestsCounts &
  (
    | { readonly scope?: undefined; readonly repos: { readonly public: number; readonly private?: number } }
    | { readonly scope: ScopeLabel; readonly repos?: undefined }
  );

const medianRange = ({ bins, medianBin }: TimeBins): HourRange | undefined => {
  const bin = medianBin === undefined ? undefined : bins[medianBin];
  return bin === undefined ? undefined : { fromHours: bin.fromHours, toHours: bin.toHours };
};

export function pullRequestsFigures(file: DataFile, scope?: CardScope): PullRequestsFigures {
  const year = scopedYear(file, scope);
  const flow = prFlow(file, year);
  const depth = reviewDepth(file, year);
  const figures = {
    opened: flow.opened,
    merged: flow.merged,
    closed: flow.closed,
    mergeTime: medianRange(flow.timeToMerge),
    reviews: depth.reviews,
    commentsPerReview: depth.commentsPerReview,
    waitTime:
      flow.firstReviewWait === undefined
        ? { kind: "response" as const, range: medianRange(depth.responseTime) }
        : { kind: "firstReview" as const, range: medianRange(flow.firstReviewWait) },
  };
  return scope === undefined ? { ...figures, repos: cardRepos(file) } : { ...figures, scope: scopeLabel(file, scope) };
}
