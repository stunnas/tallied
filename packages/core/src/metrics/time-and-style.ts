// The time-pattern, session and commit-style metrics, computed from the data file's rows over a scope (scope.ts):
//
// - streaks: runs of active days, a day with any commit, PR opened or merged, review or issue opened (as
//   activityCounts counts them). The current streak runs back from the scope's last day, the file's generated day in
//   its own time zone unless `to` says otherwise; a last day with no activity yet doesn't end it, since the day isn't
//   over, but a whole day without any does. The longest is the longest run anywhere in the span, the earliest on a tie.
// - calendar: every day of the span, by default the CALENDAR_DAYS days up to `to` (the generated day unless set), with
//   its contributions: commits, PRs opened, reviews and issues opened. Merged PRs are left out, so a PR isn't counted
//   twice; a day with only a merged PR is active for streaks but blank here. Its ends must be real dates and the span
//   at most MAX_CALENDAR_DAYS; a span that ends before it starts has no days.
// - time patterns: commits by hour of the day, by weekday (Monday first) and by both, in the file's time zone.
// - sessions: how many, their minutes, the average session's length, and how many fall in each length bin
//   (commits/commit-style.ts defines a session).
// - commit style, merges skipped: non-merge commits by Conventional Commit type, largest first and none last, the share
//   that follow the convention, commits by size bin and by subject-length bin, and how many merges were skipped. The
//   data file counts a merge as a commit typed none with no subject length or size (commits/commit-style.ts), so the
//   subject-length bins give the non-merge count and the merges come out of none; a repo whose show level has no lines
//   has no sizes, which is undefined rather than zero.

import {
  COMMIT_TYPE_KEYS,
  type CommitType,
  SESSION_LENGTH_RANGES,
  SUBJECT_LENGTH_RANGES,
} from "../commits/commit-style.ts";
import { addDays, generatedDay, requireDate, weekdayOf } from "../dates/day.ts";
import type { DataFile } from "../schema/data-file.ts";
import { binCounts, type CountBin, isActive, type MetricScope, rowsIn, type SizeBin, sizeBins } from "./scope.ts";

/** The calendar's span when `from` is left out: a year of days up to `to`. */
export const CALENDAR_DAYS = 365;

/** The longest span the calendar gives, ten years of days, so a span from a bad date can't run on. */
export const MAX_CALENDAR_DAYS = 3660;

export interface Streaks {
  /** Active days in a row up to the scope's last day (or the day before, while the last day has none yet). */
  readonly current: number;
  readonly longest: number;
  /** The longest run's first and last days; undefined when there's no active day. */
  readonly longestFrom: string | undefined;
  readonly longestTo: string | undefined;
}

export interface Calendar {
  readonly from: string;
  readonly to: string;
  /** Every day from `from` to `to`, in order, with no gaps. */
  readonly days: readonly { readonly date: string; readonly contributions: number }[];
  /** The most contributions on one day, for shading; 0 for an empty span. */
  readonly max: number;
}

export interface TimePatterns {
  /** Commits by hour, 24 entries from midnight. */
  readonly byHour: readonly number[];
  /** Commits by weekday, 7 entries from Monday. */
  readonly byWeekday: readonly number[];
  /** Commits by weekday (Monday first) and hour. */
  readonly byWeekdayHour: readonly (readonly number[])[];
}

export interface Sessions {
  readonly sessions: number;
  readonly minutes: number;
  /** Minutes per session, 0 when there are none. */
  readonly averageMinutes: number;
  /** Sessions by length in minutes, one entry per SESSION_LENGTH_BINS bin. */
  readonly lengths: readonly CountBin[];
}

export interface CommitStyleSummary {
  /** Non-merge commits. */
  readonly commits: number;
  /** Merges, skipped by every other figure here. */
  readonly merges: number;
  /** Each type with non-merge commits, largest first (ties by name) and none last, with its share of them. */
  readonly types: readonly { readonly type: CommitType; readonly commits: number; readonly share: number }[];
  /** The share of non-merge commits with a Conventional Commit type, from 0 to 1; 0 with none. */
  readonly conventionalShare: number;
  /** One entry per size bin; `to` is undefined for the last. Undefined for a repo whose show level has no lines. */
  readonly sizes: readonly SizeBin[] | undefined;
  /** Non-merge commits by subject length in characters, one entry per SUBJECT_LENGTH_BINS bin. */
  readonly subjectLengths: readonly CountBin[];
}

/**
 * Active days in a row. `also` adds days active only elsewhere (contributions elsewhere, cards/year.ts), which the
 * cards count; nothing else does.
 */
export function streaks(file: DataFile, scope: MetricScope = {}, also: ReadonlySet<string> = new Set()): Streaks {
  const last = scope.to ?? generatedDay(file);
  const active = new Set(
    rowsIn(file, { ...scope, to: last })
      .filter(isActive)
      .map((row) => row.date),
  );
  for (const day of also) if (day <= last && (scope.from === undefined || day >= scope.from)) active.add(day);
  const days = [...active].sort();
  let longest = 0;
  let longestFrom: string | undefined;
  let longestTo: string | undefined;
  let runStart: string | undefined;
  let run = 0;
  let previous: string | undefined;
  for (const day of days) {
    if (previous !== undefined && addDays(previous, 1) === day) {
      run += 1;
    } else {
      run = 1;
      runStart = day;
    }
    if (run > longest) {
      longest = run;
      longestFrom = runStart;
      longestTo = day;
    }
    previous = day;
  }
  let current = 0;
  let day = active.has(last) ? last : addDays(last, -1);
  while (active.has(day)) {
    current += 1;
    day = addDays(day, -1);
  }
  return { current, longest, longestFrom, longestTo };
}

export function calendar(file: DataFile, scope: MetricScope = {}): Calendar {
  const to = scope.to ?? generatedDay(file);
  const from = scope.from ?? addDays(to, -(CALENDAR_DAYS - 1));
  requireDate(from, "the calendar's first day");
  requireDate(to, "the calendar's last day");
  if (from <= to && addDays(from, MAX_CALENDAR_DAYS) <= to) {
    throw new Error(`the calendar spans at most ${MAX_CALENDAR_DAYS} days`);
  }
  const byDate = new Map<string, number>();
  for (const row of rowsIn(file, { ...scope, from, to })) {
    const contributions = row.commits + row.prsOpened + row.reviews + row.issuesOpened;
    byDate.set(row.date, (byDate.get(row.date) ?? 0) + contributions);
  }
  const days: { date: string; contributions: number }[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    days.push({ date, contributions: byDate.get(date) ?? 0 });
  }
  return { from, to, days, max: days.reduce((most, day) => Math.max(most, day.contributions), 0) };
}

export function timePatterns(file: DataFile, scope: MetricScope = {}): TimePatterns {
  const byWeekdayHour = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const row of rowsIn(file, scope)) {
    const weekday = byWeekdayHour[weekdayOf(row.date)] as number[];
    for (const [hour, commits] of Object.entries(row.commitHours)) {
      weekday[Number(hour)] = (weekday[Number(hour)] ?? 0) + commits;
    }
  }
  return {
    byHour: Array.from({ length: 24 }, (_, hour) => byWeekdayHour.reduce((sum, day) => sum + (day[hour] ?? 0), 0)),
    byWeekday: byWeekdayHour.map((day) => day.reduce((sum, n) => sum + n, 0)),
    byWeekdayHour,
  };
}

export function sessions(file: DataFile, scope: MetricScope = {}): Sessions {
  let count = 0;
  let minutes = 0;
  for (const row of rowsIn(file, scope)) {
    count += row.sessions;
    minutes += row.sessionMinutes;
  }
  return {
    sessions: count,
    minutes,
    averageMinutes: count === 0 ? 0 : minutes / count,
    lengths: binCounts(rowsIn(file, scope), SESSION_LENGTH_RANGES, (row) => row.sessionLengths),
  };
}

export function commitStyle(file: DataFile, scope: MetricScope = {}): CommitStyleSummary {
  const rows = rowsIn(file, scope);
  const byType = new Map<CommitType, number>();
  let all = 0;
  for (const row of rows) {
    all += row.commits;
    for (const type of COMMIT_TYPE_KEYS) {
      const n = row.commitTypes[type] ?? 0;
      if (n > 0) byType.set(type, (byType.get(type) ?? 0) + n);
    }
  }
  const subjectLengths = binCounts(rows, SUBJECT_LENGTH_RANGES, (row) => row.subjectLengths);
  // Every non-merge commit has a subject length and no merge has one, so the bins add up to the non-merge commits; the
  // merges are the rest, every one typed none, and are taken out of none.
  const commits = subjectLengths.reduce((sum, bin) => sum + bin.count, 0);
  const merges = Math.max(0, all - commits);
  const none = Math.max(0, (byType.get("none") ?? 0) - merges);
  if (none > 0) byType.set("none", none);
  else byType.delete("none");
  const types = [...byType.entries()]
    .map(([type, n]) => ({ type, commits: n, share: commits === 0 ? 0 : n / commits }))
    .sort(
      (a, b) =>
        Number(a.type === "none") - Number(b.type === "none") ||
        b.commits - a.commits ||
        (a.type < b.type ? -1 : a.type > b.type ? 1 : 0),
    );
  const conventional = types.reduce((sum, t) => sum + (t.type === "none" ? 0 : t.commits), 0);
  return {
    commits,
    merges,
    types,
    conventionalShare: commits === 0 ? 0 : conventional / commits,
    sizes: sizeBins(file, scope, (row) => row.commitSizes),
    subjectLengths,
  };
}
