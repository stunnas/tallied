import { describe, expect, test } from "bun:test";
import { addDays } from "../dates/day.ts";
import type { DataFile } from "../schema/data-file.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import { PROFILE_LANGUAGES, profileFigures } from "./profile.ts";

// The year ends on 4 December 2026, the day the file was made.
const TODAY = "2026-12-04";
const FIRST = "2025-12-05";

type Day = DataFile["days"][number];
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

function day(date: string, extra: Partial<Day> = {}): Day {
  return { date, group: null, ...NONE, ...LINES, ...QUIET, commitSizes: [0, 0, 0, 0, 0, 0], languages: [], ...extra };
}

const commits = (date: string, n: number) =>
  day(date, { commits: n, commitHours: { "10": n }, commitTypes: { feat: n } });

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

const CONFIG = { languages: { top: 5, minShare: 0 }, cards: { trophies: [] } };

describe("the profile card's figures", () => {
  test("add up commits, merged PRs and reviews over the past year only", () => {
    const days = [
      commits(addDays(FIRST, -1), 100),
      commits(FIRST, 3),
      day("2026-06-01", { commits: 2, commitHours: { "9": 2 }, commitTypes: { fix: 2 }, prsMerged: 4, reviews: 5 }),
    ];
    const figures = profileFigures(file(days), CONFIG, "example");
    expect(figures).toMatchObject({ login: "example", commits: 5, prsMerged: 4, reviews: 5 });
  });

  test("the streak is the current one, up to the file's day", () => {
    const run = [0, 1, 2].map((n) => commits(addDays(TODAY, -n), 1));
    expect(profileFigures(file([commits("2026-06-01", 1), ...run]), CONFIG, "example").streak).toBe(3);
  });

  test("at most four languages and Other, even with languages.top above four", () => {
    const names = ["TypeScript", "Rust", "Go", "Python", "Ruby", "Java"];
    const languages = names.map((name, i) => ({ name, added: 600 - i * 100, removed: 0 }));
    const figures = profileFigures(file([day("2026-06-01", { languages })]), CONFIG, "example");
    expect(figures.languages.map((l) => l.name)).toEqual([...names.slice(0, PROFILE_LANGUAGES), "Other"]);
    const three = profileFigures(
      file([day("2026-06-01", { languages })]),
      { ...CONFIG, languages: { top: 3, minShare: 0 } },
      "example",
    );
    expect(three.languages.map((l) => l.name)).toEqual([...names.slice(0, 3), "Other"]);
  });

  test("the trophies named in cards.trophies, else the highest levels", () => {
    const days = Array.from({ length: 30 }, (_, i) => commits(addDays("2026-06-01", i), 2));
    const picked = profileFigures(file(days), { ...CONFIG, cards: { trophies: ["steady", "long-gate"] } }, "example");
    expect(picked.trophies).toEqual([
      { id: "steady", name: "Steady" },
      { id: "long-gate", name: "Long Gate" },
    ]);
    expect(profileFigures(file(days), CONFIG, "example").trophies).toHaveLength(3);
  });

  test("public repos by count, and private ones only when the file publishes how many", () => {
    const repos: DataFile["repos"] = [
      { key: "r1", kind: "public", name: "octo/one" },
      { key: "r2", kind: "named", name: "octo/two" },
      { key: "r3", kind: "anonymous", name: "Private project 1" },
    ];
    expect(profileFigures(file([], { repos }), CONFIG, "example").repos).toEqual({ public: 1 });
    expect(profileFigures(file([], { repos, privateRepos: 4 }), CONFIG, "example").repos).toEqual({
      public: 1,
      private: 4,
    });
  });
});
