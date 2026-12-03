// The API half's daily counts per repo: PRs opened and merged, reviews and issues opened, each on the day it happened
// in the configured time zone. These are the count fields of core's daily rows; lines and commits come from git.

import { dayFormatter } from "../git/count.ts";
import type { ActivityLists } from "./activity.ts";

export interface ApiDay {
  readonly date: string;
  readonly repo: string;
  readonly prsOpened: number;
  readonly prsMerged: number;
  readonly reviews: number;
  readonly issuesOpened: number;
}

type Counts = { prsOpened: number; prsMerged: number; reviews: number; issuesOpened: number };

/** Daily counts, sorted by date then repo node ID. A time that won't parse is skipped. */
export function apiDays(lists: ActivityLists, timezone: string): ApiDay[] {
  const dayOf = dayFormatter(timezone);
  const days = new Map<string, Counts & { date: string; repo: string }>();
  const add = (repo: string, at: string | undefined, field: keyof Counts) => {
    if (at === undefined) return;
    const date = dayOf(at);
    if (date === undefined) return;
    const key = `${date} ${repo}`;
    const day = days.get(key) ?? { date, repo, prsOpened: 0, prsMerged: 0, reviews: 0, issuesOpened: 0 };
    day[field] += 1;
    days.set(key, day);
  };
  for (const pr of lists.pullRequests) {
    add(pr.repo, pr.createdAt, "prsOpened");
    add(pr.repo, pr.mergedAt, "prsMerged");
  }
  for (const review of lists.reviews) add(review.repo, review.submittedAt, "reviews");
  for (const issue of lists.issues) add(issue.repo, issue.createdAt, "issuesOpened");
  return [...days.values()].sort((a, b) =>
    a.date === b.date ? (a.repo < b.repo ? -1 : a.repo > b.repo ? 1 : 0) : a.date < b.date ? -1 : 1,
  );
}
