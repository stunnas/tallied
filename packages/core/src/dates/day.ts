// Calendar dates: the day and hour an instant falls on in a time zone, for the collector, and the date arithmetic the
// metrics share. Dates are YYYY-MM-DD calendar days already in the file's time zone, so the arithmetic runs in UTC,
// where every day is 24 hours and the machine's own zone can't change a result.

import type { DataFile } from "../schema/data-file.ts";
import { ISO_DATE_PATTERN } from "../schema/fields.ts";
import { isCalendarDate } from "../schema/rules.ts";

const ISO_DATE = new RegExp(ISO_DATE_PATTERN);

/** A function giving the calendar day, as YYYY-MM-DD, that an instant falls on in a time zone. */
export function dayFormatter(timezone: string): (isoDate: string) => string | undefined {
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return (isoDate) => {
    const instant = new Date(isoDate);
    if (Number.isNaN(instant.getTime())) return undefined;
    const parts = format.formatToParts(instant);
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")}`;
  };
}

/** A function giving the hour, 0 to 23, that an instant falls on in a time zone. */
export function hourFormatter(timezone: string): (isoDate: string) => number | undefined {
  const format = new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "2-digit", hourCycle: "h23" });
  return (isoDate) => {
    const instant = new Date(isoDate);
    if (Number.isNaN(instant.getTime())) return undefined;
    const hour = Number(format.formatToParts(instant).find((p) => p.type === "hour")?.value);
    return Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : undefined;
  };
}

/** The day the file was generated, in its own time zone: the "today" that streaks and the calendar count to by default. */
export function generatedDay(file: DataFile): string {
  const day = dayFormatter(file.timezone)(file.generatedAt);
  if (day === undefined) throw new Error("the data file's generatedAt isn't a date");
  return day;
}

/** The date `days` days after a YYYY-MM-DD date (before, when negative). */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Monday 0 to Sunday 6, for a YYYY-MM-DD date. */
export function weekdayOf(date: string): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/** Throws unless `date` is a real YYYY-MM-DD date; `what` names it in the message. */
export function requireDate(date: string, what: string): void {
  if (!ISO_DATE.test(date) || !isCalendarDate(date)) {
    throw new Error(`${what} must be a real date as YYYY-MM-DD`);
  }
}

/** Every month from `first` to `last`, both YYYY-MM, in order. */
export function monthsBetween(first: string, last: string): string[] {
  const months: string[] = [];
  let [year, month] = first.split("-").map(Number) as [number, number];
  for (;;) {
    const current = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
    months.push(current);
    if (current >= last) return months;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
}

/** Each month from the first to the last in `byMonth`, in order, with `empty()` for a month it doesn't have. */
export function filledMonths<T>(byMonth: ReadonlyMap<string, T>, empty: () => T): { month: string; value: T }[] {
  const months = [...byMonth.keys()].sort();
  const [first, last] = [months[0], months.at(-1)];
  if (first === undefined || last === undefined) return [];
  return monthsBetween(first, last).map((month) => ({ month, value: byMonth.get(month) ?? empty() }));
}

/**
 * How long after the scheduled hour an hourly wake may still publish: three wakes, for one GitHub starts late or skips.
 * Past it, the next publish waits for the next day's hour (the Action's due.ts, and Help's "Next" line).
 */
export const CATCH_UP_MS = 3 * 3_600_000;

/** The step the scheduled moment is looked for in: every zone's offset is a whole number of quarter hours. */
const QUARTER_HOUR_MS = 15 * 60_000;

/**
 * The latest moment, at or before `now`, a schedule at `hour` (0 to 23, in `timezone`) came due: the first quarter hour
 * of a local day whose hour is `hour` or later. On a day that skips that hour (a clock change), the first one after it
 * counts, so no day goes without one. Looked for over the last two days, which always hold one.
 */
export function lastScheduled(now: Date, hour: number, timezone: string): Date {
  const dayOf = dayFormatter(timezone);
  const hourOf = hourFormatter(timezone);
  let at = Math.floor(now.getTime() / QUARTER_HOUR_MS) * QUARTER_HOUR_MS;
  for (let steps = 0; steps < 2 * 24 * 4 + 8; steps++, at -= QUARTER_HOUR_MS) {
    const here = new Date(at).toISOString();
    const before = new Date(at - QUARTER_HOUR_MS).toISOString();
    const reached = (hourOf(here) ?? -1) >= hour;
    const newly = (hourOf(before) ?? -1) < hour || dayOf(before) !== dayOf(here);
    if (reached && newly) return new Date(at);
  }
  throw new Error(`no ${hour}:00 in ${timezone} in the last two days`);
}

/** An hour of the day as a time: 6 reads "06:00". */
export function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}
