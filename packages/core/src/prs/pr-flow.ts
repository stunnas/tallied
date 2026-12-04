// How the user's PRs and reviews are described beyond their counts, for the PR-flow and review-depth metrics. The
// collector fills these in from the API's records and the publisher adds them up per row; no record of a single PR or
// review is kept, though on a day with one PR or review a row's bins describe that one. Each figure is counted on the
// day, in the configured time zone, of the event it ends with, except a PR's size, counted on the day it opened.
//
// - PRs closed: the user's PRs closed without being merged, on the day they closed (merged ones are prsMerged).
// - Time to merge: hours from a PR's opening to its merge, on the merge day, in DURATION_HOUR_BINS.
// - First review: hours from a PR becoming ready (its opening, or the last time it left draft) to the first review by
//   someone other than the user, on that review's day. This is a collaborator's timing, so publish/publish.ts holds it
//   back unless the config's `firstReviewTimes` is on.
// - PR size: lines added plus removed, as GitHub counts them (every file, lockfiles included), on the day the PR
//   opened, in the commit size bins; a PR with no changed lines falls in none. Shown from show level "lines" up.
// - Review outcomes: each of the user's reviews by its state, on the day it was submitted.
// - Review comments: the comments in the user's reviews, on the review's day.
// - Response time: hours from a PR the user reviewed becoming ready to the user's first review of it, on that review's
//   day; later reviews of the same PR aren't timed again.
//
// A review from before the PR last became ready (it went back to draft) counts in the first bin; a PR never marked
// ready is timed from its opening.

import { binOf } from "../bins.ts";
import { COMMIT_SIZE_BINS, sizeBin } from "../commits/commit-style.ts";
import { addCounts } from "../publish/sparse.ts";
import type { DataFile } from "../schema/data-file.ts";

/** Each time bin's lower bound in hours; DURATION_HOUR_BIN_TEXT names them. */
export const DURATION_HOUR_BINS = [0, 1, 4, 24, 72, 168, 720] as const;

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
const hoursText = (hours: number) =>
  hours % 24 === 0 && hours > 0 ? plural(hours / 24, "day") : plural(hours, "hour");

/** The time bins as text, "under 1 hour, 1 hour to 4 hours, …, 30 days or more", for descriptions. */
export const DURATION_HOUR_BIN_TEXT = DURATION_HOUR_BINS.map((low, index) => {
  const next = DURATION_HOUR_BINS[index + 1];
  if (index === 0) return `under ${hoursText(next ?? 1)}`;
  return next === undefined ? `${hoursText(low)} or more` : `${hoursText(low)} to ${hoursText(next)}`;
}).join(", ");

/**
 * Each time bin's range in hours, the lower bound included and the upper not; the last has no upper end (undefined).
 * Hours aren't whole numbers, so these aren't bins.ts's binRanges, whose ranges include both ends.
 */
export const DURATION_HOUR_RANGES: readonly { readonly fromHours: number; readonly toHours: number | undefined }[] =
  DURATION_HOUR_BINS.map((low, index) => ({ fromHours: low, toHours: DURATION_HOUR_BINS[index + 1] }));

/** The bin, as a key "0" to "6", for the time from `from` to `to` (ISO instants); undefined if either won't parse. */
export function hourBin(from: string, to: string): string | undefined {
  const hours = (Date.parse(to) - Date.parse(from)) / 3_600_000;
  if (Number.isNaN(hours)) return undefined;
  // A negative time (clock skew) goes in the first bin.
  return String(binOf(DURATION_HOUR_BINS, hours) ?? 0);
}

/**
 * Whether first-review times are published in a row: only with `firstReviewTimes`, and then in group rows (`kind`
 * undefined) and public repos' own rows. The leak test keeps its own copy of this rule, checked from the collected repos.
 */
export function firstReviewsPublished(
  firstReviewTimes: boolean,
  kind: DataFile["repos"][number]["kind"] | undefined,
): boolean {
  return firstReviewTimes && (kind === undefined || kind === "public");
}

/** The review outcomes, as the data file names them. */
export const REVIEW_OUTCOMES = ["approved", "changesRequested", "commented", "dismissed"] as const;
export type ReviewOutcome = (typeof REVIEW_OUTCOMES)[number];

/** A review's outcome from GitHub's review state. */
export function reviewOutcome(state: "APPROVED" | "CHANGES_REQUESTED" | "COMMENTED" | "DISMISSED"): ReviewOutcome {
  const outcomes = {
    APPROVED: "approved",
    CHANGES_REQUESTED: "changesRequested",
    COMMENTED: "commented",
    DISMISSED: "dismissed",
  } as const;
  return outcomes[state];
}

/** The PR and review figures of one row; every field is left out when it has nothing. */
export interface PrFlow {
  readonly prsClosed?: number;
  readonly reviewComments?: number;
  readonly prMergeHours?: Readonly<Record<string, number>>;
  readonly prFirstReviewHours?: Readonly<Record<string, number>>;
  readonly reviewOutcomes?: Readonly<Partial<Record<ReviewOutcome, number>>>;
  readonly reviewResponseHours?: Readonly<Record<string, number>>;
  /** PRs opened by size, one entry per commit size bin, like commitSizes. */
  readonly prSizes?: readonly number[];
}

const COUNT_FIELDS = ["prsClosed", "reviewComments"] as const satisfies readonly (keyof PrFlow)[];
const RECORD_FIELDS = [
  "prMergeHours",
  "prFirstReviewHours",
  "reviewOutcomes",
  "reviewResponseHours",
] as const satisfies readonly (keyof PrFlow)[];

/** A PR's sizes entry: one PR in the bin for its lines, or nothing for a PR with no changed lines. */
export function prSizes(lines: number): PrFlow {
  const bin = sizeBin(lines);
  if (bin === undefined) return {};
  return { prSizes: COMMIT_SIZE_BINS.map((_, index) => (index === bin ? 1 : 0)) };
}

/** A row's PR figures that can be added to in place. */
export type MutablePrFlow = { -readonly [K in keyof PrFlow]: PrFlow[K] };

/** Adds `from`'s figures to `into`'s, leaving out what stays empty. */
export function addPrFlow(into: PrFlow, from: PrFlow): PrFlow {
  const out: MutablePrFlow = { ...addCounts(into, from, COUNT_FIELDS) };
  for (const field of RECORD_FIELDS) {
    const sum: Record<string, number> = {};
    for (const record of [into[field], from[field]]) {
      for (const [key, n] of Object.entries(record ?? {})) if ((n ?? 0) > 0) sum[key] = (sum[key] ?? 0) + (n ?? 0);
    }
    if (Object.keys(sum).length > 0) out[field] = sum;
  }
  const sizes = COMMIT_SIZE_BINS.map((_, index) => (into.prSizes?.[index] ?? 0) + (from.prSizes?.[index] ?? 0));
  if (sizes.some((n) => n > 0)) out.prSizes = sizes;
  return out;
}

/** Adds `flow` into a row's PR figures in place, leaving out what stays empty. */
export function addPrFlowInto(target: MutablePrFlow, flow: PrFlow): void {
  const sum = addPrFlow(target, flow);
  for (const field of [...COUNT_FIELDS, ...RECORD_FIELDS, "prSizes"] as const) delete target[field];
  Object.assign(target, sum);
}
