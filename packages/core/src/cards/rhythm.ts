// What the Rhythm card shows, worked out from the data file over the past year (the 365 days ending on the day the
// file was made, as every card counts it): when commits happen, by hour and by weekday, and coding sessions.
//
// - byHour: commits by hour of day, 24 entries from midnight; byWeekday: by weekday, 7 entries from Monday; both in
//   the file's time zone. busiestHour and busiestWeekday: each one's largest entry (the earliest on a tie), undefined
//   with no commits.
// - sessions: coding sessions, a run of commits with no gap of more than SESSION_GAP_MINUTES (commits/commit-style.ts); averageMinutes: their
//   total minutes over their count, 0 with none. sessionGapMinutes: that gap.
// - timezone: the IANA zone hours count in, or undefined while tallied.yml sets none and they count in UTC.
//
// With a scope (cards/scope.ts), every figure counts only that group or repo, and `scope` names it.

import { SESSION_GAP_MINUTES } from "../commits/commit-style.ts";
import { sessions, timePatterns } from "../metrics/time-and-style.ts";
import type { DataFile } from "../schema/data-file.ts";
import { type CardScope, type ScopeLabel, scopedYear, scopeLabel } from "./scope.ts";

export interface RhythmFigures {
  readonly byHour: readonly number[];
  readonly byWeekday: readonly number[];
  readonly busiestHour: number | undefined;
  readonly busiestWeekday: number | undefined;
  readonly sessions: number;
  readonly averageMinutes: number;
  readonly sessionGapMinutes: number;
  readonly timezone: string | undefined;
  /** The group or repo the card counts, or undefined for all groups together. */
  readonly scope?: ScopeLabel | undefined;
}

/** The index of the largest entry, the earliest on a tie; undefined when every entry is 0. */
function busiest(counts: readonly number[]): number | undefined {
  let best: number | undefined;
  counts.forEach((n, i) => {
    if (n > 0 && (best === undefined || n > (counts[best] ?? 0))) best = i;
  });
  return best;
}

export function rhythmFigures(file: DataFile, scope?: CardScope): RhythmFigures {
  const year = scopedYear(file, scope);
  const { byHour, byWeekday } = timePatterns(file, year);
  const { sessions: count, averageMinutes } = sessions(file, year);
  return {
    byHour,
    byWeekday,
    busiestHour: busiest(byHour),
    busiestWeekday: busiest(byWeekday),
    sessions: count,
    averageMinutes,
    sessionGapMinutes: SESSION_GAP_MINUTES,
    timezone: file.timezoneSet ? file.timezone : undefined,
    scope: scopeLabel(file, scope),
  };
}
