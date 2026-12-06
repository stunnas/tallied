// The Activity card's trophies, read from the days with any activity. Each waits for a time zone, since days count in
// UTC until one is set.

import { addDays, weekdayOf } from "../dates/day.ts";
import { isActive, rowsIn } from "../metrics/scope.ts";
import { type Definition, earnedIf, ladder, type Year } from "./year.ts";

const mondayOf = (date: string) => addDays(date, -weekdayOf(date));

/** The first day of the month `months` before `date`'s. */
function monthStart(date: string, months: number): string {
  let month = `${date.slice(0, 7)}-01`;
  for (let n = 0; n < months; n++) month = `${addDays(month, -1).slice(0, 7)}-01`;
  return month;
}

/** Full Tally's first four levels, in weeks; its fifth is every week the year touches. */
const FULL_TALLY = [10, 20, 30, 40] as const;

export const ACTIVITY_TROPHIES: readonly Definition[] = [
  {
    id: "full-tally",
    name: "Full Tally",
    about: "Weeks with activity",
    // The top level is every week the year touches, 52 or 53.
    levelsShown: [...FULL_TALLY, "all"],
    card: "activity",
    needs: ["timezone"],
    // Weeks (Monday to Sunday) with activity; the top level is every week the year touches.
    levels: (year) => {
      let weeks = 0;
      for (let monday = mondayOf(year.from); monday <= year.to; monday = addDays(monday, 7)) weeks += 1;
      return [...FULL_TALLY, weeks];
    },
    measure: (year) => new Set([...year.active].map(mondayOf)).size,
  },
  {
    id: "every-month",
    name: "Every Month",
    about: "Activity in each of 12 months",
    detail: "Activity in each of the last twelve whole months",
    span: "the twelve whole months before the current one",
    card: "activity",
    needs: ["timezone"],
    // Activity in each of the twelve whole calendar months before the current one, so a month only just begun can't
    // take it away. The oldest can start up to a month (at most 32 days) before the year, and is read in full.
    measure: (year) => {
      const first = monthStart(year.to, 12);
      const months = new Set(
        rowsIn(year.file, { from: first, to: year.to })
          .filter(isActive)
          .map((row) => row.date.slice(0, 7)),
      );
      return earnedIf(
        Array.from({ length: 12 }, (_, n) => monthStart(year.to, n + 1).slice(0, 7)).every((m) => months.has(m)),
      );
    },
  },
  {
    id: "long-gate",
    name: "Long Gate",
    about: "Days in a row with activity",
    card: "activity",
    needs: ["timezone"],
    // The longest run of active days in the year.
    levels: ladder(7, 14, 30, 60, 100),
    measure: (year) => year.streaks.longest,
  },
  {
    id: "steady",
    name: "Steady",
    about: "Days with activity in the year",
    card: "activity",
    needs: ["timezone"],
    levels: ladder(25, 50, 100, 150, 200),
    measure: (year) => year.active.size,
  },
  {
    id: "comeback",
    name: "Comeback",
    about: "Back after 30 or more quiet days",
    detail: "Active again after 30 or more days with none",
    card: "activity",
    needs: ["timezone"],
    // Active again after 30 or more days with no activity, with activity before them in the year.
    measure: (year) => {
      const days = [...year.active].sort();
      return earnedIf(days.some((day, i) => i > 0 && addDays(days[i - 1] ?? day, 31) <= day));
    },
  },
  {
    id: "weekends-off",
    name: "Weekends Off",
    about: "Weekends off after an active week",
    detail: "Whole weekends off after a week with activity",
    card: "activity",
    needs: ["timezone"],
    // Whole weekends in the year, Saturday and Sunday, with no activity on either day, after a week with activity
    // Monday to Friday: time off, not time away.
    levels: ladder(5, 10, 20, 30, 40),
    measure: (year: Year) => {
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
];
