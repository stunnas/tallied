import { describe, expect, test } from "bun:test";
import type { DataFile } from "../schema/data-file.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import {
  addDays,
  dayFormatter,
  filledMonths,
  generatedDay,
  hourFormatter,
  hourLabel,
  lastScheduled,
  monthsBetween,
  requireDate,
  weekdayOf,
} from "./day.ts";

function dataFile(extra: Partial<DataFile> = {}): DataFile {
  return {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: "2026-03-10T12:00:00Z",
    timezone: "UTC",
    timezoneSet: false,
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
    days: [],
    repoDays: [],
    ...extra,
  };
}

describe("dayFormatter", () => {
  test.each([
    ["2026-03-01T23:30:00-08:00", "UTC", "2026-03-02"],
    ["2026-03-01T23:30:00-08:00", "America/Los_Angeles", "2026-03-01"],
    ["2026-12-31T15:00:00Z", "Asia/Tokyo", "2027-01-01"],
  ])("puts %p in %p on %p", (instant, timezone, day) => {
    expect(dayFormatter(timezone)(instant)).toBe(day);
  });

  test("gives undefined for a date that won't parse", () => {
    expect(dayFormatter("UTC")("not a date")).toBeUndefined();
  });
});

describe("hourFormatter", () => {
  test("gives the hour in the zone, midnight as 0, and undefined for a date that won't parse", () => {
    expect(hourFormatter("Asia/Tokyo")("2026-03-01T15:30:00Z")).toBe(0);
    expect(hourFormatter("America/Los_Angeles")("2026-03-02T07:59:00Z")).toBe(23);
    expect(hourFormatter("UTC")("not a date")).toBeUndefined();
  });
});

describe("generatedDay", () => {
  test("gives the day the file was made in its own time zone", () => {
    expect(generatedDay(dataFile())).toBe("2026-03-10");
    expect(generatedDay(dataFile({ timezone: "Asia/Tokyo", generatedAt: "2026-03-09T20:00:00Z" }))).toBe("2026-03-10");
    expect(generatedDay(dataFile({ timezone: "America/Los_Angeles", generatedAt: "2026-03-10T05:00:00Z" }))).toBe(
      "2026-03-09",
    );
    // Daylight saving starts in Los Angeles on 8 March 2026: 07:30Z is 00:30 on the 10th under PDT (23:30 the day
    // before under PST), so a wrong offset gives the 9th.
    expect(generatedDay(dataFile({ timezone: "America/Los_Angeles", generatedAt: "2026-03-10T07:30:00Z" }))).toBe(
      "2026-03-10",
    );
  });

  test("throws for a generatedAt that isn't a date, which only a file the reader refused could hold", () => {
    expect(() => generatedDay(dataFile({ generatedAt: "not a date" }))).toThrow("generatedAt isn't a date");
  });
});

describe("addDays", () => {
  test("moves forward and back across months, years and a leap day", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(addDays("2027-03-01", 365)).toBe("2028-02-29");
  });
});

describe("weekdayOf", () => {
  test("numbers the days from Monday 0 to Sunday 6", () => {
    expect(["2026-03-02", "2026-03-04", "2026-03-08"].map(weekdayOf)).toEqual([0, 2, 6]);
  });
});

describe("requireDate", () => {
  test.each(["2026-02-30", "2026-3-1", "2026-03-10x", "2026-03-01T00:00", "zzzz", ""])("refuses %p", (date) => {
    expect(() => requireDate(date, "the day")).toThrow("the day must be a real date as YYYY-MM-DD");
  });

  test("accepts a real date, a leap day included", () => {
    expect(() => requireDate("2028-02-29", "the day")).not.toThrow();
  });
});

describe("monthsBetween and filledMonths", () => {
  test("list every month from the first to the last, across a year end, and fill the gaps", () => {
    expect(monthsBetween("2026-03", "2026-03")).toEqual(["2026-03"]);
    expect(monthsBetween("2025-11", "2026-02")).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
    expect(
      filledMonths(
        new Map([
          ["2026-02", 3],
          ["2025-12", 1],
        ]),
        () => 0,
      ),
    ).toEqual([
      { month: "2025-12", value: 1 },
      { month: "2026-01", value: 0 },
      { month: "2026-02", value: 3 },
    ]);
    expect(filledMonths(new Map(), () => 0)).toEqual([]);
  });
});

describe("lastScheduled", () => {
  const at = (iso: string) => new Date(iso);
  const last = (now: string, hour: number, zone: string) => lastScheduled(at(now), hour, zone).toISOString();

  test("today's hour once it has come, else yesterday's", () => {
    expect(last("2026-12-15T06:00:00Z", 6, "UTC")).toBe("2026-12-15T06:00:00.000Z");
    expect(last("2026-12-15T06:59:59Z", 6, "UTC")).toBe("2026-12-15T06:00:00.000Z");
    expect(last("2026-12-15T05:59:59Z", 6, "UTC")).toBe("2026-12-14T06:00:00.000Z");
    expect(last("2026-12-15T23:10:00Z", 0, "UTC")).toBe("2026-12-15T00:00:00.000Z");
  });

  test("in the config's zone, whole-hour, half-hour and three-quarter offsets alike", () => {
    // 06:00 in New York (UTC-5 in December) is 11:00 UTC.
    expect(last("2026-12-15T12:00:00Z", 6, "America/New_York")).toBe("2026-12-15T11:00:00.000Z");
    expect(last("2026-12-15T10:59:00Z", 6, "America/New_York")).toBe("2026-12-14T11:00:00.000Z");
    // 06:00 in Tokyo (UTC+9) is 21:00 UTC the day before.
    expect(last("2026-12-15T06:00:00Z", 6, "Asia/Tokyo")).toBe("2026-12-14T21:00:00.000Z");
    // India is UTC+5:30, Nepal UTC+5:45.
    expect(last("2026-12-15T02:00:00Z", 6, "Asia/Kolkata")).toBe("2026-12-15T00:30:00.000Z");
    expect(last("2026-12-15T02:00:00Z", 6, "Asia/Kathmandu")).toBe("2026-12-15T00:15:00.000Z");
  });

  test("a day whose clock skips the hour still has one, at the first hour after it", () => {
    // New York springs forward at 02:00 on 2027-03-14: 02:00 to 02:59 doesn't happen; 03:00 EDT is 07:00 UTC.
    expect(last("2027-03-14T08:00:00Z", 2, "America/New_York")).toBe("2027-03-14T07:00:00.000Z");
  });

  test("the last hour of the day, and a day whose clock skips midnight", () => {
    expect(last("2026-12-15T23:30:00Z", 23, "UTC")).toBe("2026-12-15T23:00:00.000Z");
    expect(last("2026-12-15T22:59:00Z", 23, "UTC")).toBe("2026-12-14T23:00:00.000Z");
    // Santiago springs forward at midnight on 2026-09-06: the day starts at 01:00, 04:00 UTC.
    expect(last("2026-09-06T06:00:00Z", 0, "America/Santiago")).toBe("2026-09-06T04:00:00.000Z");
  });

  test("hourLabel writes an hour as a time", () => {
    expect([hourLabel(0), hourLabel(6), hourLabel(23)]).toEqual(["00:00", "06:00", "23:00"]);
  });

  test("a day whose clock repeats the hour has one, the first time", () => {
    // New York falls back at 02:00 EDT on 2026-11-01: 01:00 happens at 05:00 UTC and again at 06:00 UTC.
    expect(last("2026-11-01T06:30:00Z", 1, "America/New_York")).toBe("2026-11-01T05:00:00.000Z");
  });
});
