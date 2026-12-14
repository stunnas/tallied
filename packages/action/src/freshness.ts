// The `freshness` command: fails when this repo's own Pages site last published more than MAX_HOURS ago, so a stopped
// site makes GitHub email whoever last changed the alarm workflow's schedule. The template runs it from its own
// workflow, `.github/workflows/freshness.yml`, daily: a daily run that stops quietly (turned off, paused by GitHub, or
// failing in a way nobody reads) can't report itself, but a second workflow can. It finds the site the way the read
// job finds its baseline (baseline.ts: the Pages API, then the public site), so it needs no address of its own.
//
// It can't catch everything: a stolen sign-in token with Actions write can turn this workflow off too, since it lives
// in the same repo. A check outside the repo, such as Tallied's own alarm on its maintainer's site
// (scripts/freshness.ts), is what catches that.
//
// The age rule here, judgeAge, is the one scripts/freshness.ts uses too.

import { type BaselineInput, fetchBaseline } from "./baseline.ts";

/** How old the data file may be: a daily run, plus room for GitHub starting one late or skipping one. */
export const MAX_HOURS = 36;

export type Freshness =
  | { readonly ok: true; readonly hours: number }
  | { readonly ok: false; readonly problem: string };

/** Whether a data file generated at generatedAt is within maxHours of now. */
export function judgeAge(generatedAt: unknown, now: Date, maxHours = MAX_HOURS): Freshness {
  const at = typeof generatedAt === "string" ? Date.parse(generatedAt) : Number.NaN;
  if (!Number.isFinite(at)) return { ok: false, problem: "tallied.json has no readable generatedAt." };
  const hours = (now.getTime() - at) / 3_600_000;
  if (hours < -1) return { ok: false, problem: "tallied.json's generatedAt is in the future." };
  if (hours > maxHours) {
    return {
      ok: false,
      problem: `tallied.json is ${Math.floor(hours)} hours old, more than ${maxHours}: the site's daily run hasn't published since. Check its Actions tab: the Tallied workflow may be turned off, or failing.`,
    };
  }
  return { ok: true, hours };
}

/** Finds this repo's Pages site, reads its tallied.json and judges its age. Anything that isn't fresh is a problem. */
export async function checkOwnSite(input: BaselineInput, now: Date): Promise<Freshness> {
  const baseline = await fetchBaseline(input);
  if (baseline.outcome === "failed") return { ok: false, problem: `The site couldn't be read: ${baseline.reason}.` };
  if (baseline.outcome === "absent") {
    return {
      ok: false,
      problem: `Nothing to check: ${baseline.reason}. The first run of the Tallied workflow publishes it.`,
    };
  }
  return judgeAge(baseline.file.generatedAt, now);
}
