// The API half's daily figures per repo: PRs opened and merged, reviews and issues opened, each on the day it happened
// in the configured time zone, and the PR flow and review figures by core's rules (prs/pr-flow.ts). Lines and commits
// come from git. Releases are counted too, on the day each was published, when the caller passes them.

import { addPrFlowInto, dayFormatter, hourBin, type PrFlow, prSizes, reviewOutcome } from "@tallied/core";
import type { ActivityLists } from "./activity.ts";
import type { GithubRelease } from "./repos.ts";

export interface ApiDay extends PrFlow {
  readonly date: string;
  readonly repo: string;
  readonly prsOpened: number;
  readonly prsMerged: number;
  readonly reviews: number;
  readonly issuesOpened: number;
  /** Releases published that day, of those passed in. */
  readonly releases?: number;
}

type Counts = { prsOpened: number; prsMerged: number; reviews: number; issuesOpened: number };
type Day = Counts & PrFlow & { date: string; repo: string; releases?: number };

/**
 * Daily counts, PR flow figures and the releases passed in, sorted by date then repo node ID. A time that won't parse
 * is skipped, and so is a merge whose PR's opening won't parse, so every merge counted has a time.
 */
export function apiDays(
  lists: ActivityLists & { readonly releases?: readonly GithubRelease[] },
  timezone: string,
): ApiDay[] {
  const dayOf = dayFormatter(timezone);
  const days = new Map<string, Day>();
  const dayAt = (repo: string, at: string | undefined): Day | undefined => {
    if (at === undefined) return undefined;
    const date = dayOf(at);
    if (date === undefined) return undefined;
    const key = `${date} ${repo}`;
    const day = days.get(key) ?? { date, repo, prsOpened: 0, prsMerged: 0, reviews: 0, issuesOpened: 0 };
    days.set(key, day);
    return day;
  };
  /** Adds the PR flow figures to the day of `at`, and one to a count when given. */
  const add = (repo: string, at: string | undefined, flow: PrFlow, count?: keyof Counts) => {
    const day = dayAt(repo, at);
    if (day === undefined) return;
    if (count !== undefined) day[count] += 1;
    addPrFlowInto(day, flow);
  };
  const bin = (key: string | undefined) => (key === undefined ? {} : { [key]: 1 });
  for (const pr of lists.pullRequests) {
    add(pr.repo, pr.createdAt, prSizes(pr.additions + pr.deletions), "prsOpened");
    if (pr.mergedAt !== undefined) {
      const mergeBin = hourBin(pr.createdAt, pr.mergedAt);
      if (mergeBin !== undefined) add(pr.repo, pr.mergedAt, { prMergeHours: { [mergeBin]: 1 } }, "prsMerged");
    } else if (pr.state === "CLOSED") {
      add(pr.repo, pr.closedAt, { prsClosed: 1 });
    }
    if (pr.firstReviewAt !== undefined) {
      add(pr.repo, pr.firstReviewAt, { prFirstReviewHours: bin(hourBin(pr.readyAt, pr.firstReviewAt)) });
    }
  }
  // The user's first review of each PR is the one timed; a review whose time won't parse is never first.
  const firstReview = new Map<string, number>();
  for (const review of lists.reviews) {
    const at = Date.parse(review.submittedAt);
    if (Number.isNaN(at)) continue;
    const seen = firstReview.get(review.pullRequest);
    if (seen === undefined || at < seen) firstReview.set(review.pullRequest, at);
  }
  for (const review of lists.reviews) {
    const timed = firstReview.get(review.pullRequest) === Date.parse(review.submittedAt);
    // Only once, should two of the user's reviews of a PR share a time.
    if (timed) firstReview.delete(review.pullRequest);
    add(
      review.repo,
      review.submittedAt,
      {
        reviewOutcomes: { [reviewOutcome(review.state)]: 1 },
        reviewComments: review.comments,
        ...(timed ? { reviewResponseHours: bin(hourBin(review.pullRequestReadyAt, review.submittedAt)) } : {}),
      },
      "reviews",
    );
  }
  for (const issue of lists.issues) add(issue.repo, issue.createdAt, {}, "issuesOpened");
  for (const release of lists.releases ?? []) {
    const day = dayAt(release.repo, release.publishedAt);
    if (day !== undefined) day.releases = (day.releases ?? 0) + 1;
  }
  return [...days.values()].sort((a, b) =>
    a.date === b.date ? (a.repo < b.repo ? -1 : a.repo > b.repo ? 1 : 0) : a.date < b.date ? -1 : 1,
  );
}
