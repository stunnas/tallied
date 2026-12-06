// The Rhythm card's trophies, read from commit hours and weekdays (each waiting for a time zone) and session lengths
// (whose minutes don't depend on one).

import { COMMITS_FROM, countIn, type Definition, earnedIf, ladder, MIN_SAMPLE, sum } from "./year.ts";

export const RHYTHM_TROPHIES: readonly Definition[] = [
  {
    id: "night-owl",
    name: "Night Owl",
    about: "Commits from midnight to 5 am",
    card: "rhythm",
    needs: ["timezone"],
    // Commits from 0:00 to 4:59.
    levels: ladder(5, 10, 25, 50, 100),
    measure: (year) => sum(year.patterns.byHour.slice(0, 5)),
  },
  {
    id: "early-bird",
    name: "Early Bird",
    about: "Commits from 5 to 8 am",
    card: "rhythm",
    needs: ["timezone"],
    // Commits from 5:00 to 7:59.
    levels: ladder(5, 10, 25, 50, 100),
    measure: (year) => sum(year.patterns.byHour.slice(5, 8)),
  },
  {
    id: "nine-to-five",
    name: "Nine to Five",
    about: "80% of commits 9 to 5, weekdays",
    detail: "80% or more of commits on weekdays, 9 am to 5 pm",
    from: COMMITS_FROM,
    card: "rhythm",
    needs: ["timezone"],
    // 80% of commits Monday to Friday, from 9:00 to 16:59, from 10 commits or more.
    measure: (year) => {
      const commits = sum(year.patterns.byHour);
      if (commits < MIN_SAMPLE) return undefined;
      const office = sum(year.patterns.byWeekdayHour.slice(0, 5).map((hours) => sum(hours.slice(9, 17))));
      return earnedIf(office >= 0.8 * commits);
    },
  },
  {
    id: "deep-work",
    name: "Deep Work",
    about: "Coding sessions over two hours",
    card: "rhythm",
    // Sessions over two hours.
    levels: ladder(3, 5, 10, 25, 50),
    measure: (year) => countIn(year.sessions.lengths, (bin) => bin.from > 120),
  },
  {
    id: "quick-fix",
    name: "Quick Fix",
    about: "Coding sessions under 30 minutes",
    card: "rhythm",
    // Sessions under 30 minutes, a lone commit's included.
    levels: ladder(5, 10, 25, 50, 100),
    measure: (year) => countIn(year.sessions.lengths, (bin) => bin.to !== undefined && bin.to < 30),
  },
  {
    id: "every-day-of-the-week",
    name: "Every Day of the Week",
    about: "All 7 days over 10% of commits",
    detail: "Every day of the week over 10% of commits",
    from: COMMITS_FROM,
    card: "rhythm",
    needs: ["timezone"],
    // Each day of the week, Monday to Sunday, over 10% of commits, from 10 commits or more.
    measure: (year) => {
      const commits = sum(year.patterns.byWeekday);
      if (commits < MIN_SAMPLE) return undefined;
      return earnedIf(year.patterns.byWeekday.every((n) => n > 0.1 * commits));
    },
  },
];
