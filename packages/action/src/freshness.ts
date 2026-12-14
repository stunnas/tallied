// The `freshness` command: fails when this repo's own Pages site last published more than MAX_HOURS ago (age.ts), for
// an alarm workflow beside the site's daily one, so a stopped site makes GitHub email whoever last changed the alarm's
// schedule. A daily run that stops quietly (turned off by hand, or failing in a way nobody reads) can't report itself,
// but a second workflow can. It finds the site the way the read job finds its baseline (baseline.ts: the Pages API,
// then the public site), so it needs no address of its own.
//
// It can't catch everything. A stolen sign-in token with Actions write can turn the alarm off too, since it lives in
// the same repo, and GitHub's 60-day pause for quiet repos would stop it along with the daily run unless something
// keeps it on. Only a check from another repo catches those (scripts/freshness.ts is one).

import { type Freshness, judgeAge } from "./age.ts";
import { type BaselineInput, fetchBaseline } from "./baseline.ts";

export { type Freshness, judgeAge, MAX_HOURS } from "./age.ts";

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
