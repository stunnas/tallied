// The API half's daily figures per repo: PRs opened and merged, reviews and issues opened, each on the day it happened
// in the configured time zone, and the PR flow and review figures by core's rules (prs/pr-flow.ts). Lines and commits
// come from git.

import { addPrFlow, dayFormatter, hourBin, type PrFlow, prSizeBin, reviewOutcome } from "@tallied/core";
import type { ActivityLists } from "./activity.ts";

export interface ApiDay extends PrFlow {
  readonly date: string;
  readonly repo: string;
  readonly prsOpened: number;
  readonly prsMerged: number;
  readonly reviews: number;
  readonly issuesOpened: number;
}

type Counts = { prsOpened: number; prsMerged: number; reviews: number; issuesOpened: number };
type Day = Counts & PrFlow & { date: string; repo: string };

/** Daily counts, sorted by date then repo node ID. A time that won't parse is skipped. */
export function apiDays(lists: ActivityLists, timezone: string): ApiDay[] {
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
  const add = (repo: string, at: string | undefined, field: keyof Counts, flow: PrFlow = {}) => {
    const day = dayAt(repo, at);
    if (day === undefined) return;
    day[field] += 1;
    Object.assign(day, addPrFlow(day, flow));
  };
  const addFlow = (repo: string, at: string | undefined, flow: PrFlow) => {
    const day = dayAt(repo, at);
    if (day !== undefined) Object.assign(day, addPrFlow(day, flow));
  };
  const bin = (key: string | undefined) => (key === undefined ? {} : { [key]: 1 });
  for (const pr of lists.pullRequests) {
    add(pr.repo, pr.createdAt, "prsOpened", { prSizes: bin(prSizeBin(pr.additions + pr.deletions)) });
    if (pr.mergedAt !== undefined) {
      add(pr.repo, pr.mergedAt, "prsMerged", { prMergeHours: bin(hourBin(pr.createdAt, pr.mergedAt)) });
    } else if (pr.state === "CLOSED") {
      addFlow(pr.repo, pr.closedAt, { prsClosed: 1 });
    }
    if (pr.firstReviewAt !== undefined) {
      addFlow(pr.repo, pr.firstReviewAt, { prFirstReviewHours: bin(hourBin(pr.readyAt, pr.firstReviewAt)) });
    }
  }
  // The user's first review of each PR is the one timed.
  const firstReview = new Map<string, string>();
  for (const review of lists.reviews) {
    const seen = firstReview.get(review.pullRequest);
    if (seen === undefined || Date.parse(review.submittedAt) < Date.parse(seen)) {
      firstReview.set(review.pullRequest, review.submittedAt);
    }
  }
  for (const review of lists.reviews) {
    const timed = firstReview.get(review.pullRequest) === review.submittedAt;
    // Only once, should two of the user's reviews of a PR share a time.
    if (timed) firstReview.delete(review.pullRequest);
    add(review.repo, review.submittedAt, "reviews", {
      reviewOutcomes: { [reviewOutcome(review.state)]: 1 },
      ...(review.comments > 0 ? { reviewComments: review.comments } : {}),
      ...(timed ? { reviewResponseHours: bin(hourBin(review.pullRequestReadyAt, review.submittedAt)) } : {}),
    });
  }
  for (const issue of lists.issues) add(issue.repo, issue.createdAt, "issuesOpened");
  return [...days.values()].sort((a, b) =>
    a.date === b.date ? (a.repo < b.repo ? -1 : a.repo > b.repo ? 1 : 0) : a.date < b.date ? -1 : 1,
  );
}
