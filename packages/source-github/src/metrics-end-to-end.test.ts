// Core's v1 metrics, proven end to end on the standard fixture repos: each is built and read with git as a run reads a
// repo, counted, published by core and measured, and every expected number below is fixed from the scenarios' specs,
// never worked out from what was counted. The fixtures' commits all fall in March 2026, so the gap-free monthly series
// is proven by core's own metric tests, not here; so are streaks across days, since the fixtures' active days aren't
// next to each other. The PR-flow and review-depth metrics read figures from GitHub's API, not git, so core's
// metrics/pr-and-review.test.ts proves them.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  activityCounts,
  type CollectedDay,
  calendar,
  commitStyle,
  type DataFile,
  DEFAULTS,
  languagesOverTime,
  linesAndLanguages,
  publish,
  resolveConfig,
  SCHEMA_VERSION,
  sessions,
  streaks,
  timePatterns,
} from "@tallied/core";
import { type BuiltRepo, buildRepo, ME, SCENARIOS, type ScenarioName } from "@tallied/fixtures";
import { countCommits, usersCommit } from "./git/count.ts";
import { readRepo } from "./git/read-repo.ts";

const IDENTITY = { emails: [...ME.emails], login: ME.login };
const SETTINGS = { top: DEFAULTS.languagesTop, minShare: DEFAULTS.languagesMinShare, hide: [] };
const built: BuiltRepo[] = [];
let file: DataFile;

/** One scenario as a collected repo's days, read and counted the way a run does. */
async function daysOf(name: ScenarioName, repo: string): Promise<CollectedDay[]> {
  const fixture = await buildRepo(SCENARIOS[name].spec);
  built.push(fixture);
  fixture.git("config", "uploadpack.allowFilter", "true");
  const commits = await readRepo({ remote: `file://${fixture.dir}`, allowLocal: true, select: usersCommit(IDENTITY) });
  return countCommits(commits, IDENTITY, { timezone: "UTC", coAuthoredLines: "none", exclude: [] }).map((day) => ({
    ...day,
    repo,
    prsOpened: 0,
    prsMerged: 0,
    reviews: 0,
    issuesOpened: 0,
  }));
}

beforeAll(async () => {
  const days = [
    ...(await daysOf("authorship", "R_kgDOauthorship")),
    ...(await daysOf("noise", "R_kgDOnoise")),
    ...(await daysOf("imports", "R_kgDOimports")),
  ];
  const config = resolveConfig({
    schemaVersion: SCHEMA_VERSION,
    sources: [{ label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" }],
  } as never);
  file = publish(
    {
      generatedAt: "2026-12-03T12:00:00Z",
      timezone: "UTC",
      repos: [
        { id: "R_kgDOauthorship", name: "octo-cat/authorship", private: false, groups: ["All"] },
        { id: "R_kgDOnoise", name: "octo-cat/noise", private: true, groups: ["All"] },
        { id: "R_kgDOimports", name: "octo-cat/imports", private: false, groups: ["All"] },
      ],
      days,
    },
    config,
  );
});
afterAll(async () => {
  for (const repo of built) await repo.remove();
});

describe("the v1 core metrics on the fixture repos", () => {
  test("count every commit, the private repo's included: 5 in authorship, 1 in noise, 3 in imports", () => {
    expect(activityCounts(file)).toEqual({
      commits: 9,
      prsOpened: 0,
      prsMerged: 0,
      reviews: 0,
      issuesOpened: 0,
      activeDays: 3,
    });
  });

  test("give lines and languages by the counting rules: no lockfiles or vendored code, imports apart", () => {
    expect(linesAndLanguages(file, SETTINGS)).toEqual({
      lines: { added: 60 + 21 + 5000, removed: 0, importedAdded: 5001, importedRemoved: 5001 },
      languages: [
        { name: "TypeScript", added: 60 + 12 + 5000, removed: 0, share: 5072 / 5081 },
        { name: "Other", added: 9, removed: 0, share: 9 / 5081 },
      ],
    });
    // Markdown's 9 lines are under the default 1% share, so they go to Other; with no minimum they're named.
    const named = linesAndLanguages(file, { ...SETTINGS, minShare: 0 }).languages;
    expect(named?.map((l) => [l.name, l.added])).toEqual([
      ["TypeScript", 5072],
      ["Markdown", 9],
    ]);
  });

  test("show a public repo's own lines, imported lines and languages, and nothing of the private one", () => {
    const key = file.repos.find((repo) => repo.name === "octo-cat/imports")?.key as string;
    expect(linesAndLanguages(file, SETTINGS, { repo: key })).toEqual({
      lines: { added: 5000, removed: 0, importedAdded: 5001, importedRemoved: 5001 },
      languages: [{ name: "TypeScript", added: 5000, removed: 0, share: 1 }],
    });
    expect(file.repos.map((repo) => repo.name)).toEqual(["octo-cat/authorship", "octo-cat/imports"]);
    expect(JSON.stringify(file)).not.toContain("noise");
  });

  test("give March 2026's languages as one month", () => {
    expect(languagesOverTime(file, { ...SETTINGS, minShare: 0 })).toEqual({
      languages: ["TypeScript", "Markdown"],
      months: [{ month: "2026-03", lines: { TypeScript: 5072, Markdown: 9 } }],
    });
  });

  // The user's commits, from the specs: authorship's a, b, c, e and f on Monday 2 March at 10, 11, 12, 14 and 15
  // o'clock (e is mona's with the user as co-author); noise's one at 10 on Wednesday the 4th; imports' three at 9, 10
  // and 11 on Saturday the 7th.
  test("give the commits' hours and weekdays", () => {
    const patterns = timePatterns(file);
    expect(patterns.byHour.flatMap((n, hour) => (n > 0 ? [[hour, n]] : []))).toEqual([
      [9, 1],
      [10, 3],
      [11, 2],
      [12, 1],
      [14, 1],
      [15, 1],
    ]);
    expect(patterns.byWeekday).toEqual([5, 0, 1, 0, 0, 3, 0]);
  });

  test("join each day's commits into one session, since none is over two hours from the last", () => {
    // Monday 10:00 to 15:00 (12:00 to 14:00 is exactly two hours), Wednesday's lone commit, Saturday 9:00 to 11:00.
    expect(sessions(file)).toMatchObject({ sessions: 3, minutes: 300 + 0 + 120, averageMinutes: 140 });
    // 300 minutes is over two hours, the lone commit under 30, and 120 minutes the top of the 60-120 bin.
    expect(sessions(file).lengths.map((bin) => bin.count)).toEqual([1, 0, 1, 1]);
  });

  test("give each commit's type and size from its subject and counted lines", () => {
    expect(commitStyle(file)).toMatchObject({
      commits: 9,
      types: [
        { type: "feat", commits: 5, share: 5 / 9 },
        { type: "chore", commits: 2, share: 2 / 9 },
        { type: "fix", commits: 1, share: 1 / 9 },
        { type: "refactor", commits: 1, share: 1 / 9 },
      ],
      conventionalShare: 1,
      // a 10, b 20, c 30 and noise's 21 counted lines; e 50 and f 60 (sized before the co-author share); imports'
      // 5,000, and two of 5,001.
      sizes: [
        { from: 1, to: 9, count: 0 },
        { from: 10, to: 49, count: 4 },
        { from: 50, to: 199, count: 2 },
        { from: 200, to: 999, count: 0 },
        { from: 1000, to: 5000, count: 1 },
        { from: 5001, to: undefined, count: 2 },
      ],
    });
  });

  test("give the streaks and the calendar from the active days", () => {
    expect(streaks(file)).toEqual({ current: 0, longest: 1, longestFrom: "2026-03-02", longestTo: "2026-03-02" });
    expect(calendar(file, { from: "2026-03-01", to: "2026-03-07" }).days.map((d) => d.contributions)).toEqual([
      0, 5, 0, 1, 0, 0, 3,
    ]);
  });
});
