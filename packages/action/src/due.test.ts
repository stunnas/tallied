import { describe, expect, test } from "bun:test";
import { isDue } from "./due.ts";

const UTC6 = { hour: 6, timezone: "UTC" };
const at = (iso: string) => new Date(iso);

describe("isDue", () => {
  test("a run started any way but the schedule is always due", () => {
    for (const eventName of ["workflow_dispatch", "push", ""])
      expect(
        isDue({ eventName, now: at("2026-12-15T03:00:00Z"), schedule: UTC6, lastPublished: "2026-12-15T02:00:00Z" })
          .due,
      ).toBe(true);
  });

  test("due once the hour has come since the last publish, and not again until the next day's", () => {
    const run = (now: string, lastPublished: string) =>
      isDue({ eventName: "schedule", now: at(now), schedule: UTC6, lastPublished }).due;
    // The day's 06:00 hasn't come yet, and yesterday's was published.
    expect(run("2026-12-15T05:17:00Z", "2026-12-14T06:20:00Z")).toBe(false);
    // It has, and the last publish was before it.
    expect(run("2026-12-15T06:17:00Z", "2026-12-14T06:20:00Z")).toBe(true);
    // Published at 06:20: the wakes after it that day aren't due.
    expect(run("2026-12-15T07:17:00Z", "2026-12-15T06:20:00Z")).toBe(false);
    expect(run("2026-12-15T23:17:00Z", "2026-12-15T06:20:00Z")).toBe(false);
  });

  test("a dropped or late wake is caught up by the next one", () => {
    // The 06:17 wake never ran: the 07:17 one publishes.
    expect(
      isDue({
        eventName: "schedule",
        now: at("2026-12-15T07:17:00Z"),
        schedule: UTC6,
        lastPublished: "2026-12-14T06:20:00Z",
      }).due,
    ).toBe(true);
  });

  test("in the config's time zone", () => {
    const ny = { hour: 6, timezone: "America/New_York" };
    const run = (now: string) =>
      isDue({ eventName: "schedule", now: at(now), schedule: ny, lastPublished: "2026-12-14T11:20:00Z" }).due;
    expect(run("2026-12-15T10:17:00Z")).toBe(false);
    expect(run("2026-12-15T11:17:00Z")).toBe(true);
  });

  test("changing the hour never leaves more than a day between publishes", () => {
    // Published at 06:20; the hour then moves to 05:00 (the next comes at 05:00 tomorrow, under a day on) or to 22:00
    // (tonight's).
    const run = (hour: number, now: string) =>
      isDue({
        eventName: "schedule",
        now: at(now),
        schedule: { hour, timezone: "UTC" },
        lastPublished: "2026-12-15T06:20:00Z",
      }).due;
    expect(run(5, "2026-12-16T04:17:00Z")).toBe(false);
    expect(run(5, "2026-12-16T05:17:00Z")).toBe(true);
    expect(run(22, "2026-12-15T21:17:00Z")).toBe(false);
    expect(run(22, "2026-12-15T22:17:00Z")).toBe(true);
  });

  test("nothing to go by: due, so the read job publishes or says why", () => {
    const now = at("2026-12-15T03:00:00Z");
    expect(isDue({ eventName: "schedule", now, schedule: UTC6, lastPublished: undefined }).due).toBe(true);
    expect(isDue({ eventName: "schedule", now, schedule: UTC6, lastPublished: "not a date" }).due).toBe(true);
    expect(isDue({ eventName: "schedule", now, schedule: undefined, lastPublished: "2026-12-15T02:00:00Z" }).due).toBe(
      true,
    );
  });

  test("not due says when it last published and when the hour came", () => {
    expect(
      isDue({
        eventName: "schedule",
        now: at("2026-12-15T09:17:00Z"),
        schedule: UTC6,
        lastPublished: "2026-12-15T06:20:00Z",
      }),
    ).toEqual({
      due: false,
      why: "the site published at 2026-12-15T06:20:00Z, after 06:00 UTC came at 2026-12-15T06:00:00.000Z",
    });
  });
});
