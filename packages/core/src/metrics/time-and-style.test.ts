import { describe, expect, test } from "bun:test";
import { addDays } from "../dates/day.ts";
import type { DataFile } from "../schema/data-file.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import { activityCounts } from "./core-metrics.ts";
import { calendar, commitStyle, MAX_CALENDAR_DAYS, sessions, streaks, timePatterns } from "./time-and-style.ts";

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
const NO_SIZES = [0, 0, 0, 0, 0, 0];

/** An all-groups row: activity, then commit style, with lines, sizes and languages filled in. */
function day(date: string, extra: Partial<DataFile["days"][number]>): DataFile["days"][number] {
  return { date, group: null, ...NONE, ...LINES, ...QUIET, commitSizes: NO_SIZES, languages: [], ...extra };
}

// Monday 2 March 2026 to Monday 9 March, generated on Tuesday the 10th (UTC). Active: 2, 3, 4, 6, 8 and 9 March.
const DAYS = [
  day("2026-03-02", {
    commits: 2,
    commitHours: { "9": 1, "14": 1 },
    commitTypes: { feat: 1, fix: 1 },
    commitSizes: [1, 1, 0, 0, 0, 0],
    subjectLengths: [2, 0, 0, 0, 0],
    sessions: 2,
  }),
  day("2026-03-03", { prsOpened: 1 }),
  day("2026-03-04", {
    commits: 3,
    commitHours: { "23": 3 },
    commitTypes: { none: 2, docs: 1 },
    commitSizes: [0, 0, 2, 0, 0, 1],
    subjectLengths: [0, 3, 0, 0, 0],
    sessions: 1,
    sessionMinutes: 45,
  }),
  day("2026-03-06", { reviews: 1 }),
  day("2026-03-08", {
    commits: 1,
    commitHours: { "0": 1 },
    commitTypes: { feat: 1 },
    commitSizes: [1, 0, 0, 0, 0, 0],
    subjectLengths: [1, 0, 0, 0, 0],
    sessions: 1,
  }),
  day("2026-03-09", { issuesOpened: 1 }),
  day("2026-03-04", {
    group: "Work",
    commits: 3,
    commitHours: { "23": 3 },
    commitTypes: { none: 2, docs: 1 },
    subjectLengths: [0, 3, 0, 0, 0],
  }),
];

function file(extra: Partial<DataFile> = {}): DataFile {
  return {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: "2026-03-10T12:00:00Z",
    timezone: "UTC",
    timezoneSet: false,
    settings: {
      sources: [],
      groups: [{ label: "Work" }],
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
    repos: [],
    days: DAYS,
    repoDays: [
      // r1 shows lines and so sizes; r2 is an anonymous row at counts, with neither.
      {
        date: "2026-03-02",
        repo: "r1",
        ...NONE,
        commits: 1,
        ...LINES,
        ...QUIET,
        commitHours: { "9": 1 },
        commitTypes: { feat: 1 },
        commitSizes: [1, 0, 0, 0, 0, 0],
        subjectLengths: [1, 0, 0, 0, 0],
      },
      {
        date: "2026-03-02",
        repo: "r2",
        ...NONE,
        commits: 1,
        ...QUIET,
        commitHours: { "14": 1 },
        commitTypes: { fix: 1 },
        subjectLengths: [1, 0, 0, 0, 0],
      },
    ],
    ...extra,
  };
}

describe("streaks", () => {
  test("counts the current streak back from yesterday while today has nothing yet, and finds the longest", () => {
    // Today, the 10th, is empty; the 9th and 8th are active and the 7th isn't.
    expect(streaks(file())).toEqual({ current: 2, longest: 3, longestFrom: "2026-03-02", longestTo: "2026-03-04" });
  });

  test("counts a day with only a merged PR as active, as activityCounts does", () => {
    const merged = file({ days: [...DAYS, day("2026-03-05", { prsMerged: 1 })] });
    // The 2nd to the 6th is now one run of five, and activityCounts sees the same seven active days.
    expect(streaks(merged, { to: "2026-03-06" })).toMatchObject({ current: 5, longest: 5 });
    expect(activityCounts(merged).activeDays).toBe(7);
  });

  test("counts a day with only a PR, a review or an issue as active", () => {
    // The 3rd has only a PR: without it, the 2nd to the 4th would be two runs.
    expect(streaks(file(), { to: "2026-03-04" }).current).toBe(3);
    expect(streaks(file(), { to: "2026-03-07" }).current).toBe(1);
  });

  test("ends the current streak after a whole day without activity, and ignores days after the span", () => {
    expect(streaks(file(), { to: "2026-03-05" }).current).toBe(3);
    expect(streaks(file({ generatedAt: "2026-03-11T12:00:00Z" })).current).toBe(0);
    expect(streaks(file(), { to: "2026-03-02" })).toEqual({
      current: 1,
      longest: 1,
      longestFrom: "2026-03-02",
      longestTo: "2026-03-02",
    });
  });

  test("keeps the earliest of two equal longest runs, and gives nothing for no activity", () => {
    expect(streaks(file(), { from: "2026-03-06" })).toMatchObject({ longest: 2, longestFrom: "2026-03-08" });
    // From the 3rd to the 9th: runs of 2 (3rd-4th), 1 (6th) and 2 (8th-9th); the first of the two 2s wins.
    expect(streaks(file(), { from: "2026-03-03", to: "2026-03-09" })).toMatchObject({
      current: 2,
      longest: 2,
      longestFrom: "2026-03-03",
    });
    // `from` cuts the current streak too: the 2nd is outside the span.
    expect(streaks(file(), { from: "2026-03-03", to: "2026-03-04" }).current).toBe(2);
    const none = { current: 0, longest: 0, longestFrom: undefined, longestTo: undefined };
    expect(streaks(file({ days: [] }))).toEqual(none);
    expect(streaks(file(), { to: "2026-03-01" })).toEqual(none);
    expect(streaks(file(), { group: "Nobody" })).toEqual(none);
  });

  test("works for a group and a repo", () => {
    expect(streaks(file(), { group: "Work" })).toMatchObject({ current: 0, longest: 1 });
    expect(streaks(file(), { repo: "r1", to: "2026-03-03" })).toMatchObject({ current: 1, longest: 1 });
  });
});

describe("calendar", () => {
  test("gives every day of the span with its commits, PRs opened, reviews and issues", () => {
    const span = calendar(file(), { from: "2026-03-01", to: "2026-03-10" });
    expect(span.days.map((d) => d.contributions)).toEqual([0, 2, 1, 3, 0, 1, 0, 1, 1, 0]);
    expect(span).toMatchObject({ from: "2026-03-01", to: "2026-03-10", max: 3 });
  });

  test("leaves out merged PRs, so a PR opened and merged counts once", () => {
    const merged = file({ days: [day("2026-03-10", { prsOpened: 1, prsMerged: 1 })] });
    expect(calendar(merged, { from: "2026-03-10" }).days).toEqual([{ date: "2026-03-10", contributions: 1 }]);
  });

  test("works for one repo, and covers the 365 days up to `to` when only `to` is given", () => {
    expect(calendar(file(), { repo: "r1", from: "2026-03-02", to: "2026-03-03" }).days).toEqual([
      { date: "2026-03-02", contributions: 1 },
      { date: "2026-03-03", contributions: 0 },
    ]);
    const year = calendar(file(), { to: "2026-03-04" });
    expect(year).toMatchObject({ from: "2025-03-05", to: "2026-03-04", max: 3 });
    expect(year.days).toHaveLength(365);
  });

  test("refuses a date that isn't real and a span over its limit, and gives no days for one ending first", () => {
    expect(() => calendar(file(), { from: "2026-02-30", to: "2026-03-10" })).toThrow("first day must be a real date");
    expect(() => calendar(file(), { from: "2026-03-01", to: "zzzz" })).toThrow("last day must be a real date");
    expect(() => calendar(file(), { from: "2026-3-1", to: "2026-03-10" })).toThrow("first day must be a real date");
    expect(() => calendar(file(), { from: "2026-03-01", to: "2026-03-10x" })).toThrow("last day must be a real date");
    // Exactly MAX_CALENDAR_DAYS days is allowed; one more isn't.
    expect(
      calendar(file(), { from: "2020-01-01", to: addDays("2020-01-01", MAX_CALENDAR_DAYS - 1) }).days,
    ).toHaveLength(MAX_CALENDAR_DAYS);
    expect(() => calendar(file(), { from: "2020-01-01", to: addDays("2020-01-01", MAX_CALENDAR_DAYS) })).toThrow(
      `spans at most ${MAX_CALENDAR_DAYS} days`,
    );
    expect(() => calendar(file(), { from: "2000-01-01", to: "2026-03-10" })).toThrow(
      `spans at most ${MAX_CALENDAR_DAYS} days`,
    );
    expect(calendar(file(), { from: "2026-03-10", to: "2026-03-01" })).toMatchObject({ days: [], max: 0 });
  });

  test("covers the 365 days up to the generated day by default, across a leap day", () => {
    const year = calendar(file({ generatedAt: "2028-03-01T12:00:00Z", days: [] }));
    expect(year.days).toHaveLength(365);
    expect(year).toMatchObject({ from: "2027-03-03", to: "2028-03-01", max: 0 });
    expect(year.days.map((d) => d.date)).toContain("2028-02-29");
  });
});

describe("timePatterns", () => {
  test("counts commits by hour, by weekday from Monday, and by both", () => {
    const patterns = timePatterns(file());
    expect(patterns.byHour.flatMap((n, hour) => (n > 0 ? [[hour, n]] : []))).toEqual([
      [0, 1],
      [9, 1],
      [14, 1],
      [23, 3],
    ]);
    // Monday the 2nd: 2; Wednesday the 4th: 3; Sunday the 8th: 1.
    expect(patterns.byWeekday).toEqual([2, 0, 3, 0, 0, 0, 1]);
    expect(patterns.byWeekdayHour[0]?.[9]).toBe(1);
    expect(patterns.byWeekdayHour[2]?.[23]).toBe(3);
    expect(patterns.byWeekdayHour[6]?.[0]).toBe(1);
    expect(patterns.byWeekdayHour.flat().reduce((sum, n) => sum + n, 0)).toBe(6);
  });

  test("works for a group and a repo", () => {
    expect(timePatterns(file(), { group: "Work" }).byWeekday).toEqual([0, 0, 3, 0, 0, 0, 0]);
    expect(timePatterns(file(), { repo: "r2" }).byHour[14]).toBe(1);
  });

  test("gives zeros for no commits", () => {
    expect(timePatterns(file({ days: [] }))).toEqual({
      byHour: Array(24).fill(0),
      byWeekday: Array(7).fill(0),
      byWeekdayHour: Array.from({ length: 7 }, () => Array(24).fill(0)),
    });
  });
});

describe("sessions", () => {
  test("adds up sessions and their minutes, and gives the average", () => {
    expect(sessions(file())).toMatchObject({ sessions: 4, minutes: 45, averageMinutes: 45 / 4 });
    expect(sessions(file({ days: [] }))).toMatchObject({ sessions: 0, minutes: 0, averageMinutes: 0 });
    expect(sessions(file(), { from: "2026-03-04", to: "2026-03-04" })).toMatchObject({
      sessions: 1,
      minutes: 45,
      averageMinutes: 45,
    });
  });
});

describe("length bins", () => {
  test("sessions by length and commits by subject length, added up bin by bin", () => {
    const binned = file({
      days: [
        day("2026-03-02", {
          commits: 3,
          sessions: 2,
          sessionMinutes: 130,
          sessionLengths: [1, 0, 0, 1],
          subjectLengths: [1, 2, 0, 0, 0],
        }),
        day("2026-03-03", {
          commits: 2,
          sessions: 1,
          sessionMinutes: 40,
          sessionLengths: [0, 1, 0, 0],
          subjectLengths: [0, 1, 1, 0, 0],
        }),
      ],
    });
    expect(sessions(binned).lengths.map((bin) => [bin.from, bin.to, bin.count])).toEqual([
      [0, 29, 1],
      [30, 59, 1],
      [60, 120, 0],
      [121, undefined, 1],
    ]);
    expect(commitStyle(binned).subjectLengths.map((bin) => bin.count)).toEqual([1, 3, 1, 0, 0]);
  });
});

describe("commitStyle", () => {
  test("gives types largest first and none last, the conventional share, and sizes by bin", () => {
    expect(commitStyle(file())).toMatchObject({
      commits: 6,
      merges: 0,
      types: [
        { type: "feat", commits: 2, share: 2 / 6 },
        { type: "docs", commits: 1, share: 1 / 6 },
        { type: "fix", commits: 1, share: 1 / 6 },
        { type: "none", commits: 2, share: 2 / 6 },
      ],
      conventionalShare: 4 / 6,
      sizes: [
        { from: 1, to: 9, count: 2 },
        { from: 10, to: 49, count: 1 },
        { from: 50, to: 199, count: 2 },
        { from: 200, to: 999, count: 0 },
        { from: 1000, to: 5000, count: 0 },
        { from: 5001, to: undefined, count: 1 },
      ],
    });
  });

  test("says a repo shown at counts has no sizes with undefined, and gives zero shares for no commits", () => {
    expect(commitStyle(file(), { repo: "r1" }).sizes?.[0]).toEqual({ from: 1, to: 9, count: 1 });
    expect(commitStyle(file(), { repo: "r2" })).toMatchObject({
      commits: 1,
      types: [{ type: "fix", commits: 1, share: 1 }],
      conventionalShare: 1,
      sizes: undefined,
    });
    expect(commitStyle(file({ days: [] }))).toMatchObject({ commits: 0, merges: 0, types: [], conventionalShare: 0 });
  });

  test("skips merges: typed none with no subject length, they leave the count, none and the share", () => {
    // 5 commits, 2 of them merges; 1 untyped non-merge commit.
    const merged = file({
      days: [day("2026-03-02", { commits: 5, commitTypes: { feat: 2, none: 3 }, subjectLengths: [1, 2, 0, 0, 0] })],
    });
    expect(commitStyle(merged)).toMatchObject({
      commits: 3,
      merges: 2,
      types: [
        { type: "feat", commits: 2, share: 2 / 3 },
        { type: "none", commits: 1, share: 1 / 3 },
      ],
      conventionalShare: 2 / 3,
    });
    // Only merges: none leaves the types altogether.
    const onlyMerges = file({ days: [day("2026-03-02", { commits: 2, commitTypes: { none: 2 } })] });
    expect(commitStyle(onlyMerges)).toMatchObject({ commits: 0, merges: 2, types: [], conventionalShare: 0 });
  });
});
