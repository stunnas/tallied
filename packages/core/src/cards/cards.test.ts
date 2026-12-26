import { describe, expect, test } from "bun:test";
import { addDays } from "../dates/day.ts";
import type { DataFile } from "../schema/data-file.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import { activityFigures } from "./activity.ts";
import { commitStyleFigures } from "./commit-style.ts";
import { languagesFigures } from "./languages.ts";
import { projectsFigures } from "./projects.ts";
import { pullRequestsFigures } from "./pull-requests.ts";
import { rhythmFigures } from "./rhythm.ts";

// The year ends on Friday 4 December 2026, the day the file was made, and starts on Friday 5 December 2025.
const TODAY = "2026-12-04";
const FIRST = "2025-12-05";

type Day = DataFile["days"][number];

function day(date: string, extra: Partial<Day> = {}): Day {
  return {
    date,
    group: null,
    commits: 0,
    prsOpened: 0,
    prsMerged: 0,
    reviews: 0,
    issuesOpened: 0,
    linesAdded: 0,
    linesRemoved: 0,
    importedAdded: 0,
    importedRemoved: 0,
    commitHours: {},
    commitTypes: {},
    subjectLengths: [0, 0, 0, 0, 0],
    sessions: 0,
    sessionMinutes: 0,
    sessionLengths: [0, 0, 0, 0],
    commitSizes: [0, 0, 0, 0, 0, 0],
    languages: [],
    ...extra,
  };
}

const commit = (date: string) => day(date, { commits: 1, commitHours: { "10": 1 }, commitTypes: { feat: 1 } });
const lines = (date: string, languages: Day["languages"]) => day(date, { languages });

function file(days: Day[], extra: Partial<DataFile> = {}): DataFile {
  return {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: `${TODAY}T12:00:00Z`,
    timezone: "Europe/Berlin",
    timezoneSet: true,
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
    repos: [],
    days,
    repoDays: [],
    ...extra,
  };
}

describe("the Languages card's figures", () => {
  const CONFIG = { languages: { top: 5, minShare: 0, hide: [] } };

  test("give each shown language its share and lines changed, and count every language once", () => {
    const days = [
      lines(addDays(FIRST, -1), [{ name: "COBOL", added: 1000, removed: 0 }]),
      lines(FIRST, [
        { name: "TypeScript", added: 300, removed: 100 },
        { name: "Rust", added: 200, removed: 0 },
      ]),
      lines("2026-06-01", [
        { name: "Go", added: 100, removed: 0 },
        { name: "Python", added: 50, removed: 0 },
        { name: "Shell", added: 30, removed: 0 },
        { name: "Lua", added: 20, removed: 0 },
      ]),
    ];
    const figures = languagesFigures(file(days), CONFIG);
    // Four languages before Other, whatever languages.top asks for: the card has five colors. Each carries GitHub's
    // color for it; Other has none.
    expect(figures.languages).toEqual([
      { name: "TypeScript", share: 0.5, lines: 400, color: "#3178c6" },
      { name: "Rust", share: 0.25, lines: 200, color: "#dea584" },
      { name: "Go", share: 0.125, lines: 100, color: "#00add8" },
      { name: "Python", share: 0.0625, lines: 50, color: "#3572a5" },
      { name: "Other", share: 0.0625, lines: 50 },
    ]);
    // COBOL is before the year; Shell and Lua count as languages although they're folded into Other.
    expect(figures.count).toBe(6);
    expect(figures.lines).toBe(800);
  });

  test("a hidden language isn't named on the card, and still counts in its lines and Other", () => {
    const days = [
      lines(FIRST, [
        { name: "TypeScript", added: 400, removed: 0 },
        { name: "Rust", added: 200, removed: 0 },
        { name: "Go", added: 100, removed: 0 },
      ]),
    ];
    const figures = languagesFigures(file(days), {
      ...CONFIG,
      languages: { ...CONFIG.languages, hide: ["TypeScript"] },
    });
    expect(figures.languages.map((l) => [l.name, l.lines])).toEqual([
      ["Rust", 200],
      ["Go", 100],
      ["Other", 400],
    ]);
    expect(figures.lines).toBe(700);
  });

  test("a color tallied.yml picks takes the place of GitHub's, Other's included, and is marked as picked", () => {
    const days = [
      lines(FIRST, [
        { name: "TypeScript", added: 30, removed: 0 },
        { name: "Rust", added: 20, removed: 0 },
        { name: "Shell", added: 10, removed: 0 },
      ]),
    ];
    const overrides = { TypeScript: "#ff0000", Other: "#00ff00", Go: "#0000ff" };
    const config = { languages: { top: 2, minShare: 0, hide: [] }, cards: { languageColorOverrides: overrides } };
    expect(languagesFigures(file(days), config).languages).toEqual([
      { name: "TypeScript", share: 0.5, lines: 30, color: "#ff0000", colorChosen: true },
      { name: "Rust", share: 1 / 3, lines: 20, color: "#dea584" },
      { name: "Other", share: 1 / 6, lines: 10, color: "#00ff00", colorChosen: true },
    ]);
  });

  test("an Other in the data isn't counted as a language", () => {
    const days = [
      lines(FIRST, [
        { name: "TypeScript", added: 10, removed: 0 },
        { name: "Other", added: 10, removed: 0 },
      ]),
    ];
    expect(languagesFigures(file(days), CONFIG).count).toBe(1);
  });

  test("a language under languages.minShare is folded into Other, but still counted", () => {
    const days = [
      lines(FIRST, [
        { name: "TypeScript", added: 95, removed: 0 },
        { name: "Lua", added: 5, removed: 0 },
      ]),
    ];
    const figures = languagesFigures(file(days), { languages: { top: 5, minShare: 0.1, hide: [] } });
    expect(figures.languages).toEqual([
      { name: "TypeScript", share: 0.95, lines: 95, color: "#3178c6" },
      { name: "Other", share: 0.05, lines: 5 },
    ]);
    expect(figures.count).toBe(2);
  });

  test("a year with no lines changed has no languages", () => {
    expect(languagesFigures(file([commit(FIRST)]), CONFIG)).toEqual({ languages: [], count: 0, lines: 0 });
  });
});

describe("the Activity card's figures", () => {
  test("tally every week the year touches, Monday first, counting only the year's days", () => {
    // Monday 1 December 2025 starts the first week; Monday 30 November 2026 the last.
    // 2 December 2025 is before the year and 5 December 2026 after the file's day, so neither counts.
    const days = [
      commit("2025-12-02"),
      commit(FIRST),
      commit("2025-12-06"),
      commit("2026-11-30"),
      commit(TODAY),
      commit("2026-12-05"),
    ];
    const figures = activityFigures(file(days));
    expect(figures.weeks).toHaveLength(53);
    expect(figures.weeks[0]).toEqual({ monday: "2025-12-01", activeDays: 2, elsewhereDays: 0 });
    expect(figures.weeks.at(-1)).toEqual({ monday: "2026-11-30", activeDays: 2, elsewhereDays: 0 });
    expect(figures.activeDays).toBe(4);
  });

  test("the current streak may reach back before the year; the longest is the year's own", () => {
    const run = (start: string, n: number) => Array.from({ length: n }, (_, i) => commit(addDays(start, i)));
    const days = [...run(addDays(FIRST, -10), 12), ...run("2026-11-25", 10)];
    const figures = activityFigures(file(days));
    expect(figures.streak).toBe(10);
    expect(figures.longest).toBe(10);
    const ongoing = activityFigures(file(run(addDays(TODAY, -399), 400)));
    expect(ongoing.streak).toBe(400);
    expect(ongoing.longest).toBe(365);
  });

  test("name the time zone only when tallied.yml sets one", () => {
    expect(activityFigures(file([])).timezone).toBe("Europe/Berlin");
    expect(activityFigures(file([], { timezone: "UTC", timezoneSet: false })).timezone).toBeUndefined();
  });

  test("a year touches 53 weeks whatever weekday it starts on, since it ends on that weekday too", () => {
    // 365 days to Sunday 3 January 2027 start on Sunday 4 January 2026; to Monday 4 January 2027, on Monday 5 January.
    const sunday = activityFigures(file([commit("2026-01-04")], { generatedAt: "2027-01-03T12:00:00Z" }));
    expect(sunday.weeks).toHaveLength(53);
    expect(sunday.weeks[0]).toEqual({ monday: "2025-12-29", activeDays: 1, elsewhereDays: 0 });
    expect(sunday.weeks.at(-1)?.monday).toBe("2026-12-28");
    const monday = activityFigures(file([commit("2026-01-05")], { generatedAt: "2027-01-04T12:00:00Z" }));
    expect(monday.weeks).toHaveLength(53);
    expect(monday.weeks[0]).toEqual({ monday: "2026-01-05", activeDays: 1, elsewhereDays: 0 });
    expect(monday.weeks.at(-1)?.monday).toBe("2027-01-04");
  });

  test("a single active day is a one-day streak in one week", () => {
    const figures = activityFigures(file([commit(TODAY)]));
    expect([figures.activeDays, figures.streak, figures.longest]).toEqual([1, 1, 1]);
    expect(figures.weeks.filter((week) => week.activeDays > 0)).toEqual([
      { monday: "2026-11-30", activeDays: 1, elsewhereDays: 0 },
    ]);
  });

  test("an empty year has every week, none active, and no streaks", () => {
    const figures = activityFigures(file([]));
    expect(figures.weeks.every((week) => week.activeDays === 0)).toBe(true);
    expect([figures.streak, figures.longest, figures.activeDays]).toEqual([0, 0, 0]);
  });
});

describe("the Activity card's figures with contributions elsewhere", () => {
  // Read work on 3 and 4 December; elsewhere on 1, 2 and 3 December (the 3rd both), and once before the year.
  const elsewhere = [
    { date: "2025-11-01", contributions: 9 },
    { date: "2026-12-01", contributions: 1 },
    { date: "2026-12-02", contributions: 2 },
    { date: "2026-12-03", contributions: 4 },
  ];
  const withElsewhere = () => file([commit("2026-12-03"), commit(TODAY)], { elsewhere });

  test("count those days as active, in the streaks, the weeks and activeDays, saying which were only elsewhere", () => {
    const figures = activityFigures(withElsewhere());
    expect([figures.streak, figures.longest, figures.activeDays]).toEqual([4, 4, 4]);
    expect(figures.weeks.at(-1)).toEqual({ monday: "2026-11-30", activeDays: 4, elsewhereDays: 2 });
  });

  test("a scoped card leaves them out", () => {
    // The file has no group rows, so the group's card counts nothing: the three elsewhere days would show if counted.
    const figures = activityFigures(withElsewhere(), { group: "All" });
    expect([figures.streak, figures.activeDays]).toEqual([0, 0]);
    expect(figures.weeks.at(-1)?.elsewhereDays).toBe(0);
  });
});

describe("the Rhythm card's figures", () => {
  test("count commits by hour and weekday over the year, with the busiest of each and the sessions' average", () => {
    const days = [
      // Before the year: left out.
      day(addDays(FIRST, -1), { commits: 9, commitHours: { "3": 9 }, sessions: 9, sessionMinutes: 900 }),
      // Friday 5 December 2025 and Tuesday 1 December 2026.
      day(FIRST, { commits: 3, commitHours: { "9": 1, "21": 2 }, sessions: 2, sessionMinutes: 100 }),
      day("2026-12-01", { commits: 4, commitHours: { "21": 3, "8": 1 }, sessions: 1, sessionMinutes: 50 }),
    ];
    const figures = rhythmFigures(file(days));
    expect(figures.byHour).toHaveLength(24);
    expect(figures.byHour[21]).toBe(5);
    expect(figures.byHour[3]).toBe(0);
    expect(figures.byWeekday).toEqual([0, 4, 0, 0, 3, 0, 0]);
    expect([figures.busiestHour, figures.busiestWeekday]).toEqual([21, 1]);
    expect([figures.sessions, figures.averageMinutes]).toEqual([3, 50]);
    expect(figures.sessionGapMinutes).toBe(120);
    expect(figures.timezone).toBe("Europe/Berlin");
  });

  test("a tie goes to the earliest; a year with no commits has no busiest hour or day, and no time zone while unset", () => {
    const tied = rhythmFigures(file([day(FIRST, { commits: 2, commitHours: { "14": 1, "9": 1 } })]));
    expect(tied.busiestHour).toBe(9);
    const none = rhythmFigures(file([], { timezoneSet: false }));
    expect([none.busiestHour, none.busiestWeekday, none.sessions, none.averageMinutes]).toEqual([
      undefined,
      undefined,
      0,
      0,
    ]);
    expect(none.timezone).toBeUndefined();
  });
});

describe("the Pull requests card's figures", () => {
  test("count PRs and reviews over the year, with the range holding each middle time", () => {
    const days = [
      day(addDays(FIRST, -1), { prsOpened: 50, prsMerged: 50 }),
      // Merge times: 2 in bin 1 (1 to 4 h), 1 in bin 3 (1 to 3 days); the middle is bin 1.
      day(FIRST, { prsOpened: 4, prsMerged: 3, prsClosed: 1, prMergeHours: { "1": 2, "3": 1 } }),
      day("2026-06-01", { reviews: 4, reviewComments: 6, reviewResponseHours: { "0": 3, "2": 1 } }),
    ];
    // A named private repo isn't public, so it isn't in the public count.
    const repos: DataFile["repos"] = [
      { key: "r1", kind: "public", name: "octo/one" },
      { key: "r2", kind: "named", name: "octo/two" },
    ];
    const figures = pullRequestsFigures(file(days, { repos }));
    expect([figures.opened, figures.merged, figures.closed]).toEqual([4, 3, 1]);
    expect(figures.mergeTime).toEqual({ fromHours: 1, toHours: 4 });
    expect([figures.reviews, figures.commentsPerReview]).toEqual([4, 1.5]);
    // First-review times aren't published, so the wait is the user's own review response.
    expect(figures.waitTime).toEqual({ kind: "response", range: { fromHours: 0, toHours: 1 } });
    expect(figures.repos).toEqual({ public: 1 });
  });

  test("the wait is for someone else's first review where the file publishes those, and has no range with none", () => {
    const settings = { ...file([]).settings, firstReviewTimes: true };
    const published = pullRequestsFigures(
      file([day(FIRST, { prsOpened: 1, prFirstReviewHours: { "6": 1 } })], { settings }),
    );
    expect(published.waitTime).toEqual({ kind: "firstReview", range: { fromHours: 720, toHours: undefined } });
    const empty = pullRequestsFigures(file([], { settings }));
    expect(empty.waitTime).toEqual({ kind: "firstReview", range: undefined });
    expect([empty.mergeTime, empty.commentsPerReview]).toEqual([undefined, 0]);
  });

  test("counts private repos only when the file publishes their number", () => {
    expect(pullRequestsFigures(file([], { privateRepos: 3 })).repos).toEqual({ public: 0, private: 3 });
  });
});

describe("the Commit style card's figures", () => {
  test("the four most common types, the rest and untyped commits as Other, and the middle size and subject length", () => {
    const days = [
      // Before the year: not counted.
      day(addDays(FIRST, -1), { commits: 40, commitTypes: { revert: 40 }, commitSizes: [0, 0, 0, 0, 0, 40] }),
      day(FIRST, {
        commits: 10,
        commitTypes: { feat: 4, fix: 2, docs: 1, test: 1, ci: 1, none: 1 },
        // 1 to 9 lines: 3, 10 to 49: 3, 50 to 199: 4; the middle (fifth and sixth) commits are in 10 to 49.
        commitSizes: [3, 3, 4, 0, 0, 0],
        subjectLengths: [1, 2, 6, 1, 0],
        linesAdded: 1,
      }),
    ];
    const figures = commitStyleFigures(file(days));
    expect(figures.commits).toBe(10);
    // Ties (docs, test and ci at 1) go by name: ci, docs.
    expect(figures.types.map((t) => [t.type, t.share])).toEqual([
      ["feat", 0.4],
      ["fix", 0.2],
      ["ci", 0.1],
      ["docs", 0.1],
    ]);
    expect(figures.other).toBeCloseTo(0.2);
    expect(figures.conventionalShare).toBeCloseTo(0.9);
    expect(figures.typicalSize).toEqual({ from: 10, to: 49 });
    expect(figures.subjectLength).toEqual({ from: 50, to: 71 });
    // Under 50 lines: the first two bins, 6 of 10.
    expect([figures.smallShare, figures.smallLines]).toEqual([0.6, 50]);
  });

  test("merges are skipped: they leave the count, Other and the Conventional share", () => {
    // 6 commits, 2 of them merges (typed none, with no subject length or size); 1 untyped non-merge commit.
    const figures = commitStyleFigures(
      file([
        day(FIRST, {
          commits: 6,
          commitTypes: { feat: 2, fix: 1, none: 3 },
          subjectLengths: [0, 4, 0, 0, 0],
          commitSizes: [4, 0, 0, 0, 0, 0],
        }),
      ]),
    );
    expect(figures.commits).toBe(4);
    expect(figures.types.map((t) => [t.type, t.share])).toEqual([
      ["feat", 0.5],
      ["fix", 0.25],
    ]);
    expect([figures.other, figures.conventionalShare, figures.smallShare]).toEqual([0.25, 0.75, 1]);
  });

  test("an untyped commit is never a named type, and an empty year has no ranges and no types", () => {
    const untyped = commitStyleFigures(
      file([
        day(FIRST, {
          commits: 2,
          commitTypes: { none: 2 },
          commitSizes: [2, 0, 0, 0, 0, 0],
          subjectLengths: [2, 0, 0, 0, 0],
        }),
      ]),
    );
    expect([untyped.types, untyped.other, untyped.conventionalShare]).toEqual([[], 1, 0]);
    const empty = commitStyleFigures(file([]));
    expect(empty).toMatchObject({ commits: 0, types: [], other: 0, typicalSize: undefined, subjectLength: undefined });
    expect(empty.smallShare).toBeUndefined();
    const fewTypes = commitStyleFigures(
      file([day(FIRST, { commits: 3, commitTypes: { feat: 1, fix: 1, docs: 1 }, subjectLengths: [0, 3, 0, 0, 0] })]),
    );
    expect([fewTypes.commits, fewTypes.types.length, fewTypes.other]).toEqual([3, 3, 0]);
    for (const t of fewTypes.types) expect(t.share).toBeCloseTo(1 / 3);
  });
});

describe("the Projects card's figures", () => {
  const repos: DataFile["repos"] = [
    { key: "r1", kind: "public", name: "octo/one", stars: 5, created: "2020-01-01" },
    { key: "r2", kind: "public", name: "octo/two", stars: 90, created: "2020-01-01" },
    { key: "r3", kind: "named", name: "octo/secret", stars: 1000, created: "2020-01-01" },
    { key: "r4", kind: "public", name: "octo/three", stars: 5, created: "2020-01-01" },
    { key: "r5", kind: "public", name: "octo/four", created: "2020-01-01" },
  ];
  type RepoDay = DataFile["repoDays"][number];
  const repoDay = (date: string, repo: string, extra: Partial<RepoDay> = {}): RepoDay => ({
    ...day(date),
    repo,
    ...extra,
  });

  test("count repos by activity and state, reach, releases and test share over the year", () => {
    const days = [
      day(addDays(FIRST, -1), { commits: 1, releases: 9, linesAdded: 100, testLines: 100 }),
      day(FIRST, { commits: 1, releases: 2, linesAdded: 80, linesRemoved: 20, testLines: 25 }),
    ];
    const repoDays = [
      // r1 was active early in the year, so it counts as active in the year but is quiet now (over 180 days ago).
      repoDay(FIRST, "r1", { commits: 1, releases: 2 }),
      // Releases before the year aren't counted, for the repo or in all.
      repoDay(addDays(FIRST, -1), "r1", { releases: 5 }),
      // r4 was last active before the year: quiet to core, but in neither count here.
      repoDay(addDays(FIRST, -10), "r4", { commits: 1 }),
      repoDay("2026-12-01", "r2", { commits: 1 }),
      repoDay("2026-11-01", "r3", { commits: 1 }),
    ];
    const figures = projectsFigures(file(days, { repos, repoDays, followers: 7, privateRepos: 2 }));
    if (figures.scope !== undefined) throw new Error("expected a card over all groups");
    // Of the 3 repos with activity in the year, r2 and r3 within the last 180 days, r1 before that; r4 and r5, with none,
    // aren't counted.
    expect([figures.reposActive, figures.active, figures.quiet, figures.quietAfterDays]).toEqual([3, 2, 1, 180]);
    // r5 has no star count: it counts as none.
    expect([figures.stars, figures.followers, figures.releases]).toEqual([1100, 7, 2]);
    expect(figures.testShare).toBeCloseTo(0.25);
    // Public repos only, most stars first, ties by name; the named private repo, with the most stars, isn't listed.
    expect(figures.top).toEqual([
      { name: "octo/two", stars: 90, releases: 0 },
      { name: "octo/one", stars: 5, releases: 2 },
      { name: "octo/three", stars: 5, releases: 0 },
    ]);
    expect(figures.repos).toEqual({ public: 4, private: 2 });
  });

  test("an empty file has nothing to list and no test share", () => {
    const figures = projectsFigures(file([]));
    if (figures.scope !== undefined) throw new Error("expected a card over all groups");
    expect(figures).toMatchObject({ reposActive: 0, active: 0, quiet: 0, stars: 0, releases: 0, top: [] });
    expect([figures.followers, figures.testShare]).toEqual([undefined, undefined]);
  });
});
