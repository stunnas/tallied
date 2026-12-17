// Help's facts from tallied.yml, for the signed-in owner: the hour and time zone it publishes at, and what's waiting for
// approval. It rides in Settings' chunk (settings.tsx re-exports it), since it needs tallied.yml's reader, so a visitor
// who never signs in never fetches it. tallied.yml is read as Approve and run reads it (settings-remote.ts), and the
// waiting changes are the ones the Overview lists (approve.ts).

import { type ApprovedSettings, DEFAULTS } from "@tallied/core";
import { readConfig } from "@tallied/core/read-config";
import { waitingChanges } from "./approve.ts";
import type { Live } from "./help-setup.ts";
import { remoteConfig } from "./settings-remote.ts";
import type { Session } from "./sign-in.ts";
import type { Site } from "./site.ts";

/** What Help does with an answer: use it, sign out (GitHub refused the token), or carry on without it. */
export type LiveRead =
  | { readonly ok: true; readonly live: Live }
  | { readonly ok: false; readonly signedOut: boolean; readonly problem: string };

/** tallied.yml's text as Help's facts: the schedule, and what's waiting against the approved settings, if known. */
export function liveOf(text: string, approved: ApprovedSettings | undefined): Live {
  const parsed = readConfig(text);
  // A refused file: the hour falls back as due.ts's does, and nothing can be said to wait.
  if (!parsed.ok)
    return { hour: DEFAULTS.scheduleHour, timezone: DEFAULTS.timezone, refused: true, waiting: undefined };
  const waiting = approved === undefined ? undefined : waitingChanges(text, approved);
  return {
    hour: parsed.value.scheduleHour,
    timezone: parsed.value.timezone ?? DEFAULTS.timezone,
    refused: false,
    waiting: waiting?.ok === true ? waiting.changes : undefined,
  };
}

/** Reads tallied.yml with the sign-in and works out Help's facts from it. */
export async function readLive(
  site: Site,
  session: Session,
  approved: ApprovedSettings | undefined,
  fetcher: typeof fetch = fetch,
): Promise<LiveRead> {
  const remote = await remoteConfig(site, session.token, fetcher);
  if (!remote.ok) return { ok: false, signedOut: remote.signedOut, problem: remote.problem };
  return { ok: true, live: liveOf(remote.text, approved) };
}
