// Approve and run, the page's side: what's waiting for the owner's approval, and starting the run that approves it. The
// signed-in owner's tallied.yml (read from the default branch, as settings-remote.ts reads it) is checked with the run's
// own reader and compared with the approved settings in the deployed tallied.json, the baseline the run itself compares
// with, by core's widening rule: the list is the one the next run's summary would give.
//
// Approve and run reads tallied.yml again first and starts nothing if it changed since the list was shown, so the run
// approves the file the owner just read. It then starts the workflow by hand on the default branch with "Approve
// waiting changes" ticked, as the Actions tab would: the run approves only because the owner started it (the Action's
// approval.ts), and it publishes tallied.yml as it stands when it starts, which a change in the seconds between the
// check and the start would still reach. The sign-in App needs Actions write for this, which also lets a stolen sign-in
// token start an approving run, among other things the README's "The sign-in Worker" lists.
//
// Once started, the run is followed by its ID, when GitHub gives one, until it ends; the page then reads tallied.json
// again to say whether the changes were published. Only api.github.com is asked, about this one repo. Every failure ends in a problem the page
// can show, naming no value.

import { type ApprovedSettings, describeChange, numberReuseIssues, wideningChanges } from "@tallied/core";
import { readConfig } from "@tallied/core/read-config";
import { GitHubProblem, objectOf, repoClient } from "./github-api.ts";
import { remoteConfig } from "./settings-remote.ts";
import type { Site } from "./site.ts";

/** The workflow the template sets up, whose `approve` input is "Approve waiting changes". */
export const WORKFLOW = "tallied.yml";

/** What's waiting in tallied.yml's text: one line per change, or the run would refuse the file. */
export type Waiting = { readonly ok: true; readonly changes: readonly string[] } | { readonly ok: false };

/**
 * The widening changes in tallied.yml's text against the approved settings, described as the run summary does, then
 * each group the last run held for approval (tallied.json's heldGroups) that tallied.yml still lists. A file
 * the run would refuse has none: one its reader refuses, or one that reuses or drops an anonymous row number the
 * approved settings used, which the run refuses even when approving (core's publish/numbers.ts).
 */
export function waitingChanges(
  configText: string,
  approved: ApprovedSettings,
  /** The groups the last run held for approval (tallied.json's heldGroups), which only a run can find. */
  held: readonly string[] = [],
): Waiting {
  const parsed = readConfig(configText);
  if (!parsed.ok || numberReuseIssues(parsed.value, approved).length > 0) return { ok: false };
  const listed = new Set(parsed.value.groups.map((group) => group.label));
  return {
    ok: true,
    changes: [
      ...wideningChanges(parsed.value, approved).map(describeChange),
      // A held group still in tallied.yml waits; one taken out since has nothing left to approve.
      ...held
        .filter((label) => listed.has(label))
        .map((label) => `Group ${label}: held by the last run, as its only active repo is private`),
    ],
  };
}

export type Started =
  | {
      readonly ok: true;
      /** The run's ID, to follow it; undefined when GitHub didn't give one. */
      readonly runId: number | undefined;
      /** The run's page on github.com, when GitHub gave one. */
      readonly url: string | undefined;
    }
  | { readonly ok: false; readonly problem: string; readonly signedOut: boolean };

/** What a 403 or 404 means when starting the run: the App can't write Actions, or GitHub is limiting requests. */
const START_REFUSED = (step: string) =>
  `GitHub refused ${step}: check the sign-in App can write this repo's Actions, or try again later.`;

/** The text the list was made from changed on GitHub since: nothing is started. */
export const CHANGED =
  "tallied.yml changed on GitHub since this list was made, so nothing was started. Check the list again.";

/**
 * Starts the approving run, once tallied.yml on GitHub is still `shown`, the text the waiting list was made from: the
 * run's ID and page, or the problem.
 */
export async function startApprovingRun(
  site: Site,
  token: string,
  shown: string,
  fetcher: typeof fetch = fetch,
): Promise<Started> {
  const client = repoClient(site, token, fetcher);
  if (!client.ok) return { ok: false, problem: client.problem, signedOut: false };
  try {
    // The repo and tallied.yml are read together: neither needs the other.
    const [repo, now] = await Promise.all([client.send("reading the repo", ""), remoteConfig(site, token, fetcher)]);
    const about = objectOf("reading the repo", repo);
    const base = typeof about.default_branch === "string" ? about.default_branch : "";
    if (base === "") throw new GitHubProblem("GitHub didn't say which branch is the repo's default.");
    if (!now.ok) return now;
    if (now.text !== shown) throw new GitHubProblem(CHANGED);
    const answer = await client.send("starting the run", `/actions/workflows/${WORKFLOW}/dispatches`, {
      method: "POST",
      body: { ref: base, inputs: { approve: "true" }, return_run_details: true },
      refused: START_REFUSED,
    });
    // GitHub answers 204 with no body where it doesn't give the run's details; the run has still started.
    if (answer.status === 204 || answer.text === "") return { ok: true, runId: undefined, url: undefined };
    const run = objectOf("starting the run", answer);
    const id = run.workflow_run_id;
    const url = run.html_url;
    return {
      ok: true,
      runId: typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? id : undefined,
      // Only a page on github.com is linked to.
      url: typeof url === "string" && url.startsWith("https://github.com/") ? url : undefined,
    };
  } catch (error) {
    if (error instanceof GitHubProblem) return { ok: false, problem: error.message, signedOut: error.signedOut };
    console.error(error);
    return { ok: false, problem: "The run couldn't be started. Try again.", signedOut: false };
  }
}

/** Where a started run is: still going, or ended, and whether it succeeded. */
export type RunState =
  | { readonly ok: true; readonly ended: false }
  | { readonly ok: true; readonly ended: true; readonly succeeded: boolean }
  | { readonly ok: false; readonly problem: string; readonly signedOut: boolean };

/** Asks GitHub where the run is. */
export async function runState(
  site: Site,
  token: string,
  runId: number,
  fetcher: typeof fetch = fetch,
): Promise<RunState> {
  const client = repoClient(site, token, fetcher);
  if (!client.ok) return { ok: false, problem: client.problem, signedOut: false };
  try {
    const run = objectOf("reading the run", await client.send("reading the run", `/actions/runs/${runId}`));
    if (run.status !== "completed") return { ok: true, ended: false };
    return { ok: true, ended: true, succeeded: run.conclusion === "success" };
  } catch (error) {
    if (error instanceof GitHubProblem) return { ok: false, problem: error.message, signedOut: error.signedOut };
    console.error(error);
    return { ok: false, problem: "The run couldn't be read. Open it on GitHub.", signedOut: false };
  }
}
