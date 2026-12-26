import { describe, expect, test } from "bun:test";
import { addDays } from "../dates/day.ts";
import type { DataFile } from "../schema/data-file.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import { splitFigures } from "./split.ts";

// The year ends on Friday 4 December 2026, the day the file was made.
const TODAY = "2026-12-04";
const DAY = "2026-11-02";
const BEFORE = addDays("2025-12-05", -1);

type Day = DataFile["days"][number];
type RepoDay = DataFile["repoDays"][number];

const QUIET = {
  commits: 0,
  prsOpened: 0,
  prsMerged: 0,
  reviews: 0,
  issuesOpened: 0,
  commitHours: {},
  commitTypes: {},
  subjectLengths: [0, 0, 0, 0, 0],
  sessions: 0,
  sessionMinutes: 0,
  sessionLengths: [0, 0, 0, 0],
  linesAdded: 0,
  linesRemoved: 0,
  importedAdded: 0,
  importedRemoved: 0,
  commitSizes: [0, 0, 0, 0, 0, 0],
};

/** `n` non-merge commits at `hour`, `lines` lines in `language`, plus `merges` merges at the same hour. */
const work = (n: number, hour: number, lines: number, language: string, extra: Partial<Day> = {}, merges = 0) => ({
  commits: n + merges,
  commitHours: { [String(hour)]: n + merges },
  commitTypes: { feat: n, ...(merges > 0 ? { none: merges } : {}) },
  subjectLengths: [0, n, 0, 0, 0],
  linesAdded: lines,
  languages: [{ name: language, added: lines, removed: 0 }],
  ...extra,
});

const day = (date: string, extra: Partial<Day> = {}): Day => ({ date, group: null, ...QUIET, languages: [], ...extra });
const repoDay = (date: string, repo: string, extra: Partial<RepoDay> = {}): RepoDay => ({
  date,
  repo,
  ...QUIET,
  languages: [],
  ...extra,
});

function file(extra: Partial<DataFile> = {}): DataFile {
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
    repos: [
      { key: "r1", kind: "public", name: "octo/open" },
      { key: "r2", kind: "named", name: "octo/named" },
      { key: "r3", kind: "anonymous", name: "Private project 1" },
    ],
    days: [],
    repoDays: [],
    ...extra,
  };
}

describe("the Split card's figures", () => {
  test("public is the public repos' own rows; private is the rest, named and anonymous repos included", () => {
    const figures = splitFigures(
      file({
        // All repos: 10 commits (and 2 merges) at 9:00 in TypeScript and Go, 3 PRs merged, 4 reviews.
        days: [
          day(DAY, {
            ...work(10, 9, 0, "TypeScript", { prsMerged: 3, reviews: 4 }, 2),
            linesAdded: 140,
            languages: [
              { name: "TypeScript", added: 60, removed: 0 },
              { name: "Go", added: 80, removed: 0 },
            ],
          }),
        ],
        repoDays: [
          // The public repo: 6 commits, 1 merge, 60 lines of TypeScript, 2 PRs merged, 1 review.
          repoDay(DAY, "r1", work(6, 9, 60, "TypeScript", { prsMerged: 2, reviews: 1 }, 1)),
          // The named repo's rows are private work, however it's shown.
          repoDay(DAY, "r2", work(3, 9, 50, "Go")),
          repoDay(DAY, "r3", work(1, 9, 30, "Go")),
        ],
      }),
    );
    expect(figures.public).toEqual({
      commits: 6,
      lines: 60,
      prsMerged: 2,
      reviews: 1,
      topLanguage: "TypeScript",
      byHour: Array.from({ length: 24 }, (_, h) => (h === 9 ? 7 : 0)),
      busiestHours: [9],
    });
    expect(figures.private).toEqual({
      commits: 4,
      lines: 80,
      prsMerged: 1,
      reviews: 3,
      topLanguage: "Go",
      byHour: Array.from({ length: 24 }, (_, h) => (h === 9 ? 5 : 0)),
      busiestHours: [9],
    });
    expect(figures.timezone).toBe("Europe/Berlin");
    // Only public repos are counted by number while private.showCount is off.
    expect(figures.repos).toEqual({ public: 1 });
  });

  test("counts only the past year, never names Other, and with no private work its side is all zeros", () => {
    const figures = splitFigures(
      file({
        timezoneSet: false,
        days: [day(BEFORE, work(50, 3, 500, "Rust")), day(DAY, work(2, 14, 20, "Other"))],
        repoDays: [repoDay(BEFORE, "r1", work(50, 3, 500, "Rust")), repoDay(DAY, "r1", work(2, 14, 20, "Other"))],
      }),
    );
    expect([figures.public.commits, figures.public.topLanguage, figures.public.byHour[14]]).toEqual([2, undefined, 2]);
    expect(figures.private).toEqual({
      commits: 0,
      lines: 0,
      prsMerged: 0,
      reviews: 0,
      topLanguage: undefined,
      byHour: Array(24).fill(0),
      busiestHours: [],
    });
    expect(figures.timezone).toBeUndefined();
  });

  test("a user with one private repo has its activity as the private side, and its name nowhere in the figures", () => {
    const one = file({
      repos: [
        { key: "r1", kind: "public", name: "octo/open" },
        { key: "r3", kind: "anonymous", name: "Private project 1" },
      ],
      privateRepos: 1,
      settings: { ...file().settings, showCount: true },
      days: [day(DAY, work(5, 10, 50, "Go"))],
      repoDays: [repoDay(DAY, "r1", work(2, 10, 20, "Go"))],
    });
    const figures = splitFigures(one);
    expect([figures.private.commits, figures.private.lines]).toEqual([3, 30]);
    expect(figures.repos).toEqual({ public: 1, private: 1 });
    expect(JSON.stringify(figures)).not.toContain("Private project");
  });

  test("lines are added plus removed, imported lines left out, on both sides and in the languages", () => {
    const lines = { linesAdded: 100, linesRemoved: 40, importedAdded: 9000, importedRemoved: 9000 };
    const figures = splitFigures(
      file({
        days: [
          day(DAY, {
            ...work(4, 10, 0, "Go"),
            ...lines,
            languages: [
              { name: "Go", added: 60, removed: 30 },
              { name: "Rust", added: 40, removed: 10 },
            ],
          }),
        ],
        repoDays: [
          repoDay(DAY, "r1", {
            ...work(1, 10, 0, "Go"),
            linesAdded: 60,
            linesRemoved: 30,
            importedAdded: 9000,
            languages: [{ name: "Go", added: 60, removed: 30 }],
          }),
        ],
      }),
    );
    expect([figures.public.lines, figures.private.lines]).toEqual([90, 50]);
    // Go is all public, so the private side's top language is Rust, never Go at zero lines.
    expect([figures.public.topLanguage, figures.private.topLanguage]).toEqual(["Go", "Rust"]);
  });

  test("counts the all-groups rows once, however many groups also have rows", () => {
    const groups = { ...file().settings, groups: [{ label: "Work" }] };
    const figures = splitFigures(
      file({
        settings: groups,
        days: [day(DAY, work(5, 10, 50, "Go")), { ...day(DAY, work(5, 10, 50, "Go")), group: "Work" }],
        repoDays: [repoDay(DAY, "r1", work(2, 10, 20, "Go"))],
      }),
    );
    expect([figures.public.commits, figures.private.commits]).toEqual([2, 3]);
  });

  test("a tie of languages goes by name; every tied busiest hour is named; no side goes below zero", () => {
    const tie = splitFigures(
      file({
        days: [
          day(DAY, {
            ...work(4, 10, 0, "Go"),
            commitHours: { "8": 2, "15": 2 },
            linesAdded: 20,
            languages: [
              { name: "Rust", added: 10, removed: 0 },
              { name: "Go", added: 10, removed: 0 },
            ],
          }),
        ],
      }),
    );
    expect([tie.private.topLanguage, tie.private.busiestHours]).toEqual(["Go", [8, 15]]);
    // Public rows that add up to more than the totals (a file the reader would let through) leave the private side at 0.
    const over = splitFigures(
      file({ days: [day(DAY, work(1, 10, 10, "Go"))], repoDays: [repoDay(DAY, "r1", work(3, 10, 30, "Go"))] }),
    );
    expect([over.private.commits, over.private.lines, Math.min(...over.private.byHour)]).toEqual([0, 0, 0]);
  });

  test("a file with nothing in the year splits nothing", () => {
    const figures = splitFigures(file());
    expect([figures.public.commits, figures.private.commits, figures.public.topLanguage]).toEqual([0, 0, undefined]);
  });
});
