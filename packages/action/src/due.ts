// The `due` command's rule: whether a scheduled run should publish now. A workflow that wakes every hour publishes
// once a day, from tallied.yml's schedule.hour in its timezone: a wake is due when that hour has come since the site
// last published, and came within CATCH_UP_MS, so a wake GitHub starts late or drops is caught up by the next ones.
// Past that, wakes wait for the next day's hour, so a run that keeps failing (an expired token, a tallied.yml the run
// refuses, a site it can't read) is tried a few times a day, not every hour. Two things can leave more than 36 hours
// between publishes, which the freshness alarm can report: GitHub dropping every wake in the window, and a new hour or
// time zone whose time had passed more than three hours before it was merged, which starts the next day. A run
// started by hand publishes at once.
//
// With nothing to go by (nothing published, a site that can't be read, a file dated in the future), the same window
// decides, and with a tallied.yml that can't be read or is refused, the default hour in UTC does, so the read job
// runs and says why. A run started any other way (by hand, to approve) is always due.

import { DEFAULTS, hourLabel, lastScheduled } from "@tallied/core";
import { DRIFT_HOURS } from "./age.ts";

/** How long after the hour wakes may still publish: three hourly wakes, for one GitHub starts late or skips. */
export const CATCH_UP_MS = 3 * 3_600_000;

/** How far ahead of now a published file may be dated and still count, for clock drift, as the freshness alarm allows. */
const DRIFT_MS = DRIFT_HOURS * 3_600_000;

export interface DueInput {
  readonly eventName: string;
  readonly now: Date;
  /** The config's hour and time zone, or undefined when tallied.yml can't be read or is refused. */
  readonly schedule: { readonly hour: number; readonly timezone: string } | undefined;
  /** When the site last published (its tallied.json's generatedAt), or undefined when there's none to read. */
  readonly lastPublished: string | undefined;
  /** Why the config or the site couldn't be used, for the log. */
  readonly problem?: string;
}

export interface Due {
  readonly due: boolean;
  readonly why: string;
}

export function isDue(input: DueInput): Due {
  if (input.eventName !== "schedule") return { due: true, why: "it wasn't started by the schedule" };
  const { hour, timezone } = input.schedule ?? { hour: DEFAULTS.scheduleHour, timezone: "UTC" };
  const now = input.now.getTime();
  const scheduled = lastScheduled(input.now, hour, timezone);
  const came = `${hourLabel(hour)} ${timezone} came at ${scheduled.toISOString()}`;
  const published = input.lastPublished === undefined ? Number.NaN : Date.parse(input.lastPublished);
  const future = Number.isFinite(published) && published > now + DRIFT_MS;
  if (Number.isFinite(published) && !future && published >= scheduled.getTime())
    return { due: false, why: `the site published at ${input.lastPublished}, after ${came}` };
  const unsure =
    input.problem ??
    (future
      ? "the site's tallied.json is dated in the future"
      : Number.isFinite(published)
        ? undefined
        : "the site has no publish to go by");
  if (now - scheduled.getTime() >= CATCH_UP_MS)
    return {
      due: false,
      why: `${came}, over ${CATCH_UP_MS / 3_600_000} hours ago, so the next wake after it tomorrow publishes${unsure === undefined ? "" : ` (${unsure})`}`,
    };
  return { due: true, why: unsure === undefined ? `${came}, since the site last published` : `${came}, and ${unsure}` };
}
