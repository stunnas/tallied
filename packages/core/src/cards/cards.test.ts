import { describe, expect, test } from "bun:test";
import { addDays } from "../dates/day.ts";
import type { DataFile } from "../schema/data-file.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import { activityFigures } from "./activity.ts";
import { languagesFigures } from "./languages.ts";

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
      namedRepos: [],
      namedOwners: [],
      showCount: false,
      firstReviewTimes: false,
    },
    repos: [],
    days,
    repoDays: [],
    ...extra,
  };
}

describe("the Languages card's figures", () => {
  const CONFIG = { languages: { top: 5, minShare: 0 } };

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

  test("a color tallied.yml picks takes the place of GitHub's, Other's included, and is marked as picked", () => {
    const days = [
      lines(FIRST, [
        { name: "TypeScript", added: 30, removed: 0 },
        { name: "Rust", added: 20, removed: 0 },
        { name: "Shell", added: 10, removed: 0 },
      ]),
    ];
    const overrides = { TypeScript: "#ff0000", Other: "#00ff00", Go: "#0000ff" };
    const config = { languages: { top: 2, minShare: 0 }, cards: { languageColorOverrides: overrides } };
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
    const figures = languagesFigures(file(days), { languages: { top: 5, minShare: 0.1 } });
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
    expect(figures.weeks[0]).toEqual({ monday: "2025-12-01", activeDays: 2 });
    expect(figures.weeks.at(-1)).toEqual({ monday: "2026-11-30", activeDays: 2 });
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
    expect(sunday.weeks[0]).toEqual({ monday: "2025-12-29", activeDays: 1 });
    expect(sunday.weeks.at(-1)?.monday).toBe("2026-12-28");
    const monday = activityFigures(file([commit("2026-01-05")], { generatedAt: "2027-01-04T12:00:00Z" }));
    expect(monday.weeks).toHaveLength(53);
    expect(monday.weeks[0]).toEqual({ monday: "2026-01-05", activeDays: 1 });
    expect(monday.weeks.at(-1)?.monday).toBe("2027-01-04");
  });

  test("a single active day is a one-day streak in one week", () => {
    const figures = activityFigures(file([commit(TODAY)]));
    expect([figures.activeDays, figures.streak, figures.longest]).toEqual([1, 1, 1]);
    expect(figures.weeks.filter((week) => week.activeDays > 0)).toEqual([{ monday: "2026-11-30", activeDays: 1 }]);
  });

  test("an empty year has every week, none active, and no streaks", () => {
    const figures = activityFigures(file([]));
    expect(figures.weeks.every((week) => week.activeDays === 0)).toBe(true);
    expect([figures.streak, figures.longest, figures.activeDays]).toEqual([0, 0, 0]);
  });
});
