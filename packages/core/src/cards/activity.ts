// What the Activity card shows, worked out from the data file over the past year (the 365 days ending on the day the
// file was made, as every card counts it): streaks, active days, and each week as a tally of its active days.
//
// - streak: the current streak, active days in a row up to the file's day, as the profile card counts it (it may
//   reach back before the year). longest: the longest streak inside the year.
// - weeks: every week (Monday to Sunday) the year touches, oldest first, each with its Monday and how many of its days
//   in the year had activity; the last is the current week. A week at either end counts only its days in the year.
// - activeDays: days in the year with activity.
// - timezone: the IANA zone days count in, or undefined while tallied.yml sets none and days count in UTC.

import { addDays, generatedDay, weekdayOf } from "../dates/day.ts";
import { isActive, rowsIn } from "../metrics/scope.ts";
import { CALENDAR_DAYS, streaks } from "../metrics/time-and-style.ts";
import type { DataFile } from "../schema/data-file.ts";

export interface ActivityFigures {
  readonly streak: number;
  readonly longest: number;
  readonly activeDays: number;
  readonly weeks: readonly { readonly monday: string; readonly activeDays: number }[];
  readonly timezone: string | undefined;
}

export function activityFigures(file: DataFile): ActivityFigures {
  const to = generatedDay(file);
  const from = addDays(to, -(CALENDAR_DAYS - 1));
  const active = new Set(
    rowsIn(file, { from, to })
      .filter(isActive)
      .map((row) => row.date),
  );
  const weeks: { monday: string; activeDays: number }[] = [];
  for (let monday = addDays(from, -weekdayOf(from)); monday <= to; monday = addDays(monday, 7)) {
    let days = 0;
    for (let n = 0; n < 7; n++) if (active.has(addDays(monday, n))) days += 1;
    weeks.push({ monday, activeDays: days });
  }
  return {
    streak: streaks(file, { to }).current,
    longest: streaks(file, { from, to }).longest,
    activeDays: active.size,
    weeks,
    timezone: file.timezoneSet ? file.timezone : undefined,
  };
}
