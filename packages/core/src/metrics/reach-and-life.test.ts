import { describe, expect, test } from "bun:test";
import type { DataFile } from "../schema/data-file.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import { DORMANT_AFTER_DAYS, projectLife, reach, releases, testShare } from "./reach-and-life.ts";

const NONE = { commits: 0, prsOpened: 0, prsMerged: 0, reviews: 0, issuesOpened: 0 };
const LINES = { linesAdded: 0, linesRemoved: 0, importedAdded: 0, importedRemoved: 0 };
const QUIET = {
  commitHours: {},
  commitTypes: {},
  subjectLengths: [0, 0, 0, 0, 0],
  sessions: 0,
  sessionMinutes: 0,
  sessionLengths: [0, 0, 0, 0],
};

function day(date: string, extra: Partial<DataFile["days"][number]>): DataFile["days"][number] {
  return { date, group: null, ...NONE, ...LINES, ...QUIET, commitSizes: [0, 0, 0, 0, 0, 0], languages: [], ...extra };
}

function repoDay(
  date: string,
  repo: string,
  extra: Partial<DataFile["repoDays"][number]>,
): DataFile["repoDays"][number] {
  return { date, repo, ...NONE, ...LINES, ...QUIET, ...extra };
}

// Generated on 1 July 2026 (UTC). r1 (public) was last active on 3 January, 179 days before; r2 (named) on 2 January,
// 180 days before; r3 (public) has no activity in the file; r4 is anonymous, at counts, with activity that must never
// count.
function file(extra: Partial<DataFile> = {}): DataFile {
  return {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: "2026-07-01T12:00:00Z",
    timezone: "UTC",
    timezoneSet: false,
    settings: {
      sources: [],
      groups: [],
      anonymousRows: [],
      privateGroups: [],
      retiredNumbers: [],
      namedRepos: [],
      namedOwners: [],
      showCount: false,
      firstReviewTimes: false,
      splitCard: false,
      contributionsElsewhere: false,
    },
    followers: 42,
    repos: [
      { key: "r1", kind: "public", name: "octo-cat/site", stars: 10, forks: 2, created: "2025-11-20" },
      { key: "r2", kind: "named", name: "octo-cat/named-app", stars: 3, forks: 1, created: "2026-01-05" },
      { key: "r3", kind: "public", name: "octo-cat/idle", stars: 5, created: "2026-01-28" },
      { key: "r4", kind: "anonymous", name: "Private project 1" },
    ],
    days: [
      day("2026-01-02", { commits: 2, ...LINES, linesAdded: 80, linesRemoved: 20, testLines: 30, releases: 1 }),
      day("2026-03-15", { prsOpened: 1, releases: 2 }),
    ],
    repoDays: [
      repoDay("2026-01-03", "r1", { commits: 1, linesAdded: 50, linesRemoved: 10, testLines: 12, releases: 1 }),
      repoDay("2026-01-02", "r2", { commits: 1, linesAdded: 30, linesRemoved: 10, testLines: 18 }),
      { date: "2026-06-30", repo: "r4", ...NONE, commits: 5, ...QUIET },
      // An anonymous row at counts: no lines.
      { date: "2026-01-02", repo: "r4", ...NONE, commits: 1, ...QUIET },
    ],
    ...extra,
  };
}

describe("reach", () => {
  test("sums public and named repos' stars and forks, counts those the user was active in, and gives followers", () => {
    expect(reach(file())).toEqual({ stars: 18, forks: 3, reposContributedTo: 2, followers: 42 });
  });

  test("never counts an anonymous repo, keeps to a span, and gives no followers when the file has none", () => {
    expect(reach(file(), { from: "2026-01-03" }).reposContributedTo).toBe(1);
    // Up to the 2nd, only r2 was active: r1's day is the 3rd.
    expect(reach(file(), { to: "2026-01-02" }).reposContributedTo).toBe(1);
    const { followers: _, ...withoutFollowers } = file();
    expect(reach(withoutFollowers).followers).toBeUndefined();
  });
});

describe("projectLife", () => {
  test(`marks a repo dormant ${DORMANT_AFTER_DAYS} days after the user was last active in it`, () => {
    const life = projectLife(file());
    expect(life.repos.map((repo) => [repo.key, repo.lastActive, repo.state])).toEqual([
      ["r1", "2026-01-03", "active"],
      ["r2", "2026-01-02", "dormant"],
      ["r3", undefined, "dormant"],
    ]);
    expect(life).toMatchObject({ active: 1, dormant: 2 });
  });

  test("gives repos started by month, every month from the first to the last, and keeps to a span", () => {
    expect(projectLife(file()).startedByMonth).toEqual([
      { month: "2025-11", count: 1 },
      { month: "2025-12", count: 0 },
      { month: "2026-01", count: 2 },
    ]);
    expect(projectLife(file(), { from: "2026-01-01" }).startedByMonth).toEqual([{ month: "2026-01", count: 2 }]);
  });

  test("judges activity up to the span's last day, so a repo is active as of an earlier day", () => {
    const back = projectLife(file(), { to: "2026-03-01" });
    expect(back.repos.map((repo) => repo.state)).toEqual(["active", "active", "dormant"]);
    // r2 and r3 were created in January 2026, so a span ending on 31 December has only r1, and none of its activity.
    const early = projectLife(file(), { to: "2025-12-31" });
    expect(early.repos).toEqual([
      { key: "r1", name: "octo-cat/site", created: "2025-11-20", lastActive: undefined, state: "dormant" },
    ]);
    expect(early.startedByMonth).toEqual([{ month: "2025-11", count: 1 }]);
  });

  test("doesn't let the span's first day change a repo's state, and lists a repo with no creation day", () => {
    const later = projectLife(file(), { from: "2026-02-01" });
    expect(later.repos.map((repo) => repo.state)).toEqual(["active", "dormant", "dormant"]);
    const undated = file({ repos: [{ key: "r1", kind: "public", name: "octo-cat/site" }] });
    expect(projectLife(undated)).toEqual({
      repos: [{ key: "r1", name: "octo-cat/site", created: undefined, lastActive: "2026-01-03", state: "active" }],
      active: 1,
      dormant: 0,
      startedByMonth: [],
    });
  });
});

describe("testShare", () => {
  test("gives a share of 0 when there are lines but none in tests", () => {
    const untested = file({ days: [day("2026-01-02", { commits: 1, linesAdded: 10, linesRemoved: 0 })] });
    expect(testShare(untested)).toEqual({ testLines: 0, lines: 10, share: 0 });
  });

  test("gives test lines out of all lines, and undefined for a repo with no lines shown or no lines", () => {
    expect(testShare(file())).toEqual({ testLines: 30, lines: 100, share: 0.3 });
    expect(testShare(file(), { repo: "r2" })).toEqual({ testLines: 18, lines: 40, share: 0.45 });
    expect(testShare(file(), { repo: "r4" })).toBeUndefined();
    expect(testShare(file(), { from: "2026-03-01" })).toBeUndefined();
  });
});

describe("releases", () => {
  test("gives the total and each month from the first release to the last", () => {
    expect(releases(file())).toEqual({
      releases: 3,
      byMonth: [
        { month: "2026-01", count: 1 },
        { month: "2026-02", count: 0 },
        { month: "2026-03", count: 2 },
      ],
    });
    expect(releases(file(), { repo: "r1" })).toEqual({ releases: 1, byMonth: [{ month: "2026-01", count: 1 }] });
    expect(releases(file(), { repo: "r2" })).toEqual({ releases: 0, byMonth: [] });
  });
});

describe("an empty file", () => {
  test("gives zeros, no followers, no months and no test share", () => {
    const { followers: _, ...rest } = file({ repos: [], days: [], repoDays: [] });
    expect(reach(rest)).toEqual({ stars: 0, forks: 0, reposContributedTo: 0, followers: undefined });
    expect(projectLife(rest)).toEqual({ repos: [], active: 0, dormant: 0, startedByMonth: [] });
    expect(testShare(rest)).toBeUndefined();
    expect(releases(rest)).toEqual({ releases: 0, byMonth: [] });
  });
});
