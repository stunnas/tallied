import { describe, expect, test } from "bun:test";
import type { DataFile } from "../schema/data-file.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import { counts, languagesOverTime, linesAndLanguages } from "./core-metrics.ts";

const ZERO = { commits: 0, prsOpened: 0, prsMerged: 0, reviews: 0, issuesOpened: 0 };
const LINES = { linesAdded: 0, linesRemoved: 0, importedAdded: 0, importedRemoved: 0 };
const lang = (name: string, added: number, removed = 0) => ({ name, added, removed });

function file(extra: Partial<DataFile> = {}): DataFile {
  return {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: "2026-12-03T12:00:00Z",
    timezone: "UTC",
    settings: { sources: [], groups: [], anonymousRows: [], namedRepos: [], namedOwners: [], showCount: false },
    repos: [],
    days: [
      {
        date: "2026-01-10",
        group: null,
        ...ZERO,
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
        commits: 1,
        ...LINES,
        linesAdded: 10,
        languages: [lang("Markdown", 10)],
      },
      {
        date: "2026-03-02",
        group: null,
        ...ZERO,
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
        commits: 2,
        ...LINES,
        linesAdded: 90,
        linesRemoved: 10,
        languages: [lang("TypeScript", 90, 10)],
      },
      { date: "2026-01-10", repo: "r2", ...ZERO, commits: 1 },
      { date: "2026-03-05", repo: "r3", ...ZERO, commits: 2, ...LINES, linesAdded: 50, linesRemoved: 5 },
    ],
    ...extra,
  };
}

describe("counts", () => {
  test("sums all groups' rows, and counts a day with any activity as active", () => {
    expect(counts(file())).toEqual({
      commits: 5,
      prsOpened: 2,
      prsMerged: 1,
      reviews: 4,
      issuesOpened: 1,
      activeDays: 3,
    });
  });

  test("takes one group, one repo, or a span of dates with both ends included", () => {
    expect(counts(file(), { group: "Work" })).toMatchObject({ commits: 1, activeDays: 1 });
    expect(counts(file(), { repo: "r1" })).toMatchObject({ commits: 2, activeDays: 1 });
    expect(counts(file(), { from: "2026-03-02", to: "2026-03-05" })).toMatchObject({
      commits: 2,
      prsOpened: 2,
      activeDays: 2,
    });
    expect(counts(file(), { group: "Nobody" })).toEqual({ ...ZERO, activeDays: 0 });
  });
});

describe("linesAndLanguages", () => {
  test("sums lines, keeps imported lines apart, and shares languages by lines changed", () => {
    expect(linesAndLanguages(file())).toEqual({
      lines: { added: 150, removed: 15, importedAdded: 6000, importedRemoved: 0 },
      languages: [
        { name: "TypeScript", added: 100, removed: 10, share: 110 / 165 },
        { name: "Python", added: 40, removed: 5, share: 45 / 165 },
        { name: "Markdown", added: 10, removed: 0, share: 10 / 165 },
      ],
    });
  });

  test("names the top languages and puts the rest, and any under the minimum share, in Other", () => {
    const top1 = linesAndLanguages(file(), {}, { top: 1 }).languages;
    expect(top1?.map((l) => [l.name, l.added + l.removed])).toEqual([
      ["TypeScript", 110],
      ["Other", 55],
    ]);
    const min = linesAndLanguages(file(), {}, { minShare: 0.1 }).languages;
    expect(min?.map((l) => l.name)).toEqual(["TypeScript", "Python", "Other"]);
    expect(min?.reduce((sum, l) => sum + l.share, 0)).toBeCloseTo(1);
  });

  test("folds a published Other into the Other it shows", () => {
    const withOther = file({
      days: [
        {
          date: "2026-01-01",
          group: null,
          ...ZERO,
          commits: 1,
          ...LINES,
          languages: [lang("Other", 5), lang("TypeScript", 20), lang("Python", 1)],
        },
      ],
    });
    expect(linesAndLanguages(withOther, {}, { top: 1 }).languages?.map((l) => [l.name, l.added])).toEqual([
      ["TypeScript", 20],
      ["Other", 6],
    ]);
  });

  test("says what a repo row's show level hides with undefined, never as zero", () => {
    expect(linesAndLanguages(file(), { repo: "r1" }).languages?.map((l) => l.name)).toEqual(["TypeScript"]);
    expect(linesAndLanguages(file(), { repo: "r2" })).toEqual({ lines: undefined, languages: undefined });
    expect(linesAndLanguages(file(), { repo: "r3" })).toEqual({
      lines: { added: 50, removed: 5, importedAdded: 0, importedRemoved: 0 },
      languages: undefined,
    });
  });

  test("gives no languages, not a division by zero, when nothing was changed", () => {
    expect(linesAndLanguages(file({ days: [] })).languages).toEqual([]);
  });
});

describe("languagesOverTime", () => {
  test("gives every month from the first active one to the last, with the same languages each month", () => {
    expect(languagesOverTime(file(), {}, { top: 2 })).toEqual({
      languages: ["TypeScript", "Python", "Other"],
      months: [
        { month: "2026-01", lines: { TypeScript: 100, Python: 0, Other: 10 } },
        { month: "2026-02", lines: { TypeScript: 0, Python: 0, Other: 0 } },
        { month: "2026-03", lines: { TypeScript: 10, Python: 45, Other: 0 } },
      ],
    });
  });

  test("crosses a year end, and gives nothing for a repo row with no languages or an empty span", () => {
    const span = file({
      days: [
        { date: "2025-12-31", group: null, ...ZERO, commits: 1, ...LINES, languages: [lang("Go", 1)] },
        { date: "2026-01-01", group: null, ...ZERO, commits: 1, ...LINES, languages: [lang("Go", 2)] },
      ],
    });
    expect(languagesOverTime(span).months.map((m) => m.month)).toEqual(["2025-12", "2026-01"]);
    expect(languagesOverTime(file(), { repo: "r2" })).toEqual({ languages: [], months: [] });
    expect(languagesOverTime(file(), { from: "2027-01-01" })).toEqual({ languages: [], months: [] });
  });
});
