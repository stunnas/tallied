import { describe, expect, test } from "bun:test";
import type { DataFile } from "../schema/data-file.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import { activityCounts, languagesOverTime, linesAndLanguages } from "./core-metrics.ts";

const ZERO = { commits: 0, prsOpened: 0, prsMerged: 0, reviews: 0, issuesOpened: 0 };
const STYLE = {
  commitHours: {},
  commitTypes: {},
  subjectLengths: [0, 0, 0, 0, 0],
  sessions: 0,
  sessionMinutes: 0,
  sessionLengths: [0, 0, 0, 0],
};
const SIZES = { commitSizes: [0, 0, 0, 0, 0, 0] };
const LINES = { linesAdded: 0, linesRemoved: 0, importedAdded: 0, importedRemoved: 0 };
const DEFAULT = { top: 5, minShare: 0.01, hide: [] };
const lang = (name: string, added: number, removed = 0) => ({ name, added, removed });

function file(extra: Partial<DataFile> = {}): DataFile {
  return {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: "2026-12-03T12:00:00Z",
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
    repos: [],
    days: [
      {
        date: "2026-01-10",
        group: null,
        ...ZERO,
        ...STYLE,
        ...SIZES,
        commits: 3,
        ...LINES,
        linesAdded: 100,
        linesRemoved: 10,
        languages: [lang("TypeScript", 90, 10), lang("Markdown", 10)],
      },
      {
        date: "2026-01-10",
        group: "Work",
        ...ZERO,
        ...STYLE,
        ...SIZES,
        commits: 1,
        ...LINES,
        linesAdded: 10,
        languages: [lang("Markdown", 10)],
      },
      {
        date: "2026-03-02",
        group: null,
        ...ZERO,
        ...STYLE,
        ...SIZES,
        prsOpened: 2,
        prsMerged: 1,
        reviews: 4,
        issuesOpened: 1,
        ...LINES,
        importedAdded: 6000,
        languages: [],
      },
      {
        date: "2026-03-05",
        group: null,
        ...ZERO,
        ...STYLE,
        ...SIZES,
        commits: 2,
        ...LINES,
        linesAdded: 50,
        linesRemoved: 5,
        languages: [lang("Python", 40, 5), lang("TypeScript", 10)],
      },
    ],
    repoDays: [
      {
        date: "2026-01-10",
        repo: "r1",
        ...ZERO,
        ...STYLE,
        commits: 2,
        ...LINES,
        linesAdded: 90,
        linesRemoved: 10,
        languages: [lang("TypeScript", 90, 10)],
      },
      { date: "2026-01-10", repo: "r2", ...ZERO, ...STYLE, commits: 1 },
      { date: "2026-03-05", repo: "r3", ...ZERO, ...STYLE, commits: 2, ...LINES, linesAdded: 50, linesRemoved: 5 },
    ],
    ...extra,
  };
}

describe("activityCounts", () => {
  test("sums all groups' rows, and counts a day with any activity as active", () => {
    expect(activityCounts(file())).toEqual({
      commits: 5,
      prsOpened: 2,
      prsMerged: 1,
      reviews: 4,
      issuesOpened: 1,
      activeDays: 3,
    });
  });

  test("takes one group, one repo, or a span of dates with both ends included", () => {
    expect(activityCounts(file(), { group: "Work" })).toMatchObject({ commits: 1, activeDays: 1 });
    expect(activityCounts(file(), { repo: "r1" })).toMatchObject({ commits: 2, activeDays: 1 });
    expect(activityCounts(file(), { from: "2026-03-02", to: "2026-03-05" })).toMatchObject({
      commits: 2,
      prsOpened: 2,
      activeDays: 2,
    });
    expect(activityCounts(file(), { to: "2026-03-02" })).toMatchObject({ commits: 3, prsOpened: 2, activeDays: 2 });
  });

  test("gives zero for a group or a repo key the file doesn't have", () => {
    const none = { ...ZERO, activeDays: 0 };
    expect(activityCounts(file(), { group: "Nobody" })).toEqual(none);
    expect(activityCounts(file(), { repo: "r9" })).toEqual(none);
  });
});

describe("linesAndLanguages", () => {
  test("sums lines, keeps imported lines apart, and shares languages by lines changed", () => {
    expect(linesAndLanguages(file(), DEFAULT)).toEqual({
      lines: { added: 150, removed: 15, importedAdded: 6000, importedRemoved: 0 },
      languages: [
        { name: "TypeScript", added: 100, removed: 10, share: 110 / 165 },
        { name: "Python", added: 40, removed: 5, share: 45 / 165 },
        { name: "Markdown", added: 10, removed: 0, share: 10 / 165 },
      ],
    });
  });

  test("names the top languages and puts the rest, and any under the minimum share, in Other", () => {
    const top1 = linesAndLanguages(file(), { ...DEFAULT, top: 1 }).languages;
    expect(top1?.map((l) => [l.name, l.added + l.removed])).toEqual([
      ["TypeScript", 110],
      ["Other", 55],
    ]);
    const min = linesAndLanguages(file(), { ...DEFAULT, minShare: 0.1 }).languages;
    expect(min?.map((l) => l.name)).toEqual(["TypeScript", "Python", "Other"]);
    expect(min?.reduce((sum, l) => sum + l.share, 0)).toBeCloseTo(1);
    const none = linesAndLanguages(file(), { ...DEFAULT, top: 0 }).languages;
    expect(none).toEqual([{ name: "Other", added: 150, removed: 15, share: 1 }]);
  });

  test("leaves a hidden language unnamed: the next takes its place, and its lines count in Other and every total", () => {
    const hidden = linesAndLanguages(file(), { ...DEFAULT, top: 2, hide: ["TypeScript"] });
    expect(hidden.languages?.map((l) => [l.name, l.added + l.removed])).toEqual([
      ["Python", 45],
      ["Markdown", 10],
      ["Other", 110],
    ]);
    expect(hidden.lines).toEqual(linesAndLanguages(file(), DEFAULT).lines);
    expect(languagesOverTime(file(), { ...DEFAULT, hide: ["TypeScript"] }).languages).not.toContain("TypeScript");
  });

  test("keeps a language whose share is exactly the minimum, and orders a tie by name", () => {
    const even = file({
      days: [
        {
          date: "2026-01-01",
          group: null,
          ...ZERO,
          ...STYLE,
          ...SIZES,
          commits: 1,
          ...LINES,
          languages: [lang("Rust", 1), lang("Go", 1), lang("C", 2)],
        },
      ],
    });
    expect(linesAndLanguages(even, { top: 5, minShare: 0.25, hide: [] }).languages?.map((l) => l.name)).toEqual([
      "C",
      "Go",
      "Rust",
    ]);
  });

  test("folds a published Other into the Other it shows", () => {
    const withOther = file({
      days: [
        {
          date: "2026-01-01",
          group: null,
          ...ZERO,
          ...STYLE,
          ...SIZES,
          commits: 1,
          ...LINES,
          languages: [lang("Other", 5), lang("TypeScript", 20), lang("Python", 1)],
        },
      ],
    });
    expect(linesAndLanguages(withOther, { ...DEFAULT, top: 1 }).languages?.map((l) => [l.name, l.added])).toEqual([
      ["TypeScript", 20],
      ["Other", 6],
    ]);
  });

  test("says what a repo row's show level hides with undefined, never as zero", () => {
    expect(linesAndLanguages(file(), DEFAULT, { repo: "r1" }).languages?.map((l) => l.name)).toEqual(["TypeScript"]);
    expect(linesAndLanguages(file(), DEFAULT, { repo: "r2" })).toEqual({ lines: undefined, languages: undefined });
    expect(linesAndLanguages(file(), DEFAULT, { repo: "r3" })).toEqual({
      lines: { added: 50, removed: 5, importedAdded: 0, importedRemoved: 0 },
      languages: undefined,
    });
  });

  test("gives zero lines and no languages for an empty span, without dividing by zero", () => {
    expect(linesAndLanguages(file(), DEFAULT, { repo: "r1", from: "2027-01-01" })).toEqual({
      lines: { added: 0, removed: 0, importedAdded: 0, importedRemoved: 0 },
      languages: [],
    });
    expect(linesAndLanguages(file({ days: [] }), DEFAULT).languages).toEqual([]);
  });
});

describe("languagesOverTime", () => {
  test("gives every month from the first with language lines to the last, with the same languages each month", () => {
    expect(languagesOverTime(file(), { ...DEFAULT, top: 2 })).toEqual({
      languages: ["TypeScript", "Python", "Other"],
      months: [
        { month: "2026-01", lines: { TypeScript: 100, Python: 0, Other: 10 } },
        { month: "2026-02", lines: { TypeScript: 0, Python: 0, Other: 0 } },
        { month: "2026-03", lines: { TypeScript: 10, Python: 45, Other: 0 } },
      ],
    });
  });

  test("doesn't start a series at a month with no language lines, and fills a gap across a year end", () => {
    const span = file({
      days: [
        { date: "2025-10-02", group: null, ...ZERO, ...STYLE, ...SIZES, prsOpened: 1, ...LINES, languages: [] },
        {
          date: "2025-10-15",
          group: null,
          ...ZERO,
          ...STYLE,
          ...SIZES,
          commits: 1,
          ...LINES,
          languages: [lang("Go", 0)],
        },
        {
          date: "2025-11-30",
          group: null,
          ...ZERO,
          ...STYLE,
          ...SIZES,
          commits: 1,
          ...LINES,
          languages: [lang("Go", 1)],
        },
        {
          date: "2026-02-01",
          group: null,
          ...ZERO,
          ...STYLE,
          ...SIZES,
          commits: 1,
          ...LINES,
          languages: [lang("Go", 2)],
        },
      ],
    });
    expect(languagesOverTime(span, DEFAULT).months).toEqual([
      { month: "2025-11", lines: { Go: 1 } },
      { month: "2025-12", lines: { Go: 0 } },
      { month: "2026-01", lines: { Go: 0 } },
      { month: "2026-02", lines: { Go: 2 } },
    ]);
  });

  test("works for a group and for a repo that shows languages, and gives nothing for one that doesn't", () => {
    expect(languagesOverTime(file(), DEFAULT, { group: "Work" })).toEqual({
      languages: ["Markdown"],
      months: [{ month: "2026-01", lines: { Markdown: 10 } }],
    });
    expect(languagesOverTime(file(), DEFAULT, { repo: "r1" }).months).toEqual([
      { month: "2026-01", lines: { TypeScript: 100 } },
    ]);
    expect(languagesOverTime(file(), DEFAULT, { repo: "r3" })).toEqual({ languages: [], months: [] });
    expect(languagesOverTime(file(), DEFAULT, { from: "2027-01-01" })).toEqual({ languages: [], months: [] });
  });
});
