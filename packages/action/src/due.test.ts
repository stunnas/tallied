import { describe, expect, test } from "bun:test";
import { CATCH_UP_MS } from "@tallied/core";
import { isDue } from "./due.ts";

const UTC6 = { hour: 6, timezone: "UTC" };
const at = (iso: string) => new Date(iso);
/** Whether a scheduled wake at `now` is due, with the hour at 06:00 UTC unless given. */
const run = (
  now: string,
  lastPublished: string | undefined,
  schedule: { hour: number; timezone: string } | undefined = UTC6,
) => isDue({ eventName: "schedule", now: at(now), schedule, lastPublished }).due;

describe("isDue", () => {
  test("a run started any way but the schedule is always due", () => {
    for (const eventName of ["workflow_dispatch", "push", ""])
      expect(
        isDue({ eventName, now: at("2026-12-15T03:00:00Z"), schedule: UTC6, lastPublished: "2026-12-15T02:00:00Z" })
          .due,
      ).toBe(true);
  });

  test("due once the hour has come since the last publish, and not again until the next day's", () => {
    // The day's 06:00 hasn't come yet, and yesterday's was published.
    expect(run("2026-12-15T05:17:00Z", "2026-12-14T06:20:00Z")).toBe(false);
    // It has, and the last publish was before it.
    expect(run("2026-12-15T06:17:00Z", "2026-12-14T06:20:00Z")).toBe(true);
    // Published at 06:20: the wakes after it that day aren't due.
    expect(run("2026-12-15T07:17:00Z", "2026-12-15T06:20:00Z")).toBe(false);
    expect(run("2026-12-15T23:17:00Z", "2026-12-15T06:20:00Z")).toBe(false);
  });

  test("a publish exactly at the hour counts as after it; a millisecond before doesn't", () => {
    expect(run("2026-12-15T06:17:00Z", "2026-12-15T06:00:00.000Z")).toBe(false);
    expect(run("2026-12-15T06:17:00Z", "2026-12-15T05:59:59.999Z")).toBe(true);
  });

  test("late or dropped wakes are caught up for three hours after the hour, then wait for the next day", () => {
    expect(CATCH_UP_MS).toBe(3 * 3_600_000);
    expect(run("2026-12-15T07:17:00Z", "2026-12-14T06:20:00Z")).toBe(true);
    expect(run("2026-12-15T08:17:00Z", "2026-12-14T06:20:00Z")).toBe(true);
    expect(run("2026-12-15T08:59:59Z", "2026-12-14T06:20:00Z")).toBe(true);
    // A run that keeps failing (nothing published since) is tried on those wakes only, not every hour.
    expect(run("2026-12-15T09:00:00Z", "2026-12-14T06:20:00Z")).toBe(false);
    expect(run("2026-12-15T23:17:00Z", "2026-12-14T06:20:00Z")).toBe(false);
    expect(run("2026-12-16T06:17:00Z", "2026-12-14T06:20:00Z")).toBe(true);
  });

  test("in the config's time zone", () => {
    const ny = { hour: 6, timezone: "America/New_York" };
    expect(run("2026-12-15T10:17:00Z", "2026-12-14T11:20:00Z", ny)).toBe(false);
    expect(run("2026-12-15T11:17:00Z", "2026-12-14T11:20:00Z", ny)).toBe(true);
  });

  test("a new hour still to come today publishes today; one already past starts tomorrow", () => {
    // Hour 20 UTC published at 20:20 on the 14th; moved to 16:00 on the 15th after 19:00, its window is past: the next
    // publish is the 16th at 16:17, about 44 hours on, which a run started by hand closes.
    const moved = (now: string) => run(now, "2026-12-14T20:20:00Z", { hour: 16, timezone: "UTC" });
    expect(moved("2026-12-15T20:17:00Z")).toBe(false);
    expect(moved("2026-12-16T15:17:00Z")).toBe(false);
    expect(moved("2026-12-16T16:17:00Z")).toBe(true);
    // A time zone changes the same way: 06:00 Tokyo (21:00 UTC) published on the 14th; moved to New York (11:00 UTC)
    // at 15:00 on the 15th, its window is past, so the next publish is the 16th.
    const zone = (now: string) => run(now, "2026-12-14T21:20:00Z", { hour: 6, timezone: "America/New_York" });
    expect(zone("2026-12-15T15:17:00Z")).toBe(false);
    expect(zone("2026-12-16T11:17:00Z")).toBe(true);
    // Passed less than three hours ago, it publishes today.
    expect(moved("2026-12-15T18:17:00Z")).toBe(true);
    // Published at 06:20; the hour then moves to 05:00 (tomorrow's comes under a day on) or to 22:00 (tonight's).
    const after = (hour: number, now: string) => run(now, "2026-12-15T06:20:00Z", { hour, timezone: "UTC" });
    expect(after(5, "2026-12-16T04:17:00Z")).toBe(false);
    expect(after(5, "2026-12-16T05:17:00Z")).toBe(true);
    expect(after(22, "2026-12-15T21:17:00Z")).toBe(false);
    expect(after(22, "2026-12-15T22:17:00Z")).toBe(true);
  });

  test("nothing published, or a file dated in the future: due in the window after the hour, then not", () => {
    for (const lastPublished of [undefined, "not a date", "2099-01-01T00:00:00Z"]) {
      expect(run("2026-12-15T06:17:00Z", lastPublished)).toBe(true);
      expect(run("2026-12-15T10:17:00Z", lastPublished)).toBe(false);
    }
    // Up to an hour ahead is clock drift: it counts as published.
    expect(run("2026-12-15T07:17:00Z", "2026-12-15T08:00:00Z")).toBe(false);
    expect(
      isDue({
        eventName: "schedule",
        now: at("2026-12-15T06:17:00Z"),
        schedule: UTC6,
        lastPublished: "2099-01-01T00:00:00Z",
      }).why,
    ).toBe("06:00 UTC came at 2026-12-15T06:00:00.000Z, and the site's tallied.json is dated in the future");
  });

  test("a tallied.yml it can't use goes by the default hour in UTC, and the reason is given", () => {
    const refused = (now: string) =>
      isDue({
        eventName: "schedule",
        now: at(now),
        schedule: undefined,
        lastPublished: "2026-12-14T06:20:00Z",
        problem: "tallied.yml has problems the run would refuse, first at /schedule/hour",
      });
    expect(refused("2026-12-15T06:17:00Z")).toEqual({
      due: true,
      why: "06:00 UTC came at 2026-12-15T06:00:00.000Z, and tallied.yml has problems the run would refuse, first at /schedule/hour",
    });
    expect(refused("2026-12-15T12:17:00Z")).toEqual({
      due: false,
      why: "06:00 UTC came at 2026-12-15T06:00:00.000Z, over 3 hours ago, so the next wake after it tomorrow publishes (tallied.yml has problems the run would refuse, first at /schedule/hour)",
    });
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
