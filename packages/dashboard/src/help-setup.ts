// What Help knows about the reader's own page, so it can talk about theirs: from the deployed tallied.json, which anyone
// can read, and, once the owner signs in, from tallied.yml on GitHub (the hour, the time zone and what's waiting for
// approval, help-live.ts). Each fact is undefined while it's unknown: tallied.json didn't load, or nobody is signed in.
// Help then falls back to its general text, so it always opens.

import { type DataFile, hourLabel, lastScheduled } from "@tallied/core";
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
}

/** Help's facts from tallied.json, if it loaded, and tallied.yml, if it's been read. */
export function setupOf(file: DataFile | undefined, live: Live | undefined, now: Date): Setup {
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

/** How many things want the owner's attention: changes waiting for approval, and a late publish. */
export function toDo(setup: Setup): number {
  return (setup.live?.waiting?.length ?? 0) + (setup.published?.stale === true ? 1 : 0);
}

/**
 * When the page next publishes: the first wake from the hour, today or tomorrow in the schedule's time zone. Undefined
 * without the schedule. Today's hour counts as still to come while nothing has published since it.
 */
export function nextPublish(setup: Setup, now: Date): string | undefined {
  const live = setup.live;
  if (live === undefined) return undefined;
  const last = lastScheduled(now, live.hour, live.timezone);
  const publishedSince = setup.published !== undefined && setup.published.at.getTime() >= last.getTime();
  const from = hourLabel(live.hour);
  if (!publishedSince) return `Due now, from ${from}`;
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
