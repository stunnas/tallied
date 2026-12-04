// Trophies: badges earned from figures the cards already show, read over the card's year, the 365 days ending on the
// day the data file was made, from the all-groups rows (and, for a few, the per-repo rows and repo entries). Each has a
// card, and either five levels, drawn as tally strokes, or one. A trophy that reads a setting is withheld, unearned and
// with no value, while that setting is off:
//
// - timezone: every trophy read by hour of day or by day (streaks, weeks, months, weekends, weekdays), since days and
//   hours count in UTC until tallied.yml sets a time zone, and a trophy counted in the wrong zone would be wrong.
// - firstReviewTimes: Well Reviewed, which reads how long others took to first review your PRs.
//
// A trophy read from a share or a median needs at least MIN_SAMPLE of what it reads (commits, reviews, merges, first
// reviews) or MIN_LINES lines changed, so a handful can't earn it. A trophy never names a repo.

import { medianBin } from "../bins.ts";
import { addDays, generatedDay, weekdayOf } from "../dates/day.ts";
import { OTHER_LANGUAGE } from "../languages/languages.ts";
import { prFlow, reviewDepth } from "../metrics/pr-and-review.ts";
import { releases, testShare } from "../metrics/reach-and-life.ts";
import { isActive, type Row, rowsIn } from "../metrics/scope.ts";
import { CALENDAR_DAYS, commitStyle, streaks, timePatterns } from "../metrics/time-and-style.ts";
import type { DataFile } from "../schema/data-file.ts";

/** The card whose figure earns a trophy, in the order cards show them. */
export const TROPHY_CARDS = ["activity", "rhythm", "pull-requests", "languages", "commit-style", "projects"] as const;
export type TrophyCard = (typeof TROPHY_CARDS)[number];

/** A setting a trophy reads, which must be on for it to be earned. */
export type TrophySetting = "timezone" | "firstReviewTimes";

/** The fewest commits, reviews, merges or first reviews a share or median is read from. */
export const MIN_SAMPLE = 10;

/** The fewest lines changed a share of lines is read from. */
export const MIN_LINES = 1000;

export interface Trophy {
  readonly id: string;
  readonly name: string;
  readonly card: TrophyCard;
  /** 0 when not earned; up to `maxLevel`. */
  readonly level: number;
  /** 5 for a trophy with levels, 1 for one without. */
  readonly maxLevel: number;
  /** What it's earned from (a count, or a share in percent); undefined while withheld or with too little to read. */
  readonly value: number | undefined;
  /** The value the next level needs; undefined at the top level and for a trophy without levels. */
  readonly next: number | undefined;
  /** The settings that are off, so the trophy can't be earned; empty when none. */
  readonly withheld: readonly TrophySetting[];
}

/** What every trophy reads: the year's rows and the figures several share. */
interface Year {
  readonly file: DataFile;
  readonly from: string;
  readonly to: string;
  readonly rows: readonly Row[];
  readonly active: ReadonlySet<string>;
}

interface Definition {
  readonly id: string;
  readonly name: string;
  readonly card: TrophyCard;
  readonly needs?: readonly TrophySetting[];
  /** The five levels' thresholds, lowest first; left out for a trophy without levels, earned when `measure` is 1. */
  readonly levels?: (year: Year) => readonly number[];
  /** The value, or undefined when there's too little to read it from. */
  readonly measure: (year: Year) => number | undefined;
}

const levels =
  (...thresholds: number[]) =>
  () =>
    thresholds;
const yes = (earned: boolean) => (earned ? 1 : 0);
const sum = (values: readonly number[]) => values.reduce((total, n) => total + n, 0);
const percent = (share: number) => Math.round(share * 1000) / 10;

/** Each row's counts in one bin field, added up bin by bin. */
function binTotals(rows: readonly Row[], field: "sessionLengths" | "subjectLengths"): number[] {
  const totals: number[] = [];
  for (const row of rows) {
    row[field].forEach((n, bin) => {
      totals[bin] = (totals[bin] ?? 0) + n;
    });
  }
  return totals;
}

/** Lines changed per language over the year, Other included. */
function languageLines(rows: readonly Row[]): Map<string, number> {
  const lines = new Map<string, number>();
  for (const row of rows) {
    for (const language of row.languages ?? []) {
      lines.set(language.name, (lines.get(language.name) ?? 0) + language.added + language.removed);
    }
  }
  return lines;
}

/** Each named language's share of all language lines, or undefined with fewer than MIN_LINES. */
function languageShares(year: Year): number[] | undefined {
  const lines = languageLines(year.rows);
  const total = sum([...lines.values()]);
  if (total < MIN_LINES) return undefined;
  return [...lines.entries()].filter(([name]) => name !== OTHER_LANGUAGE).map(([, n]) => n / total);
}

/** Per-repo rows in the year: shown repos only, since a repo with no row is never named. */
function repoRows(year: Year) {
  return year.file.repoDays.filter((row) => row.date >= year.from && row.date <= year.to);
}

const mondayOf = (date: string) => addDays(date, -weekdayOf(date));

const DEFINITIONS: readonly Definition[] = [
  // Activity
  {
    id: "full-tally",
    name: "Full Tally",
    card: "activity",
    needs: ["timezone"],
    levels: (year) => {
      let weeks = 0;
      for (let monday = mondayOf(year.from); monday <= year.to; monday = addDays(monday, 7)) weeks += 1;
      return [10, 20, 30, 40, weeks];
    },
    measure: (year) => new Set([...year.active].map(mondayOf)).size,
  },
  {
    id: "every-month",
    name: "Every Month",
    card: "activity",
    needs: ["timezone"],
    // The twelve calendar months before the current one, so a month only just begun can't take it away.
    measure: (year) => {
      const months = new Set([...year.active].map((date) => date.slice(0, 7)));
      const first = `${year.to.slice(0, 7)}-01`;
      let month = first;
      for (let n = 0; n < 12; n++) {
        month = addDays(month, -1).slice(0, 7);
        if (!months.has(month)) return 0;
        month = `${month}-01`;
      }
      return 1;
    },
  },
  {
    id: "long-gate",
    name: "Long Gate",
    card: "activity",
    needs: ["timezone"],
    levels: levels(7, 14, 30, 60, 100),
    measure: (year) => streaks(year.file, { from: year.from, to: year.to }).longest,
  },
  {
    id: "steady",
    name: "Steady",
    card: "activity",
    needs: ["timezone"],
    levels: levels(25, 50, 100, 150, 200),
    measure: (year) => year.active.size,
  },
  {
    id: "comeback",
    name: "Comeback",
    card: "activity",
    needs: ["timezone"],
    // Active again after 30 or more days with no activity, with some before them in the year.
    measure: (year) => {
      const days = [...year.active].sort();
      return yes(days.some((day, i) => i > 0 && addDays(days[i - 1] ?? day, 31) <= day));
    },
  },
  {
    id: "weekends-off",
    name: "Weekends Off",
    card: "activity",
    needs: ["timezone"],
    levels: levels(5, 10, 20, 30, 40),
    // Whole weekends in the year, Saturday and Sunday, with no activity on either day, after a week with activity on a
    // weekday: time off, not time away.
    measure: (year) => {
      const workedThatWeek = (saturday: string) => [1, 2, 3, 4, 5].some((n) => year.active.has(addDays(saturday, -n)));
      let off = 0;
      for (
        let saturday = addDays(mondayOf(year.from), 5);
        addDays(saturday, 1) <= year.to;
        saturday = addDays(saturday, 7)
      ) {
        const quiet = !year.active.has(saturday) && !year.active.has(addDays(saturday, 1));
        if (saturday >= year.from && quiet && workedThatWeek(saturday)) off += 1;
      }
      return off;
    },
  },
  // Rhythm
  {
    id: "night-owl",
    name: "Night Owl",
    card: "rhythm",
    needs: ["timezone"],
    levels: levels(5, 10, 25, 50, 100),
    measure: (year) => sum(timePatterns(year.file, { from: year.from, to: year.to }).byHour.slice(0, 5)),
  },
  {
    id: "early-bird",
    name: "Early Bird",
    card: "rhythm",
    needs: ["timezone"],
    levels: levels(5, 10, 25, 50, 100),
    measure: (year) => sum(timePatterns(year.file, { from: year.from, to: year.to }).byHour.slice(5, 8)),
  },
  {
    id: "nine-to-five",
    name: "Nine to Five",
    card: "rhythm",
    needs: ["timezone"],
    // 80% of commits on weekdays from 9:00 to 16:59.
    measure: (year) => {
      const patterns = timePatterns(year.file, { from: year.from, to: year.to });
      const commits = sum(patterns.byHour);
      if (commits < MIN_SAMPLE) return undefined;
      const office = sum(patterns.byWeekdayHour.slice(0, 5).map((hours) => sum(hours.slice(9, 17))));
      return yes(office >= 0.8 * commits);
    },
  },
  {
    id: "deep-work",
    name: "Deep Work",
    card: "rhythm",
    levels: levels(3, 5, 10, 25, 50),
    measure: (year) => binTotals(year.rows, "sessionLengths")[3] ?? 0,
  },
  {
    id: "quick-fix",
    name: "Quick Fix",
    card: "rhythm",
    levels: levels(5, 10, 25, 50, 100),
    measure: (year) => binTotals(year.rows, "sessionLengths")[0] ?? 0,
  },
  {
    id: "every-day-of-the-week",
    name: "Every Day of the Week",
    card: "rhythm",
    needs: ["timezone"],
    // Each weekday over 10% of commits.
    measure: (year) => {
      const byWeekday = timePatterns(year.file, { from: year.from, to: year.to }).byWeekday;
      const commits = sum(byWeekday);
      if (commits < MIN_SAMPLE) return undefined;
      return yes(byWeekday.every((n) => n > 0.1 * commits));
    },
  },
  // Pull requests and reviews
  {
    id: "first-merge",
    name: "First Merge",
    card: "pull-requests",
    measure: (year) => yes(prFlow(year.file, { from: year.from, to: year.to }).merged > 0),
  },
  {
    id: "merge-train",
    name: "Merge Train",
    card: "pull-requests",
    levels: levels(5, 10, 25, 50, 100),
    measure: (year) => prFlow(year.file, { from: year.from, to: year.to }).merged,
  },
  {
    id: "fast-lane",
    name: "Fast Lane",
    card: "pull-requests",
    // A median merge under an hour, over 10 merges.
    measure: (year) => {
      const flow = prFlow(year.file, { from: year.from, to: year.to });
      if (flow.merged <= MIN_SAMPLE) return undefined;
      return yes(flow.timeToMerge.medianBin === 0);
    },
  },
  {
    id: "second-pair-of-eyes",
    name: "Second Pair of Eyes",
    card: "pull-requests",
    levels: levels(5, 10, 25, 50, 100),
    measure: (year) => reviewDepth(year.file, { from: year.from, to: year.to }).reviews,
  },
  {
    id: "thorough",
    name: "Thorough",
    card: "pull-requests",
    // Two comments per review, over 10 reviews.
    measure: (year) => {
      const depth = reviewDepth(year.file, { from: year.from, to: year.to });
      if (depth.reviews <= MIN_SAMPLE) return undefined;
      return yes(depth.commentsPerReview >= 2);
    },
  },
  {
    id: "well-reviewed",
    name: "Well Reviewed",
    card: "pull-requests",
    needs: ["firstReviewTimes"],
    // A median wait under a day for others' first review of your PRs (the first three bins end at 24 hours).
    measure: (year) => {
      const wait = prFlow(year.file, { from: year.from, to: year.to }).firstReviewWait;
      if (wait === undefined || sum(wait.bins.map((bin) => bin.count)) < MIN_SAMPLE) return undefined;
      return yes(wait.medianBin !== undefined && (wait.bins[wait.medianBin]?.fromHours ?? 24) < 24);
    },
  },
  {
    id: "many-hands",
    name: "Many Hands",
    card: "pull-requests",
    levels: levels(2, 3, 5, 7, 10),
    measure: (year) =>
      new Set(
        repoRows(year)
          .filter((row) => row.prsMerged > 0)
          .map((row) => row.repo),
      ).size,
  },
  // Languages
  {
    id: "polyglot",
    name: "Polyglot",
    card: "languages",
    levels: levels(2, 3, 5, 7, 10),
    measure: (year) =>
      [...languageLines(year.rows).entries()].filter(([name, n]) => name !== OTHER_LANGUAGE && n > 0).length,
  },
  {
    id: "well-rounded",
    name: "Well Rounded",
    card: "languages",
    measure: (year) => {
      const shares = languageShares(year);
      return shares === undefined ? undefined : yes(shares.filter((share) => share > 0.1).length >= 3);
    },
  },
  {
    id: "specialist",
    name: "Specialist",
    card: "languages",
    measure: (year) => {
      const shares = languageShares(year);
      return shares === undefined ? undefined : yes(shares.some((share) => share >= 0.8));
    },
  },
  {
    id: "bilingual",
    name: "Bilingual",
    card: "languages",
    measure: (year) => {
      const shares = languageShares(year);
      return shares === undefined ? undefined : yes(shares.filter((share) => share > 0.3).length >= 2);
    },
  },
  // Commit style
  {
    id: "committed",
    name: "Committed",
    card: "commit-style",
    levels: levels(50, 100, 250, 500, 1000),
    measure: (year) => commitStyle(year.file, { from: year.from, to: year.to }).commits,
  },
  {
    id: "tidy-history",
    name: "Tidy History",
    card: "commit-style",
    levels: levels(50, 60, 70, 80, 90),
    measure: (year) => {
      const style = commitStyle(year.file, { from: year.from, to: year.to });
      return style.commits < MIN_SAMPLE ? undefined : percent(style.conventionalShare);
    },
  },
  {
    id: "small-steps",
    name: "Small Steps",
    card: "commit-style",
    // A median commit under 50 lines: in the 1-9 or 10-49 bin.
    measure: (year) => {
      const counts = (commitStyle(year.file, { from: year.from, to: year.to }).sizes ?? []).map((bin) => bin.count);
      if (sum(counts) < MIN_SAMPLE) return undefined;
      return yes((medianBin(counts) ?? Number.POSITIVE_INFINITY) <= 1);
    },
  },
  {
    id: "clear-subjects",
    name: "Clear Subjects",
    card: "commit-style",
    // A median subject under 50 characters: in the 0-29 or 30-49 bin.
    measure: (year) => {
      const counts = binTotals(year.rows, "subjectLengths");
      if (sum(counts) < MIN_SAMPLE) return undefined;
      return yes((medianBin(counts) ?? Number.POSITIVE_INFINITY) <= 1);
    },
  },
  {
    id: "fixer",
    name: "Fixer",
    card: "commit-style",
    levels: levels(5, 10, 25, 50, 100),
    measure: (year) => typeCount(year, "fix"),
  },
  {
    id: "builder",
    name: "Builder",
    card: "commit-style",
    levels: levels(5, 10, 25, 50, 100),
    measure: (year) => typeCount(year, "feat"),
  },
  {
    id: "docs-keeper",
    name: "Docs Keeper",
    card: "commit-style",
    levels: levels(3, 5, 10, 25, 50),
    measure: (year) => typeCount(year, "docs"),
  },
  {
    id: "refactorer",
    name: "Refactorer",
    card: "commit-style",
    levels: levels(3, 5, 10, 25, 50),
    measure: (year) => typeCount(year, "refactor"),
  },
  // Projects
  {
    id: "shipped",
    name: "Shipped",
    card: "projects",
    measure: (year) => yes(releases(year.file, { from: year.from, to: year.to }).releases > 0),
  },
  {
    id: "shipper",
    name: "Shipper",
    card: "projects",
    levels: levels(2, 3, 5, 10, 25),
    measure: (year) => releases(year.file, { from: year.from, to: year.to }).releases,
  },
  {
    id: "test-minded",
    name: "Test Minded",
    card: "projects",
    levels: levels(10, 20, 30, 40, 50),
    measure: (year) => {
      const share = testShare(year.file, { from: year.from, to: year.to });
      return share === undefined || share.lines < MIN_LINES ? undefined : percent(share.share);
    },
  },
  {
    id: "starred",
    name: "Starred",
    card: "projects",
    levels: levels(5, 10, 25, 50, 100),
    // Stars on one public or named repo, never saying which.
    measure: (year) => Math.max(0, ...year.file.repos.map((repo) => ("stars" in repo ? (repo.stars ?? 0) : 0))),
  },
  {
    id: "followed",
    name: "Followed",
    card: "projects",
    levels: levels(5, 10, 25, 50, 100),
    measure: (year) => year.file.followers ?? 0,
  },
  {
    id: "many-projects",
    name: "Many Projects",
    card: "projects",
    levels: levels(2, 3, 5, 7, 10),
    measure: (year) =>
      new Set(
        repoRows(year)
          .filter(isActive)
          .map((row) => row.repo),
      ).size,
  },
];

function typeCount(year: Year, type: string): number {
  return commitStyle(year.file, { from: year.from, to: year.to }).types.find((t) => t.type === type)?.commits ?? 0;
}

/** Every trophy's id, in the order cards and the dashboard list them. */
export const TROPHY_IDS: readonly string[] = DEFINITIONS.map((d) => d.id);

/** Every trophy, earned or not, over the year ending on the day the file was made, in TROPHY_IDS' order. */
export function trophies(file: DataFile): Trophy[] {
  const to = generatedDay(file);
  const from = addDays(to, -(CALENDAR_DAYS - 1));
  const rows = rowsIn(file, { from, to });
  const year: Year = { file, from, to, rows, active: new Set(rows.filter(isActive).map((row) => row.date)) };
  const on: Record<TrophySetting, boolean> = {
    timezone: file.timezoneSet,
    firstReviewTimes: file.settings.firstReviewTimes,
  };
  return DEFINITIONS.map((definition) => {
    const thresholds = definition.levels?.(year);
    const maxLevel = thresholds === undefined ? 1 : thresholds.length;
    const withheld = (definition.needs ?? []).filter((setting) => !on[setting]);
    const base = { id: definition.id, name: definition.name, card: definition.card, maxLevel, withheld };
    if (withheld.length > 0) return { ...base, level: 0, value: undefined, next: undefined };
    const value = definition.measure(year);
    if (thresholds === undefined) return { ...base, level: value === 1 ? 1 : 0, value, next: undefined };
    const level = value === undefined ? 0 : thresholds.filter((threshold) => value >= threshold).length;
    return { ...base, level, value, next: thresholds[level] };
  });
}

/**
 * The trophies a profile card shows, up to `count`: those named in `picked`, in its order, that are earned; with none
 * named, the earned ones with the highest levels, ties in TROPHY_IDS' order. A name that isn't a trophy throws.
 */
export function shownTrophies(all: readonly Trophy[], picked?: readonly string[], count = 3): Trophy[] {
  const earned = all.filter((trophy) => trophy.level > 0);
  if (picked !== undefined && picked.length > 0) {
    for (const id of picked) if (!TROPHY_IDS.includes(id)) throw new Error(`"${id}" isn't a trophy`);
    return picked.flatMap((id) => earned.filter((trophy) => trophy.id === id)).slice(0, count);
  }
  const order = (trophy: Trophy) => TROPHY_IDS.indexOf(trophy.id);
  return [...earned].sort((a, b) => b.level - a.level || order(a) - order(b)).slice(0, count);
}
