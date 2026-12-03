// How the user's PRs and reviews are described beyond their counts, for the PR-flow and review-depth metrics. The
// collector fills these in from the API's records and the publisher adds them up per row; no single PR or review is
// kept. Each is counted on the day, in the configured time zone, of the event it ends with.
//
// - PRs closed: the user's PRs closed without being merged, on the day they closed (merged ones are prsMerged).
// - Time to merge: hours from a PR's opening to its merge, on the merge day, in RESPONSE_HOUR_BINS.
// - First review: hours from a PR becoming ready (its opening, or the last time it left draft) to the first review by
//   someone other than the user, on that review's day.
// - PR size: lines added plus removed, as GitHub counts them (every file, lockfiles included), on the day the PR
//   opened, in the commit size bins; a PR with no changed lines falls in none. Shown from show level "lines" up.
// - Review outcomes: each of the user's reviews by its state, on the day it was submitted.
// - Review comments: the comments in the user's reviews, on the review's day.
// - Response time: hours from a PR the user reviewed becoming ready to the user's first review of it, on that review's
//   day; later reviews of the same PR aren't timed again.
//
// A time before the start (a review of a PR still in draft) counts in the first bin.

import { COMMIT_SIZE_BINS } from "../commits/commit-style.ts";

/** Each time bin's lower bound in hours: under 1 hour, 1-4 hours, 4-24 hours, 1-3 days, 3-7 days, 7-30 days, more. */
export const RESPONSE_HOUR_BINS = [0, 1, 4, 24, 72, 168, 720] as const;

/** The time bins as text, for descriptions. */
export const RESPONSE_HOUR_BIN_TEXT =
  "under 1 hour, 1-4 hours, 4-24 hours, 1-3 days, 3-7 days, 7-30 days, and 30 days or more";

/** The bin, as a key "0" to "6", for the time from `from` to `to` (ISO instants); undefined if either won't parse. */
export function hourBin(from: string, to: string): string | undefined {
  const hours = (Date.parse(to) - Date.parse(from)) / 3_600_000;
  if (Number.isNaN(hours)) return undefined;
  let bin = 0;
  RESPONSE_HOUR_BINS.forEach((low, index) => {
    if (hours >= low) bin = index;
  });
  return String(bin);
}

/** A PR's size bin key, by the commit size bins, or undefined for a PR with no changed lines. */
export function prSizeBin(lines: number): string | undefined {
  if (!(lines >= 1)) return undefined;
  let bin = 0;
  COMMIT_SIZE_BINS.forEach((low, index) => {
    if (lines >= low) bin = index;
  });
  return String(bin);
}

/** The review outcomes, as the data file names them. */
export const REVIEW_OUTCOMES = ["approved", "changesRequested", "commented", "dismissed"] as const;
export type ReviewOutcome = (typeof REVIEW_OUTCOMES)[number];

/** A review's outcome from GitHub's review state. */
export function reviewOutcome(state: "APPROVED" | "CHANGES_REQUESTED" | "COMMENTED" | "DISMISSED"): ReviewOutcome {
  return (
    {
      APPROVED: "approved",
      CHANGES_REQUESTED: "changesRequested",
      COMMENTED: "commented",
      DISMISSED: "dismissed",
    } as const
  )[state];
}

/** The PR and review figures of one row; every field is left out when it has nothing. */
export interface PrFlow {
  readonly prsClosed?: number;
  readonly prMergeHours?: Readonly<Record<string, number>>;
  readonly prFirstReviewHours?: Readonly<Record<string, number>>;
  readonly prSizes?: Readonly<Record<string, number>>;
  readonly reviewOutcomes?: Readonly<Partial<Record<ReviewOutcome, number>>>;
  readonly reviewComments?: number;
  readonly reviewResponseHours?: Readonly<Record<string, number>>;
}

export const PR_FLOW_FIELDS = [
  "prsClosed",
  "prMergeHours",
  "prFirstReviewHours",
  "prSizes",
  "reviewOutcomes",
  "reviewComments",
  "reviewResponseHours",
] as const satisfies readonly (keyof PrFlow)[];

/** Adds `from`'s figures into `into`, leaving out what stays empty. */
export function addPrFlow(into: PrFlow, from: PrFlow): PrFlow {
  const out: Record<string, unknown> = { ...into };
  for (const field of PR_FLOW_FIELDS) {
    const a = into[field];
    const b = from[field];
    if (b === undefined) continue;
    if (typeof b === "number") {
      out[field] = ((a as number | undefined) ?? 0) + b;
    } else {
      const sum: Record<string, number> = { ...((a as Record<string, number> | undefined) ?? {}) };
      for (const [key, n] of Object.entries(b)) sum[key] = (sum[key] ?? 0) + n;
      out[field] = sum;
    }
  }
  return withoutEmpty(out as PrFlow);
}

/** The same figures with every zero count and empty record left out. */
export function withoutEmpty(flow: PrFlow): PrFlow {
  const out: Record<string, unknown> = {};
  for (const field of PR_FLOW_FIELDS) {
    const value = flow[field];
    if (typeof value === "number") {
      if (value > 0) out[field] = value;
    } else if (value !== undefined) {
      const kept = Object.fromEntries(Object.entries(value).filter(([, n]) => (n ?? 0) > 0));
      if (Object.keys(kept).length > 0) out[field] = kept;
    }
  }
  return out as PrFlow;
}
