import { describe, expect, test } from "bun:test";
import { addDays } from "../dates/day.ts";
import type { DataFile } from "../schema/data-file.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import { trophies } from "../trophies/trophies.ts";
import { profileFigures } from "./profile.ts";
import { CARD_LANGUAGES } from "./year.ts";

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

/** `n` non-merge commits, each with a subject length, as a real file gives them. */
const commits = (date: string, n: number) =>
  day(date, { commits: n, commitHours: { "10": n }, commitTypes: { feat: n }, subjectLengths: [0, n, 0, 0, 0] });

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

const CONFIG = { languages: { top: 5, minShare: 0, hide: [] }, cards: { trophies: [] } };

describe("the profile card's figures", () => {
  test("add up commits, merged PRs and reviews over the past year only", () => {
    const days = [
      commits(addDays(FIRST, -1), 100),
      commits(FIRST, 3),
      day("2026-06-01", {
        commits: 2,
        commitHours: { "9": 2 },
        commitTypes: { fix: 2 },
        subjectLengths: [2, 0, 0, 0, 0],
        prsMerged: 4,
        reviews: 5,
      }),
    ];
    const figures = profileFigures(file(days), CONFIG, "example");
    expect(figures).toMatchObject({ login: "example", commits: 5, prsMerged: 4, reviews: 5 });
  });

  test("skips merges in its commit total, as the Commit style card and the Committed trophy do", () => {
    // 6 commits, 2 of them merges (typed none, with no subject length).
    const merged = day(FIRST, {
      commits: 6,
      commitHours: { "10": 6 },
      commitTypes: { feat: 4, none: 2 },
      subjectLengths: [0, 4, 0, 0, 0],
    });
    expect(profileFigures(file([merged]), CONFIG, "example").commits).toBe(4);
    // The same count as the Committed trophy, read from the same file.
    expect(trophies(file([merged])).find((t) => t.id === "committed")?.value).toBe(4);
    // A year of merges only has no commits to count.
    const onlyMerges = day(FIRST, { commits: 2, commitHours: { "10": 2 }, commitTypes: { none: 2 } });
    expect(profileFigures(file([onlyMerges]), CONFIG, "example").commits).toBe(0);
  });

  test("the streak is the current one, up to the file's day, not the year's longest", () => {
    const run = [0, 1, 2].map((n) => commits(addDays(TODAY, -n), 1));
    const june = [0, 1, 2, 3, 4].map((n) => commits(addDays("2026-06-01", n), 1));
    expect(profileFigures(file([...june, ...run]), CONFIG, "example").streak).toBe(3);
    // A run that ended yesterday still counts while today is under way.
    const yesterday = [1, 2].map((n) => commits(addDays(TODAY, -n), 1));
    expect(profileFigures(file(yesterday), CONFIG, "example").streak).toBe(2);
  });

  test("a hidden language isn't named: the next takes its place, and its lines go to Other", () => {
    const languages = [
      { name: "TypeScript", added: 900, removed: 0 },
      { name: "Rust", added: 90, removed: 0 },
      { name: "Go", added: 10, removed: 0 },
    ];
    const config = { ...CONFIG, languages: { top: 2, minShare: 0, hide: ["TypeScript"] } };
    const figures = profileFigures(file([day("2026-06-01", { languages })]), config, "example");
    expect(figures.languages.map((l) => l.name)).toEqual(["Rust", "Go", "Other"]);
  });

  test("a language under languages.minShare goes to Other", () => {
    const languages = [
      { name: "TypeScript", added: 900, removed: 0 },
      { name: "Rust", added: 90, removed: 0 },
      { name: "Go", added: 10, removed: 0 },
    ];
    const config = { ...CONFIG, languages: { top: 5, minShare: 0.05, hide: [] } };
    const figures = profileFigures(file([day("2026-06-01", { languages })]), config, "example");
    expect(figures.languages.map((l) => l.name)).toEqual(["TypeScript", "Rust", "Other"]);
  });

  test("each language carries the color GitHub draws it in, and Other none", () => {
    const languages = [
      { name: "TypeScript", added: 900, removed: 0 },
      { name: "Rust", added: 90, removed: 0 },
      { name: "Go", added: 10, removed: 0 },
    ];
    const config = { ...CONFIG, languages: { top: 5, minShare: 0.05, hide: [] } };
    const figures = profileFigures(file([day("2026-06-01", { languages })]), config, "example");
    expect(figures.languages.map(({ name, color }) => ({ name, color }))).toEqual([
      { name: "TypeScript", color: "#3178c6" },
      { name: "Rust", color: "#dea584" },
      { name: "Other", color: undefined },
    ]);
    const picked = profileFigures(
      file([day("2026-06-01", { languages })]),
      { ...config, cards: { ...config.cards, languageColorOverrides: { Rust: "#123456" } } },
      "example",
    );
    expect(picked.languages[1]).toEqual({ name: "Rust", share: 0.09, color: "#123456", colorChosen: true });
  });

  test("refuses a login that isn't a GitHub login, since it's drawn on the card", () => {
    for (const login of ["", "-example", "exa mple", "example\u202e", "a".repeat(40)]) {
      expect(() => profileFigures(file([]), CONFIG, login)).toThrow("isn't a GitHub login");
    }
  });

  test("at most four languages and Other, even with languages.top above four", () => {
    const names = ["TypeScript", "Rust", "Go", "Python", "Ruby", "Java"];
    const languages = names.map((name, i) => ({ name, added: 600 - i * 100, removed: 0 }));
    const figures = profileFigures(file([day("2026-06-01", { languages })]), CONFIG, "example");
    expect(figures.languages.map((l) => l.name)).toEqual([...names.slice(0, CARD_LANGUAGES), "Other"]);
    const three = profileFigures(
      file([day("2026-06-01", { languages })]),
      { ...CONFIG, languages: { top: 3, minShare: 0, hide: [] } },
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

describe("the profile card's contributions elsewhere", () => {
  const elsewhere = [
    { date: "2025-11-01", contributions: 9 },
    { date: "2026-12-02", contributions: 2 },
    { date: "2026-12-03", contributions: 4 },
  ];

  test("total the past year's, and count their days in the streak; none for a scoped card or with none", () => {
    const withElsewhere = file([commits(TODAY, 1)], { elsewhere });
    const figures = profileFigures(withElsewhere, CONFIG, "example");
    expect(figures.scope === undefined && figures.elsewhere).toBe(6);
    expect(figures.streak).toBe(3);
    expect("elsewhere" in profileFigures(withElsewhere, CONFIG, "example", { group: "All" })).toBe(false);
    expect("elsewhere" in profileFigures(file([commits(TODAY, 1)]), CONFIG, "example")).toBe(false);
  });
});
