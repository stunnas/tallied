// What the Activity card shows, worked out from the data file over the past year (the 365 days ending on the day the
// file was made, as every card counts it): streaks, active days, and each week as a tally of its active days.
//
// - streak: the current streak, active days in a row up to the file's day, as the profile card counts it (it may
//   reach back before the year). longest: the longest streak inside the year.
// - weeks: every week (Monday to Sunday) the year touches, oldest first, each with its Monday and how many of its days
//   in the year had activity; the last is the current week. A week at either end counts only its days in the year.
// - activeDays: days in the year with activity. Over all groups, a day with contributions elsewhere (work in private
//   repos no source reads, by UTC day) counts as active too, in the streaks, the weeks and activeDays; each week also
//   says how many of its days were active only elsewhere (elsewhereDays). A scoped card leaves them out.
// - timezone: the IANA zone days count in, or undefined while tallied.yml sets none and days count in UTC.
//
// With a scope (cards/scope.ts), every figure counts only that group or repo, and `scope` names it.

import { addDays, weekdayOf } from "../dates/day.ts";
import { isActive, rowsIn } from "../metrics/scope.ts";
import { streaks } from "../metrics/time-and-style.ts";
import type { DataFile } from "../schema/data-file.ts";
import { type CardScope, type ScopeLabel, scopeLabel, scopeTarget } from "./scope.ts";
import { elsewhereIn, pastYear } from "./year.ts";

export interface ActivityFigures {
  readonly streak: number;
  readonly longest: number;
  readonly activeDays: number;
  /** Each week's active days, and how many of them were active only elsewhere. */
  readonly weeks: readonly { readonly monday: string; readonly activeDays: number; readonly elsewhereDays: number }[];
  readonly timezone: string | undefined;
  /** The group or repo the card counts, or undefined for all groups together. */
  readonly scope?: ScopeLabel | undefined;
}

export function activityFigures(file: DataFile, scope?: CardScope): ActivityFigures {
  const { from, to } = pastYear(file);
  const target = scopeTarget(scope);
  const read = new Set(
    rowsIn(file, { from, to, ...target })
      .filter(isActive)
      .map((row) => row.date),
  );
  const elsewhere = elsewhereIn(file, { from, to }, scope !== undefined).days;
  const active = new Set([...read, ...elsewhere]);
  const weeks: { monday: string; activeDays: number; elsewhereDays: number }[] = [];
  for (let monday = addDays(from, -weekdayOf(from)); monday <= to; monday = addDays(monday, 7)) {
    let days = 0;
    let only = 0;
    for (let n = 0; n < 7; n++) {
      const day = addDays(monday, n);
      if (day < from || day > to || !active.has(day)) continue;
      days += 1;
      if (!read.has(day)) only += 1;
    }
    weeks.push({ monday, activeDays: days, elsewhereDays: only });
  }
  return {
    streak: streaks(file, { to, ...target }, elsewhere).current,
    longest: streaks(file, { from, to, ...target }, elsewhere).longest,
    activeDays: active.size,
    weeks,
    timezone: file.timezoneSet ? file.timezone : undefined,
    scope: scopeLabel(file, scope),
  };
}
