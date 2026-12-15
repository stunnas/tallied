// The first run and its approval (template/README.md → Step 7, which this does in one run instead of two). Tallied
// publishes nothing new until its owner approves it: a new source, a named private repo and the rest of core's
// widening rule. The guide starts an unticked run only so the owner can read, in its summary, what's waiting; this
// works the list out the same way the run and the dashboard do (tallied.yml against the approved settings in the
// site's published tallied.json, none on a first run), shows it, and on a yes starts the run with "Approve waiting
// changes" ticked, through the owner's own gh login, so the run approves (the Action's approval rule takes only the
// repo's owner).
//
// That one run is also the end-to-end check: if the run App or a source doesn't work, it fails before publishing
// anything, and the command says so with the run's link. It's followed until it ends, then the site's tallied.json is
// read again to confirm the changes are published.

import { readConfig } from "@tallied/core/read-config";
import { type ApprovedSettings, describeChange, wideningChanges } from "@tallied/core/widening";
import type { Ask, Wait } from "./app-manifest.ts";
import { SetupError } from "./errors.ts";
import { type Api, field, reason } from "./github.ts";
import { CONFIG_PATH } from "./template.ts";

/** The workflow the template sets up, whose `approve` input is "Approve waiting changes". */
export const WORKFLOW = "tallied.yml";

/** How often a started run is checked, and for how long (a run takes a few minutes). */
export const RUN_POLL_MS = 10_000;
export const RUN_POLL_TRIES = 270;

/** How often, and how many times, the site is read again after the run, while Pages finishes deploying. */
export const PUBLISH_POLL_MS = 10_000;
export const PUBLISH_POLL_TRIES = 12;

export interface FirstRunIo {
  readonly api: Api;
  readonly say: (line: string) => void;
  readonly ask: Ask;
  readonly wait: Wait;
  /** Reads a file from the site: its status and text. May reject. */
  readonly fetchSite: (url: string) => Promise<{ readonly status: number; readonly text: string }>;
}

/**
 * How the step ended: `published` (the site has the approved settings, now or before), `declined` (the person said no),
 * or `skipped` (no terminal to ask in).
 */
export type FirstRunState = "published" | "declined" | "skipped";

/** What the site has published: the approved settings, or none yet. */
type Published = { readonly published: false } | { readonly published: true; readonly settings: ApprovedSettings };

/** Shows what's waiting, and on a yes starts the approving run and follows it until it has published. */
export async function firstRun(
  io: FirstRunIo,
  owner: string,
  repo: string,
  site: string,
  branch: string,
): Promise<FirstRunState> {
  const text = await configText(io, repo);
  const before = await published(io, site);
  const waiting = waitingChanges(text, before);
  if (before.published && waiting.length === 0) {
    io.say(`Your site is published, with nothing waiting for approval.`);
    return "published";
  }
  if (waiting.length === 0) io.say("Nothing in tallied.yml is waiting for approval.");
  else {
    io.say("Waiting for your approval, by its place in tallied.yml:");
    for (const change of waiting) io.say(`  ${change}`);
  }
  const answer = await io.ask("Approve these and start the run that publishes them? (y/N): ");
  if (answer === undefined) {
    io.say("Approving needs a terminal to answer in, so the first run was left for now.");
    return "skipped";
  }
  if (!/^y/i.test(answer.trim())) {
    io.say("Nothing was approved or started.");
    return "declined";
  }
  if ((await configText(io, repo)) !== text)
    throw new SetupError(`${CONFIG_PATH} changed on GitHub since the list was shown: run this again to see it.`);

  const run = await startRun(io, owner, repo, branch);
  io.say(`Started the run: ${run.url}`);
  io.say("Waiting for it to finish, which takes a few minutes...");
  const conclusion = await followRun(io, repo, run.id);
  if (conclusion !== "success")
    throw new SetupError(
      `The run ${conclusion === undefined ? "didn't finish in time" : `ended: ${conclusion}`}, so nothing waiting was published. ` +
        `Its log says why (${run.url}); once that's fixed, run this again.`,
    );
  for (let tries = 0; tries < PUBLISH_POLL_TRIES; tries++) {
    if (tries > 0) await io.wait(PUBLISH_POLL_MS);
    const now = await published(io, site).catch(() => undefined);
    if (now?.published === true && waitingChanges(text, now).length === 0) {
      io.say(`Published: ${site}`);
      return "published";
    }
  }
  throw new SetupError(
    `The run succeeded, but ${site}tallied.json doesn't show the approved settings yet. Open the run (${run.url}) and the site in a few minutes; run this again to check.`,
  );
}

/** tallied.yml's text on the default branch. */
async function configText(io: FirstRunIo, repo: string): Promise<string> {
  const answer = await io.api("GET", `repos/${repo}/contents/${CONFIG_PATH}`);
  const content = field(answer.body, "content");
  if (answer.status !== 200 || typeof content !== "string")
    throw new SetupError(`GitHub didn't give ${CONFIG_PATH} (${reason(answer)}).`);
  return Buffer.from(content, "base64").toString("utf8");
}

/** The settings the site has published, read as the run reads them; none when it has no tallied.json yet. */
async function published(io: FirstRunIo, site: string): Promise<Published> {
  const url = `${site}tallied.json`;
  let reply: { status: number; text: string };
  try {
    reply = await io.fetchSite(url);
  } catch {
    throw new SetupError(`${url} couldn't be read from here: check your connection, then run this again.`);
  }
  if (reply.status === 404) return { published: false };
  if (reply.status !== 200) throw new SetupError(`${url} answered ${reply.status}: run this again in a minute.`);
  let settings: unknown;
  try {
    settings = field(JSON.parse(reply.text), "settings");
  } catch {
    settings = undefined;
  }
  if (typeof settings !== "object" || settings === null)
    throw new SetupError(`${url} isn't a tallied.json Tallied can read: run this again after the next run.`);
  return { published: true, settings: settings as ApprovedSettings };
}

/** The widening changes in tallied.yml's text, described as the run summary does; refuses a file the run would. */
function waitingChanges(text: string, site: Published): string[] {
  const parsed = readConfig(text);
  if (!parsed.ok) {
    const first = parsed.issues
      .slice(0, 3)
      .map((issue) => `${issue.path || "/"}: ${issue.message}`)
      .join("; ");
    throw new SetupError(`${CONFIG_PATH} has problems the run would refuse (${first}): fix it, then run this again.`);
  }
  return wideningChanges(parsed.value, site.published ? site.settings : undefined).map(describeChange);
}

/** Starts the approving run on the default branch; its ID and page. */
async function startRun(
  io: FirstRunIo,
  owner: string,
  repo: string,
  branch: string,
): Promise<{ readonly id: number; readonly url: string }> {
  const started = await io.api("POST", `repos/${repo}/actions/workflows/${WORKFLOW}/dispatches`, {
    ref: branch,
    inputs: { approve: "true" },
    return_run_details: true,
  });
  if (started.status !== 200 && started.status !== 204)
    throw new SetupError(`GitHub didn't start the run (${reason(started)}).`);
  const id = field(started.body, "workflow_run_id");
  if (typeof id === "number" && Number.isSafeInteger(id) && id > 0)
    return { id, url: `https://github.com/${repo}/actions/runs/${id}` };
  // GitHub gave no details: the run is the newest one by hand on this branch, started by the owner.
  for (let tries = 0; tries < 6; tries++) {
    if (tries > 0) await io.wait(5_000);
    const runs = await io.api(
      "GET",
      `repos/${repo}/actions/workflows/${WORKFLOW}/runs?event=workflow_dispatch&branch=${encodeURIComponent(branch)}&per_page=5`,
    );
    const list = field(runs.body, "workflow_runs");
    const mine = (Array.isArray(list) ? list : []).find(
      (r) =>
        String(field(field(r, "triggering_actor"), "login")).toLowerCase() === owner.toLowerCase() &&
        field(r, "status") !== "completed",
    );
    const found = field(mine, "id");
    if (typeof found === "number" && Number.isSafeInteger(found) && found > 0)
      return { id: found, url: `https://github.com/${repo}/actions/runs/${found}` };
  }
  throw new SetupError(
    `The run was started, but GitHub didn't say which it is: follow it in the Actions tab (https://github.com/${repo}/actions), then run this again to check it published.`,
  );
}

/** Follows the run until it ends: its conclusion, or undefined when it's still going at the time limit. */
async function followRun(io: FirstRunIo, repo: string, id: number): Promise<string | undefined> {
  for (let tries = 0; tries < RUN_POLL_TRIES; tries++) {
    if (tries > 0) await io.wait(RUN_POLL_MS);
    const run = await io.api("GET", `repos/${repo}/actions/runs/${id}`);
    if (run.status !== 200) continue;
    if (field(run.body, "status") === "completed") {
      const conclusion = field(run.body, "conclusion");
      return typeof conclusion === "string" ? conclusion : "without a result";
    }
  }
  return undefined;
}
