// What Help knows about the reader's own page, so it can talk about theirs: from the deployed tallied.json, which anyone
// can read, and, once the owner signs in, from tallied.yml on GitHub (the hour, the time zone and what's waiting for
// approval, help-live.ts). Each fact is undefined while it's unknown: tallied.json didn't load, or nobody is signed in.
// Help then falls back to its general text, so it always opens.

import { CATCH_UP_MS, type DataFile, hourLabel, lastScheduled } from "@tallied/core";
import { freshness } from "./stats.ts";

/** What tallied.yml says, read with the owner's sign-in: the schedule, and the changes waiting for approval. */
export interface Live {
  readonly hour: number;
  readonly timezone: string;
  /** Whether the run would refuse tallied.yml as it stands; the hour is then the default, in UTC, as the run's is. */
  readonly refused: boolean;
  /**
   * One line per change waiting for approval; undefined when that can't be told (tallied.yml refused, or tallied.json
   * unread, which holds the approved settings).
   */
  readonly waiting: readonly string[] | undefined;
}

export interface Setup {
  /** When the page last published and whether that's late, from tallied.json. */
  readonly published?: { readonly at: Date; readonly text: string; readonly stale: boolean };
  /** The time zone days count in, and whether tallied.yml sets it (UTC until it does). */
  readonly timezone?: { readonly name: string; readonly set: boolean };
  /** Private repos shown by name. */
  readonly named?: number;
  /** Sources read. */
  readonly sources?: number;
  /** tallied.yml, once the owner is signed in and it's been read. */
  readonly live?: Live;
  /** When the page next publishes (nextPublish), once tallied.yml gives the hour. */
  readonly next?: string;
}

/** Help's facts from tallied.json, if it loaded, and tallied.yml, if it's been read. */
export function setupOf(file: DataFile | undefined, live: Live | undefined, now: Date): Setup {
  const facts = factsOf(file, live, now);
  const next = nextPublish(facts, now);
  return next === undefined ? facts : { ...facts, next };
}

function factsOf(file: DataFile | undefined, live: Live | undefined, now: Date): Setup {
  if (file === undefined) return live === undefined ? {} : { live };
  const at = new Date(file.generatedAt);
  const fresh = freshness(file.generatedAt, now);
  return {
    ...(Number.isFinite(at.getTime()) ? { published: { at, text: fresh.text, stale: fresh.stale } } : {}),
    timezone: { name: file.timezone, set: file.timezoneSet },
    named: file.settings.namedRepos.length,
    sources: file.settings.sources.length,
    ...(live === undefined ? {} : { live }),
  };
}

/**
 * How many things want the owner's attention: changes waiting for approval, a tallied.yml the run would refuse, and a
 * late publish. The status strip's button and Troubleshooting's badge both go by it.
 */
export function toDo(setup: Setup): number {
  return (
    (setup.live?.waiting?.length ?? 0) +
    (setup.live?.refused === true ? 1 : 0) +
    (setup.published?.stale === true ? 1 : 0)
  );
}

/**
 * When the page next publishes, as the run decides it (the Action's due.ts; unlike it, a tallied.json dated past the
 * clock-drift allowance still counts as a publish here): due now while today's hour has come,
 * nothing has published since, and the catch-up window after it is still open; otherwise from the next day's hour, or
 * today's when it hasn't come yet. Undefined without the schedule, or with a tallied.yml the run would refuse.
 */
export function nextPublish(setup: Setup, now: Date): string | undefined {
  const live = setup.live;
  // A tallied.yml the run would refuse: its wakes try, and nothing publishes until it's fixed.
  if (live === undefined || live.refused) return undefined;
  const last = lastScheduled(now, live.hour, live.timezone);
  const publishedSince = setup.published !== undefined && setup.published.at.getTime() >= last.getTime();
  const from = hourLabel(live.hour);
  if (!publishedSince && now.getTime() - last.getTime() < CATCH_UP_MS) return `Due now, from ${from}`;
  // The next scheduled moment is the last one a day on: the latest at or before this time tomorrow.
  const next = lastScheduled(new Date(now.getTime() + 24 * 3_600_000), live.hour, live.timezone);
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: live.timezone, dateStyle: "short" });
  return `${day.format(next) === day.format(now) ? "Today" : "Tomorrow"}, from ${from}`;
}

/** A time zone as people say it: America/New_York reads "New York"; UTC stays UTC. */
export function placeOf(timezone: string): string {
  const last = timezone.split("/").at(-1) ?? timezone;
  return last.replaceAll("_", " ");
}
