import { describe, expect, test } from "bun:test";
import type { DataFile } from "../schema/data-file.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import { prFlow, reviewDepth } from "./pr-and-review.ts";

const NONE = { commits: 0, prsOpened: 0, prsMerged: 0, reviews: 0, issuesOpened: 0 };
const LINES = { linesAdded: 0, linesRemoved: 0, importedAdded: 0, importedRemoved: 0 };
const QUIET = { commitHours: {}, commitTypes: {}, sessions: 0, sessionMinutes: 0 };

function day(date: string, extra: Partial<DataFile["days"][number]>): DataFile["days"][number] {
  return { date, group: null, ...NONE, ...LINES, ...QUIET, commitSizes: [0, 0, 0, 0, 0, 0], languages: [], ...extra };
}

// The 2nd: three PRs opened (sizes 1-9, 10-49, over 5,000), two merged (under an hour, and 1 to 3 days), one closed
// unmerged, one first reviewed by someone else 4 to 24 hours in; three reviews (two approvals, a comment review), four
// comments, two first responses at 1 to 4 hours. The 3rd: a third merge at 1 to 3 days, and changes requested after
// 3 to 7 days.
const DAYS = [
  day("2026-03-02", {
    prsOpened: 3,
    prsMerged: 2,
    prsClosed: 1,
    prMergeHours: { "0": 1, "3": 1 },
    prSizes: [1, 1, 0, 0, 0, 1],
    prFirstReviewHours: { "2": 1 },
    reviews: 3,
    reviewOutcomes: { approved: 2, commented: 1 },
    reviewComments: 4,
    reviewResponseHours: { "1": 2 },
  }),
  day("2026-03-03", {
    prsMerged: 1,
    prMergeHours: { "3": 1 },
    reviews: 1,
    reviewOutcomes: { changesRequested: 1 },
    reviewResponseHours: { "4": 1 },
  }),
  day("2026-03-02", { group: "Work", prsOpened: 1, prsMerged: 1, prMergeHours: { "0": 1 } }),
];

function file(extra: Partial<DataFile> = {}, settings: Partial<DataFile["settings"]> = {}): DataFile {
  return {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: "2026-03-10T12:00:00Z",
    timezone: "UTC",
    settings: {
      sources: [],
      groups: [{ label: "Work" }],
      anonymousRows: [],
      namedRepos: [],
      namedOwners: [],
      showCount: false,
      firstReviewTimes: true,
      ...settings,
    },
    repos: [
      { key: "r1", kind: "public", name: "octo-cat/site" },
      { key: "r2", kind: "anonymous", name: "Private project 1" },
    ],
    days: DAYS,
    repoDays: [
      {
        date: "2026-03-02",
        repo: "r1",
        ...NONE,
        prsOpened: 1,
        ...LINES,
        ...QUIET,
        prSizes: [0, 1, 0, 0, 0, 0],
        prFirstReviewHours: { "1": 1 },
      },
      // An anonymous row at counts: no lines, so no sizes.
      { date: "2026-03-02", repo: "r2", ...NONE, prsOpened: 1, prsMerged: 1, ...QUIET, prMergeHours: { "6": 1 } },
    ],
    ...extra,
  };
}

describe("prFlow", () => {
  test("counts PRs opened, merged and closed, and the merged rate out of merged and closed", () => {
    const flow = prFlow(file());
    expect(flow).toMatchObject({ opened: 3, merged: 3, closed: 1, mergedRate: 3 / 4 });
    expect(flow.sizes?.map((s) => s.count)).toEqual([1, 1, 0, 0, 0, 1]);
    expect(flow.sizes?.[5]).toEqual({ from: 5001, to: undefined, count: 1 });
  });

  test("gives times to merge by bin, and the bin holding the middle one", () => {
    const { timeToMerge } = prFlow(file());
    expect(timeToMerge.bins.map((b) => b.count)).toEqual([1, 0, 0, 2, 0, 0, 0]);
    expect(timeToMerge.bins[3]).toEqual({ fromHours: 24, toHours: 72, count: 2 });
    expect(timeToMerge.bins[6]).toEqual({ fromHours: 720, toHours: undefined, count: 0 });
    // Three merges: the second smallest is in the 1-3 day bin.
    expect(timeToMerge.medianBin).toBe(3);
  });

  test("takes the lower middle bin for an even number, and none for no PRs", () => {
    const even = file({ days: [day("2026-03-02", { prsMerged: 4, prMergeHours: { "0": 2, "5": 2 } })] });
    expect(prFlow(even).timeToMerge.medianBin).toBe(0);
    const empty = prFlow(file({ days: [] }));
    expect(empty).toMatchObject({ opened: 0, merged: 0, closed: 0, mergedRate: undefined });
    expect(empty.timeToMerge.medianBin).toBeUndefined();
  });

  test("gives first-review waits for groups and public repos only when the file was published with them", () => {
    expect(prFlow(file()).firstReviewWait?.bins.map((b) => b.count)).toEqual([0, 0, 1, 0, 0, 0, 0]);
    expect(prFlow(file(), { repo: "r1" }).firstReviewWait?.medianBin).toBe(1);
    expect(prFlow(file(), { repo: "r2" }).firstReviewWait).toBeUndefined();
    expect(prFlow(file({}, { firstReviewTimes: false })).firstReviewWait).toBeUndefined();
  });

  test("says a repo shown at counts has no sizes with undefined, and works for a group", () => {
    expect(prFlow(file(), { repo: "r2" })).toMatchObject({ opened: 1, merged: 1, sizes: undefined });
    expect(prFlow(file(), { repo: "r2" }).timeToMerge.medianBin).toBe(6);
    expect(prFlow(file(), { group: "Work" })).toMatchObject({ opened: 1, merged: 1, closed: 0, mergedRate: 1 });
  });
});

describe("reviewDepth", () => {
  test("gives outcomes largest first, ties in a fixed order, and comments per review", () => {
    expect(reviewDepth(file())).toMatchObject({
      reviews: 4,
      outcomes: [
        { outcome: "approved", count: 2, share: 0.5 },
        { outcome: "changesRequested", count: 1, share: 0.25 },
        { outcome: "commented", count: 1, share: 0.25 },
      ],
      comments: 4,
      commentsPerReview: 1,
    });
  });

  test("gives response times by bin and the middle one's bin", () => {
    const { responseTime } = reviewDepth(file());
    expect(responseTime.bins.map((b) => b.count)).toEqual([0, 2, 0, 0, 1, 0, 0]);
    expect(responseTime.medianBin).toBe(1);
  });

  test("gives zeros and no median for no reviews", () => {
    expect(reviewDepth(file(), { group: "Work" })).toMatchObject({
      reviews: 0,
      outcomes: [],
      comments: 0,
      commentsPerReview: 0,
      responseTime: { medianBin: undefined },
    });
  });
});
