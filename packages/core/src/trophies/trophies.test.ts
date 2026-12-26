import { describe, expect, test } from "bun:test";
import { addDays } from "../dates/day.ts";
import type { DataFile } from "../schema/data-file.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import { shownTrophies, TROPHY_CARDS, TROPHY_GUIDE, TROPHY_IDS, type Trophy, trophies } from "./trophies.ts";
import { MIN_LINES, MIN_SAMPLE } from "./year.ts";

// The year ends on Friday 4 December 2026, the day the file was made, and starts on Saturday 5 December 2025.
const TODAY = "2026-12-04";
const FIRST = "2025-12-05";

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

type Day = DataFile["days"][number];
type RepoDay = DataFile["repoDays"][number];

function day(date: string, extra: Partial<Day> = {}): Day {
  return { date, group: null, ...NONE, ...LINES, ...QUIET, commitSizes: [0, 0, 0, 0, 0, 0], languages: [], ...extra };
}

/** A day with `n` non-merge commits at `hour`, typed feat, each with a subject of 30 to 49 characters. */
function commits(date: string, n: number, hour = 10, extra: Partial<Day> = {}): Day {
  return day(date, {
    commits: n,
    commitHours: { [String(hour)]: n },
    commitTypes: { feat: n },
    subjectLengths: [0, n, 0, 0, 0],
    ...extra,
  });
}

function repoDay(date: string, repo: string, extra: Partial<RepoDay> = {}): RepoDay {
  return { date, repo, ...NONE, ...QUIET, ...extra };
}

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

const find = (all: readonly Trophy[], id: string): Trophy => {
  const trophy = all.find((t) => t.id === id);
  if (trophy === undefined) throw new Error(`no trophy ${id}`);
  return trophy;
};
const of = (f: DataFile, id: string) => find(trophies(f), id);
const pick = ({ level, value, next }: Trophy) => ({ level, value, next });

/** `count` days in a row from `start`, each with one commit. */
const run = (start: string, count: number) => Array.from({ length: count }, (_, i) => commits(addDays(start, i), 1));

describe("the trophy set", () => {
  test("has 37 trophies, 23 of them with five levels, each on one of the cards", () => {
    const all = trophies(file([]));
    expect(all).toHaveLength(37);
    expect(new Set(TROPHY_IDS).size).toBe(37);
    expect(all.filter((t) => t.maxLevel === 5)).toHaveLength(23);
    expect(all.filter((t) => t.maxLevel === 1)).toHaveLength(14);
    for (const trophy of all) expect(TROPHY_CARDS).toContain(trophy.card);
  });

  test("with no activity, nothing is earned", () => {
    expect(trophies(file([])).filter((t) => t.level > 0)).toEqual([]);
  });

  test("only the year counts: activity the day before it starts doesn't", () => {
    expect(of(file([commits(addDays(FIRST, -1), 100)]), "committed").value).toBe(0);
    expect(of(file([commits(FIRST, 100)]), "committed").value).toBe(100);
  });
});

describe("settings a trophy reads", () => {
  test("every trophy read by hour or by day waits for a time zone; the rest don't", () => {
    const all = trophies(file(run("2026-06-01", 40), { timezoneSet: false }));
    const waiting = all.filter((t) => t.withheld.includes("timezone")).map((t) => t.id);
    expect(waiting).toEqual([
      "full-tally",
      "every-month",
      "long-gate",
      "steady",
      "comeback",
      "weekends-off",
      "night-owl",
      "early-bird",
      "nine-to-five",
      "every-day-of-the-week",
    ]);
    // Withheld means unearned and unread, whatever the figures say.
    expect(pick(find(all, "steady"))).toEqual({ level: 0, value: undefined, next: undefined });
    expect(find(all, "committed").withheld).toEqual([]);
  });

  test("Well Reviewed waits for firstReviewTimes", () => {
    expect(of(file([]), "well-reviewed").withheld).toEqual(["firstReviewTimes"]);
    const on = file([], { settings: { ...file([]).settings, firstReviewTimes: true } });
    expect(of(on, "well-reviewed").withheld).toEqual([]);
  });
});

describe("ladders", () => {
  test("every trophy's thresholds are the decided ones", () => {
    const ladders = Object.fromEntries(trophies(file([])).map((t) => [t.id, t.thresholds]));
    expect(ladders).toEqual({
      "full-tally": [10, 20, 30, 40, 53],
      "every-month": [],
      "long-gate": [7, 14, 30, 60, 100],
      steady: [25, 50, 100, 150, 200],
      comeback: [],
      "weekends-off": [5, 10, 20, 30, 40],
      "night-owl": [5, 10, 25, 50, 100],
      "early-bird": [5, 10, 25, 50, 100],
      "nine-to-five": [],
      "deep-work": [3, 5, 10, 25, 50],
      "quick-fix": [5, 10, 25, 50, 100],
      "every-day-of-the-week": [],
      "first-merge": [],
      "merge-train": [5, 10, 25, 50, 100],
      "fast-lane": [],
      "second-pair-of-eyes": [5, 10, 25, 50, 100],
      thorough: [],
      "well-reviewed": [],
      "many-hands": [2, 3, 5, 7, 10],
      polyglot: [2, 3, 5, 7, 10],
      "well-rounded": [],
      specialist: [],
      bilingual: [],
      committed: [50, 100, 250, 500, 1000],
      "tidy-history": [50, 60, 70, 80, 90],
      "small-steps": [],
      "clear-subjects": [],
      fixer: [5, 10, 25, 50, 100],
      builder: [5, 10, 25, 50, 100],
      "docs-keeper": [3, 5, 10, 25, 50],
      refactorer: [3, 5, 10, 25, 50],
      shipped: [],
      shipper: [2, 3, 5, 10, 25],
      "test-minded": [10, 20, 30, 40, 50],
      starred: [5, 10, 25, 50, 100],
      followed: [5, 10, 25, 50, 100],
      "many-projects": [2, 3, 5, 7, 10],
    });
  });
});

describe("the guide", () => {
  test("says how each trophy is earned, in TROPHY_IDS' order, with the levels it's earned at", () => {
    const thresholds = new Map(trophies(file([])).map((t) => [t.id, t.thresholds]));
    expect(TROPHY_GUIDE.map((g) => g.id)).toEqual([...TROPHY_IDS]);
    for (const guide of TROPHY_GUIDE) {
      // Short enough for one line of a trophy tile in the widest face (render-cards' tile test fails on a cut line),
      // with the full wording, where it had to be shortened, in `detail`.
      expect([guide.id, guide.about.length > 0 && guide.about.length <= 34]).toEqual([guide.id, true]);
      expect([guide.id, guide.detail.length >= guide.about.length]).toEqual([guide.id, true]);
      const levels = thresholds.get(guide.id) ?? [];
      if (levels.length === 0) {
        expect([guide.id, guide.levels]).toEqual([guide.id, undefined]);
      } else if (guide.id === "full-tally") {
        // Its top level is every week the year touches: 53 for this year, written "all".
        expect(guide.levels).toEqual([...levels.slice(0, 4), "all"]);
      } else {
        expect([guide.id, guide.levels]).toEqual([guide.id, levels]);
      }
    }
    // With nothing cut, the full wording is the short line; where it was cut, the full wording says it all.
    const byGuideId = new Map(TROPHY_GUIDE.map((g) => [g.id, g]));
    expect(byGuideId.get("night-owl")?.detail).toBe(byGuideId.get("night-owl")?.about);
    expect(byGuideId.get("nine-to-five")?.detail).toBe("80% or more of commits on weekdays, 9 am to 5 pm");
  });

  test("names the settings each trophy waits for, its unit, the least it reads from, and what it reads", () => {
    const byId = new Map(TROPHY_GUIDE.map((g) => [g.id, g]));
    // With every setting off, each trophy is withheld for exactly the settings it reads.
    const all = new Map(trophies(file([], { timezoneSet: false })).map((t) => [t.id, t]));
    for (const guide of TROPHY_GUIDE) {
      expect([guide.id, [...guide.needs]]).toEqual([guide.id, [...(all.get(guide.id)?.withheld ?? [])]]);
    }
    expect(TROPHY_GUIDE.filter((g) => g.unit === "%").map((g) => g.id)).toEqual(["tidy-history", "test-minded"]);
    expect(byId.get("nine-to-five")?.from).toBe(`${MIN_SAMPLE} commits or more`);
    expect(byId.get("specialist")?.from).toBe(`${MIN_LINES.toLocaleString("en-US")} lines changed or more`);
    expect(byId.get("fast-lane")?.from).toBe(`${MIN_SAMPLE + 1} merges or more`);
    expect(TROPHY_GUIDE.filter((g) => g.from !== undefined).map((g) => g.id)).toEqual([
      "nine-to-five",
      "every-day-of-the-week",
      "fast-lane",
      "thorough",
      "well-reviewed",
      "well-rounded",
      "specialist",
      "bilingual",
      "tidy-history",
      "small-steps",
      "clear-subjects",
      "test-minded",
    ]);
    expect(TROPHY_GUIDE.filter((g) => g.span !== undefined).map((g) => g.id)).toEqual([
      "every-month",
      "starred",
      "followed",
    ]);
  });
});

describe("the year's end", () => {
  test("activity after the file's day doesn't count", () => {
    expect(of(file([commits(addDays(TODAY, 1), 100)]), "committed").value).toBe(0);
  });

  test("a weekend still under way on the file's day isn't counted", () => {
    // Made on Saturday 5 December 2026, after a week with work on Wednesday.
    const saturday = file([commits("2026-12-02", 1)], { generatedAt: "2026-12-05T12:00:00Z" });
    expect(of(saturday, "weekends-off").value).toBe(0);
    const monday = file([commits("2026-12-02", 1)], { generatedAt: "2026-12-07T12:00:00Z" });
    expect(of(monday, "weekends-off").value).toBe(1);
  });

  test("Comeback needs activity before the quiet days in the year", () => {
    expect(of(file([commits(addDays(FIRST, -1), 1), commits("2026-01-15", 1)]), "comeback").level).toBe(0);
  });
});

describe("levels", () => {
  test("a level for each threshold reached, with the next one to reach", () => {
    expect(pick(of(file(run("2026-06-01", 30)), "long-gate"))).toEqual({ level: 3, value: 30, next: 60 });
    expect(pick(of(file(run("2026-06-01", 30)), "steady"))).toEqual({ level: 1, value: 30, next: 50 });
    expect(pick(of(file(run("2026-06-01", 6)), "long-gate"))).toEqual({ level: 0, value: 6, next: 7 });
  });

  test("the top level has no next", () => {
    expect(pick(of(file([commits("2026-06-01", 1200)]), "committed"))).toEqual({
      level: 5,
      value: 1200,
      next: undefined,
    });
  });
});

describe("activity", () => {
  test("Full Tally's top level is every week of the year", () => {
    // A commit each Monday, and on Saturday 6 December 2025, the year's first week having no Monday in it.
    const mondays = Array.from({ length: 53 }, (_, i) => addDays("2025-12-08", 7 * i)).filter((d) => d <= TODAY);
    const all = file([commits("2025-12-06", 1), ...mondays.map((d) => commits(d, 1))]);
    const tally = of(all, "full-tally");
    expect(tally.level).toBe(5);
    expect(tally.value).toBe(mondays.length + 1);
    // One week missing is four levels.
    expect(of(file(mondays.map((d) => commits(d, 1))), "full-tally").level).toBe(4);
  });

  test("Every Month: each of the twelve months before this one", () => {
    const months = ["2025-12-10", ...Array.from({ length: 11 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}-10`)];
    expect(of(file(months.map((d) => commits(d, 1))), "every-month").level).toBe(1);
    expect(of(file(months.filter((d) => d !== "2026-07-10").map((d) => commits(d, 1))), "every-month").level).toBe(0);
    // The oldest of the twelve counts; this month, only just begun, doesn't stand in for it.
    const thisMonth = [...months.slice(1), "2026-12-02"];
    expect(of(file(thisMonth.map((d) => commits(d, 1))), "every-month").level).toBe(0);
    // The oldest month is read in full, though the year starts partway through it: 2 December 2025 is before it.
    expect(of(file(["2025-12-02", ...months.slice(1)].map((d) => commits(d, 1))), "every-month").level).toBe(1);
    // Made on a month's last day, the year starts on the 1st, and the oldest month is the one before it.
    const lastDay = file(
      months.map((d) => commits(d, 1)),
      { generatedAt: "2026-12-31T12:00:00Z" },
    );
    expect(of(lastDay, "every-month").level).toBe(1);
  });

  test("Comeback: active again after 30 or more quiet days", () => {
    expect(of(file([commits("2026-01-01", 1), commits("2026-02-01", 1)]), "comeback").level).toBe(1);
    expect(of(file([commits("2026-01-01", 1), commits("2026-01-31", 1)]), "comeback").level).toBe(0);
  });

  test("Weekends Off counts quiet weekends after a week with work on a weekday", () => {
    // Work every Wednesday, and every Saturday but five.
    const weeks = Array.from({ length: 52 }, (_, i) => addDays("2025-12-10", 7 * i)).filter((d) => d <= TODAY);
    const saturdays = weeks.map((wednesday) => addDays(wednesday, 3)).filter((d) => d <= TODAY);
    const skip = new Set(saturdays.slice(10, 15));
    const days = [...weeks, ...saturdays.filter((d) => !skip.has(d))].map((d) => commits(d, 1));
    expect(pick(of(file(days), "weekends-off"))).toEqual({ level: 1, value: 5, next: 10 });
    // A quiet weekend after a quiet week is time away, not time off.
    expect(of(file([commits("2026-06-01", 1)]), "weekends-off").value).toBe(1);
  });
});

describe("rhythm", () => {
  test("Night Owl counts commits from midnight to 5 am; Early Bird from 5 to 8 am", () => {
    // Midnight to 5 includes hour 0; 8:00 is past Early Bird.
    const all = file([
      commits("2026-06-01", 20, 4),
      commits("2026-06-04", 5, 0),
      commits("2026-06-02", 10, 5),
      commits("2026-06-03", 10, 8),
    ]);
    expect(pick(of(all, "night-owl"))).toEqual({ level: 3, value: 25, next: 50 });
    expect(pick(of(all, "early-bird"))).toEqual({ level: 2, value: 10, next: 25 });
  });

  test("Nine to Five: 80% on weekdays from 9 to 5, read from 10 commits or more", () => {
    // 1 June 2026 is a Monday.
    expect(of(file([commits("2026-06-01", 8, 9), commits("2026-06-02", 2, 20)]), "nine-to-five").level).toBe(1);
    expect(of(file([commits("2026-06-01", 7, 16), commits("2026-06-06", 3, 10)]), "nine-to-five").level).toBe(0);
    expect(of(file([commits("2026-06-01", 9, 10)]), "nine-to-five").value).toBeUndefined();
    // 8:00 and 17:00 are outside it; Friday is in it.
    expect(of(file([commits("2026-06-01", 8, 8), commits("2026-06-02", 2, 10)]), "nine-to-five").level).toBe(0);
    expect(of(file([commits("2026-06-01", 8, 17), commits("2026-06-02", 2, 10)]), "nine-to-five").level).toBe(0);
    expect(of(file([commits("2026-06-05", 8, 16), commits("2026-06-06", 2, 10)]), "nine-to-five").level).toBe(1);
  });

  test("Every Day of the Week: each weekday over 10% of commits", () => {
    expect(
      of(file(Array.from({ length: 7 }, (_, i) => commits(addDays("2026-06-01", i), 2))), "every-day-of-the-week")
        .level,
    ).toBe(1);
    const noSunday = Array.from({ length: 6 }, (_, i) => commits(addDays("2026-06-01", i), 2));
    expect(of(file(noSunday), "every-day-of-the-week").level).toBe(0);
    expect(
      of(
        file(Array.from({ length: 7 }, (_, i) => commits(addDays("2026-06-01", i), i < 2 ? 2 : 1))),
        "every-day-of-the-week",
      ).value,
    ).toBeUndefined();
    // Over 10% means more than exactly 10%: Sunday's 4 of 40 isn't.
    const tenth = Array.from({ length: 7 }, (_, i) => commits(addDays("2026-06-01", i), i < 6 ? 6 : 4));
    expect(of(file(tenth), "every-day-of-the-week").level).toBe(0);
  });

  test("Deep Work counts sessions over two hours and Quick Fix those under 30 minutes, with or without a time zone", () => {
    // The two sessions of 30 to 59 minutes are neither.
    const sessions = commits("2026-06-01", 11, 10, {
      sessions: 11,
      sessionMinutes: 700,
      sessionLengths: [5, 2, 1, 3],
    });
    const all = file([sessions], { timezoneSet: false });
    expect(pick(of(all, "deep-work"))).toEqual({ level: 1, value: 3, next: 5 });
    expect(pick(of(all, "quick-fix"))).toEqual({ level: 1, value: 5, next: 10 });
  });
});

describe("pull requests and reviews", () => {
  const merges = (n: number, bin: string) => day("2026-06-01", { prsMerged: n, prMergeHours: { [bin]: n } });

  test("First Merge and Merge Train count merges", () => {
    expect(of(file([merges(1, "0")]), "first-merge").level).toBe(1);
    expect(pick(of(file([merges(12, "0")]), "merge-train"))).toEqual({ level: 2, value: 12, next: 25 });
  });

  test("Fast Lane: a median merge under an hour, over 10 merges", () => {
    expect(of(file([merges(11, "0")]), "fast-lane").level).toBe(1);
    expect(of(file([merges(10, "0")]), "fast-lane").value).toBeUndefined();
    expect(of(file([merges(11, "1")]), "fast-lane").level).toBe(0);
  });

  test("Thorough: two comments per review, over 10 reviews", () => {
    const reviews = (n: number, comments: number) =>
      day("2026-06-01", {
        reviews: n,
        reviewOutcomes: { commented: n },
        reviewComments: comments,
        reviewResponseHours: { "0": n },
      });
    expect(of(file([reviews(11, 22)]), "thorough").level).toBe(1);
    expect(of(file([reviews(11, 21)]), "thorough").level).toBe(0);
    expect(of(file([reviews(10, 30)]), "thorough").value).toBeUndefined();
    expect(pick(of(file([reviews(11, 0)]), "second-pair-of-eyes"))).toEqual({ level: 2, value: 11, next: 25 });
  });

  test("Well Reviewed: a median wait under a day for others' first review, from 10 or more", () => {
    const on = (bins: Record<string, number>) =>
      file([day("2026-06-01", { prFirstReviewHours: bins })], {
        settings: { ...file([]).settings, firstReviewTimes: true },
      });
    // Bins 0 to 2 end at 24 hours; bin 3 starts there.
    expect(of(on({ "2": 6, "3": 4 }), "well-reviewed").level).toBe(1);
    expect(of(on({ "2": 4, "3": 6 }), "well-reviewed").level).toBe(0);
    expect(of(on({ "0": 9 }), "well-reviewed").value).toBeUndefined();
  });

  test("Many Hands counts shown repos with a merged PR, never naming them", () => {
    const repoDays = [
      repoDay("2026-06-01", "r1", { prsMerged: 1 }),
      repoDay("2026-06-02", "r2", { prsMerged: 2 }),
      repoDay("2026-06-03", "r3", { commits: 1 }),
    ];
    expect(pick(of(file([], { repoDays }), "many-hands"))).toEqual({ level: 1, value: 2, next: 3 });
    expect(pick(of(file([], { repoDays }), "many-projects"))).toEqual({ level: 2, value: 3, next: 5 });
    const before = [...repoDays, repoDay(addDays(FIRST, -1), "r4", { prsMerged: 1 })];
    expect(of(file([], { repoDays: before }), "many-hands").value).toBe(2);
  });
});

describe("languages", () => {
  const lines = (...languages: [string, number][]) =>
    file([day("2026-06-01", { languages: languages.map(([name, added]) => ({ name, added, removed: 0 })) })]);

  test("Polyglot leaves out a language with no lines", () => {
    expect(of(lines(["TypeScript", 10], ["Rust", 0], ["Go", 5]), "polyglot").value).toBe(2);
  });

  test("Polyglot counts languages by name, not Other", () => {
    expect(pick(of(lines(["TypeScript", 10], ["Rust", 5], ["Other", 50]), "polyglot"))).toEqual({
      level: 1,
      value: 2,
      next: 3,
    });
  });

  test("Well Rounded, Specialist and Bilingual read shares of all lines, Other included, from 1,000 lines", () => {
    const rounded = lines(["TypeScript", 400], ["Rust", 310], ["Go", 190], ["Other", 100]);
    expect(of(rounded, "well-rounded").level).toBe(1);
    expect(of(rounded, "bilingual").level).toBe(1);
    expect(of(rounded, "specialist").level).toBe(0);
    expect(of(lines(["TypeScript", 800], ["Rust", 200]), "specialist").level).toBe(1);
    expect(of(lines(["TypeScript", 800], ["Other", 199]), "specialist").value).toBeUndefined();
    // Other isn't a language to be a specialist in, though its lines count toward the whole.
    expect(of(lines(["TypeScript", 100], ["Other", 900]), "specialist").level).toBe(0);
    expect(of(lines(["TypeScript", 800], ["Rust", 200]), "bilingual").level).toBe(0);
    // Over the share means more than exactly it.
    expect(of(lines(["TypeScript", 700], ["Rust", 300]), "bilingual").level).toBe(0);
    expect(of(lines(["TypeScript", 450], ["Rust", 450], ["Go", 100]), "well-rounded").level).toBe(0);
  });
});

describe("commit style", () => {
  test("Tidy History reads the share of Conventional Commits, in percent", () => {
    const tidy = commits("2026-06-01", 10, 10, { commitTypes: { feat: 7, none: 3 } });
    expect(pick(of(file([tidy]), "tidy-history"))).toEqual({ level: 3, value: 70, next: 80 });
    // Merges are skipped: 4 more commits, typed none with no subject length, leave the share and Committed as they were.
    const merged = commits("2026-06-01", 14, 10, {
      commitTypes: { feat: 7, none: 7 },
      subjectLengths: [0, 10, 0, 0, 0],
    });
    expect(pick(of(file([merged]), "tidy-history"))).toEqual({ level: 3, value: 70, next: 80 });
    expect(of(file([merged]), "committed").value).toBe(10);
    // At a level's edge: 52 commits, 4 of them merges, are 48 non-merge commits, under Committed's first level of 50.
    const edge = commits("2026-06-01", 52, 10, {
      commitTypes: { feat: 48, none: 4 },
      subjectLengths: [0, 48, 0, 0, 0],
    });
    expect(pick(of(file([edge]), "committed"))).toEqual({ level: 0, value: 48, next: 50 });
    expect(of(file([commits("2026-06-01", 9)]), "tidy-history").value).toBeUndefined();
  });

  test("Small Steps and Clear Subjects read a median bin under 50, from 10 commits", () => {
    const small = commits("2026-06-01", 10, 10, {
      commitSizes: [3, 3, 4, 0, 0, 0],
      subjectLengths: [2, 4, 4, 0, 0],
    });
    expect(of(file([small]), "small-steps").level).toBe(1);
    expect(of(file([small]), "clear-subjects").level).toBe(1);
    const long = commits("2026-06-01", 10, 10, { commitSizes: [2, 2, 6, 0, 0, 0], subjectLengths: [0, 4, 6, 0, 0] });
    expect(of(file([long]), "small-steps").level).toBe(0);
    expect(of(file([long]), "clear-subjects").level).toBe(0);
    const few = commits("2026-06-01", 9, 10, { commitSizes: [9, 0, 0, 0, 0, 0], subjectLengths: [9, 0, 0, 0, 0] });
    expect(of(file([few]), "small-steps").value).toBeUndefined();
    expect(of(file([few]), "clear-subjects").value).toBeUndefined();
  });

  test("Fixer, Builder, Docs Keeper and Refactorer count their commit types", () => {
    const typed = day("2026-06-01", {
      commits: 40,
      commitHours: { "10": 40 },
      commitTypes: { fix: 12, feat: 20, docs: 5, refactor: 3 },
      subjectLengths: [0, 40, 0, 0, 0],
    });
    expect(pick(of(file([typed]), "fixer"))).toEqual({ level: 2, value: 12, next: 25 });
    expect(pick(of(file([typed]), "builder"))).toEqual({ level: 2, value: 20, next: 25 });
    expect(pick(of(file([typed]), "docs-keeper"))).toEqual({ level: 2, value: 5, next: 10 });
    expect(pick(of(file([typed]), "refactorer"))).toEqual({ level: 1, value: 3, next: 5 });
  });
});

describe("projects", () => {
  test("Shipped and Shipper count releases", () => {
    const shipped = file([day("2026-06-01", { releases: 3 })]);
    expect(of(shipped, "shipped").level).toBe(1);
    expect(pick(of(shipped, "shipper"))).toEqual({ level: 2, value: 3, next: 5 });
  });

  test("Test Minded reads the share of lines in tests, from 1,000 lines", () => {
    const tested = (added: number, testLines: number) =>
      file([
        day("2026-06-01", { linesAdded: added, testLines, languages: [{ name: "TypeScript", added, removed: 0 }] }),
      ]);
    expect(pick(of(tested(1000, 250), "test-minded"))).toEqual({ level: 2, value: 25, next: 30 });
    expect(of(tested(999, 500), "test-minded").value).toBeUndefined();
  });

  test("Starred reads the most stars on one repo; Followed, the followers", () => {
    const repos: DataFile["repos"] = [
      { key: "r1", kind: "public", name: "octo/one", stars: 12 },
      { key: "r2", kind: "public", name: "octo/two", stars: 30 },
      { key: "r3", kind: "anonymous", name: "Private project 1" },
    ];
    expect(pick(of(file([], { repos, followers: 7 }), "starred"))).toEqual({ level: 3, value: 30, next: 50 });
    expect(pick(of(file([], { repos, followers: 7 }), "followed"))).toEqual({ level: 1, value: 7, next: 10 });
  });
});

describe("which trophies a profile card shows", () => {
  const all = trophies(
    file([...run("2026-06-01", 30), commits("2026-07-01", 30, 2), day("2026-07-02", { releases: 1 })]),
  );

  test("the highest levels, ties in the set's order, up to three", () => {
    // Every commit is a feat: Tidy History at 5 and Builder at 4 (60 of them). Long Gate (31 days) and Night Owl (30
    // commits from midnight to 5) tie at 3, and Long Gate comes first in the set.
    expect(shownTrophies(all).map((t) => [t.id, t.level])).toEqual([
      ["tidy-history", 5],
      ["builder", 4],
      ["long-gate", 3],
    ]);
    expect(shownTrophies(all, undefined, 4).map((t) => t.id)).toEqual([
      "tidy-history",
      "builder",
      "long-gate",
      "night-owl",
    ]);
  });

  test("the ones named, in their order, when they're earned", () => {
    expect(shownTrophies(all, ["shipped", "night-owl", "steady"]).map((t) => t.id)).toEqual([
      "shipped",
      "night-owl",
      "steady",
    ]);
    // An unearned one is left out rather than shown empty.
    expect(shownTrophies(all, ["full-tally", "shipped"]).map((t) => t.id)).toEqual(["shipped"]);
    expect(() => shownTrophies(all, ["no-such-trophy"])).toThrow('"no-such-trophy" isn\'t a trophy');
  });

  test("ties go by the set's order whatever order the trophies come in", () => {
    expect(shownTrophies([...all].reverse(), undefined, 4).map((t) => t.id)).toEqual([
      "tidy-history",
      "builder",
      "long-gate",
      "night-owl",
    ]);
  });

  test("named ones: at most `count`, each once, and none named means the default", () => {
    expect(shownTrophies(all, ["shipped", "steady", "night-owl", "builder"]).map((t) => t.id)).toEqual([
      "shipped",
      "steady",
      "night-owl",
    ]);
    expect(shownTrophies(all, ["shipped", "shipped"]).map((t) => t.id)).toEqual(["shipped"]);
    expect(shownTrophies(all, []).map((t) => t.id)).toEqual(["tidy-history", "builder", "long-gate"]);
  });
});
