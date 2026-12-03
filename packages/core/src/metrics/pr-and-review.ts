// The PR-flow and review-depth metrics, computed from the data file's rows over a scope (scope.ts); the figures they
// read, and how each is binned, are in prs/pr-flow.ts. Times are counts by bin, so a "median" is the bin that holds the
// middle PR or review, never an exact time.
//
// - PR flow: the user's PRs opened, merged and closed unmerged; the merged rate, merged out of merged and closed (so a
//   PR still open counts in neither); times to merge by bin and their median bin; PRs by size, undefined for a repo
//   whose show level has no lines; and how long the user's PRs waited for someone else's first review, undefined
//   unless the file was published with firstReviewTimes, and for any repo but a public one.
// - Review depth: the user's reviews, by outcome with each outcome's share; their comments, in all and per review; and
//   the user's response times by bin and their median bin.

import { COMMIT_SIZE_RANGES } from "../commits/commit-style.ts";
import { DURATION_HOUR_RANGES, REVIEW_OUTCOMES, type ReviewOutcome } from "../prs/pr-flow.ts";
import type { DataFile } from "../schema/data-file.ts";
import { type MetricScope, rowsIn, shows } from "./scope.ts";

/** A count of PRs or reviews in one time bin: hours from `fromHours`, up to but not including `toHours`. */
export interface TimeBin {
  readonly fromHours: number;
  readonly toHours: number | undefined;
  readonly count: number;
}

/** Times by bin, and the bin holding the middle one: undefined with none. */
export interface TimeBins {
  readonly bins: readonly TimeBin[];
  readonly medianBin: number | undefined;
}

export interface PrFlowMetric {
  readonly opened: number;
  readonly merged: number;
  readonly closed: number;
  /** Merged out of merged and closed, from 0 to 1; undefined when none has been merged or closed. */
  readonly mergedRate: number | undefined;
  readonly timeToMerge: TimeBins;
  /** PRs opened by lines changed; undefined for a repo whose show level has no lines. */
  readonly sizes:
    | readonly { readonly from: number; readonly to: number | undefined; readonly count: number }[]
    | undefined;
  /** The wait for someone else's first review; undefined unless published (firstReviewTimes, groups and public repos). */
  readonly firstReviewWait: TimeBins | undefined;
}

export interface ReviewDepthMetric {
  readonly reviews: number;
  /** Each outcome with reviews, largest first (ties in REVIEW_OUTCOMES order), with its share of the reviews. */
  readonly outcomes: readonly { readonly outcome: ReviewOutcome; readonly count: number; readonly share: number }[];
  readonly comments: number;
  /** Comments per review; 0 with no reviews. */
  readonly commentsPerReview: number;
  readonly responseTime: TimeBins;
}

/** Adds up a sparse record of counts keyed by bin, into one count per time bin. */
function timeBins(records: readonly (Readonly<Record<string, number>> | undefined)[]): TimeBins {
  const counts = DURATION_HOUR_RANGES.map(() => 0);
  for (const record of records) {
    for (const [bin, n] of Object.entries(record ?? {})) counts[Number(bin)] = (counts[Number(bin)] ?? 0) + n;
  }
  return {
    bins: DURATION_HOUR_RANGES.map((range, bin) => ({ ...range, count: counts[bin] ?? 0 })),
    medianBin: medianBin(counts),
  };
}

/** The bin holding the middle count, the lower middle of an even number: the ⌈n/2⌉-th smallest. */
function medianBin(counts: readonly number[]): number | undefined {
  const total = counts.reduce((sum, n) => sum + n, 0);
  if (total === 0) return undefined;
  let seen = 0;
  for (const [bin, n] of counts.entries()) {
    seen += n;
    if (seen >= Math.ceil(total / 2)) return bin;
  }
  return undefined;
}

/** Whether first-review waits were published for the scope: with firstReviewTimes, for groups and public repos. */
function firstReviewsShown(file: DataFile, scope: MetricScope): boolean {
  if (!file.settings.firstReviewTimes) return false;
  if (scope.repo === undefined) return true;
  return file.repos.some((repo) => repo.key === scope.repo && repo.kind === "public");
}

export function prFlow(file: DataFile, scope: MetricScope = {}): PrFlowMetric {
  const rows = rowsIn(file, scope);
  let opened = 0;
  let merged = 0;
  let closed = 0;
  const sizes = COMMIT_SIZE_RANGES.map(() => 0);
  for (const row of rows) {
    opened += row.prsOpened;
    merged += row.prsMerged;
    closed += row.prsClosed ?? 0;
    row.prSizes?.forEach((n, bin) => {
      sizes[bin] = (sizes[bin] ?? 0) + n;
    });
  }
  return {
    opened,
    merged,
    closed,
    mergedRate: merged + closed === 0 ? undefined : merged / (merged + closed),
    timeToMerge: timeBins(rows.map((row) => row.prMergeHours)),
    sizes: shows(file, scope).lines
      ? COMMIT_SIZE_RANGES.map((range, bin) => ({ ...range, count: sizes[bin] ?? 0 }))
      : undefined,
    firstReviewWait: firstReviewsShown(file, scope) ? timeBins(rows.map((row) => row.prFirstReviewHours)) : undefined,
  };
}

export function reviewDepth(file: DataFile, scope: MetricScope = {}): ReviewDepthMetric {
  const rows = rowsIn(file, scope);
  let reviews = 0;
  let comments = 0;
  const byOutcome = new Map<ReviewOutcome, number>();
  for (const row of rows) {
    reviews += row.reviews;
    comments += row.reviewComments ?? 0;
    for (const outcome of REVIEW_OUTCOMES) {
      const n = row.reviewOutcomes?.[outcome] ?? 0;
      if (n > 0) byOutcome.set(outcome, (byOutcome.get(outcome) ?? 0) + n);
    }
  }
  // Shares are of the reviews with an outcome, which are all of them in a file the reader accepts.
  const withOutcome = [...byOutcome.values()].reduce((sum, n) => sum + n, 0);
  return {
    reviews,
    outcomes: [...byOutcome.entries()]
      .map(([outcome, count]) => ({ outcome, count, share: count / withOutcome }))
      .sort((a, b) => b.count - a.count || REVIEW_OUTCOMES.indexOf(a.outcome) - REVIEW_OUTCOMES.indexOf(b.outcome)),
    comments,
    commentsPerReview: reviews === 0 ? 0 : comments / reviews,
    responseTime: timeBins(rows.map((row) => row.reviewResponseHours)),
  };
}
