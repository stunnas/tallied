// The `due` command's rule: whether a scheduled run should publish now. The workflow wakes every hour, and tallied.yml's
// schedule.hour (in its timezone) says when in the day to publish; a run is due once that hour has come since the site
// last published, so a wake GitHub starts late or drops is caught up by the next one. The hour comes round within a
// day of any publish, so changing it never leaves a gap the freshness alarm (36 hours) would report. A run started any
// other way (by hand, to approve) is always due, and so is one with nothing published yet,
// a published file that can't be read, or a tallied.yml the run would refuse: the read job then says why.

import { lastScheduled } from "@tallied/core";

export interface DueInput {
  readonly eventName: string;
  readonly now: Date;
  /** The config's hour and time zone, or undefined when tallied.yml can't be read or is refused. */
  readonly schedule: { readonly hour: number; readonly timezone: string } | undefined;
  /** When the site last published (its tallied.json's generatedAt), or undefined when there's none to read. */
  readonly lastPublished: string | undefined;
}

export type Due = { readonly due: true; readonly why: string } | { readonly due: false; readonly why: string };

const hhmm = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

export function isDue(input: DueInput): Due {
  if (input.eventName !== "schedule") return { due: true, why: "it wasn't started by the schedule" };
  if (input.schedule === undefined) return { due: true, why: "tallied.yml's schedule couldn't be read" };
  const published = input.lastPublished === undefined ? Number.NaN : Date.parse(input.lastPublished);
  if (!Number.isFinite(published)) return { due: true, why: "the site has no publish to go by" };
  const { hour, timezone } = input.schedule;
  const scheduled = lastScheduled(input.now, hour, timezone);
  if (scheduled.getTime() > published)
    return { due: true, why: `${hhmm(hour)} ${timezone} has come since the site last published` };
  return {
    due: false,
    why: `the site published at ${input.lastPublished}, after ${hhmm(hour)} ${timezone} came at ${scheduled.toISOString()}`,
  };
}
