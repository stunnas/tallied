// The first run and its approval (template/README.md → Step 7, which this does in one run instead of two). Tallied
// publishes nothing new until its owner approves it: a new source, a named private repo and the rest of core's
// widening rule. The guide starts an unticked run only so the owner can read, in its summary, what's waiting; this
// works the list out with the core it was built with (tallied.yml against the approved settings in the site's
// published tallied.json, read with core's data-file reader as the run reads it, none on a first run), shows it, and
// on a yes starts the run with "Approve waiting changes" ticked, through the owner's own gh login, so the run approves
// (the Action's approval rule takes only the repo's owner). The run approves everything waiting by its own pinned
// Action's rule, which an older pin may count differently, so the question says it approves everything waiting.
//
// That one run is also the end-to-end check: if the run App or a source doesn't work, it fails before publishing
// anything, and the command says so with the run's link. It's followed until it ends (for up to 45 minutes), then the
// site's tallied.json is read again, past Pages' cache, to confirm what was listed is now approved. When GitHub doesn't
// name the run it started, it's the newest one started by hand since, by the owner, on the default branch.

import { readConfig } from "@tallied/core/read-config";
import { readDataFile } from "@tallied/core/read-data-file";
import { type ApprovedSettings, describeChange, wideningChanges } from "@tallied/core/widening";
import type { Ask, Wait } from "./app-manifest.ts";
import { SetupError } from "./errors.ts";
import { type Answer, type Api, field, reason } from "./github.ts";
import { CONFIG_PATH } from "./template.ts";
import type { Say, StartStatus, Status } from "./ui.ts";
import { printable } from "./wrangler.ts";

/** The workflow the template sets up, whose `approve` input is "Approve waiting changes". */
export const WORKFLOW = "tallied.yml";

/** How often a started run is checked, and for how long (a run takes a few minutes; this is about 45). */
export const RUN_POLL_MS = 10_000;
export const RUN_POLL_TRIES = 270;

/** How often, and how many times, the site is read again after the run, while Pages finishes deploying. */
export const PUBLISH_POLL_MS = 10_000;
export const PUBLISH_POLL_TRIES = 18;

/** How often, and how many times, the run list is read for a run GitHub didn't name. */
export const FIND_RUN_MS = 5_000;
export const FIND_RUN_TRIES = 6;

/** Statuses worth asking again for: GitHub busy or limiting. */
const RETRYABLE = (status: number) => status === 429 || status >= 500;

export interface FirstRunIo {
  readonly api: Api;
  readonly say: Say;
  readonly ask: Ask;
  readonly wait: Wait;
  readonly status: StartStatus;
  /** Reads a file from the site, never using an answer from off its HTTPS host: its status and text. May reject. */
  readonly fetchSite: (url: string) => Promise<{ readonly status: number; readonly text: string }>;
  readonly now: () => Date;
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
  const before = await published(io, site, `before-${io.now().getTime()}`);
  const waiting = waitingChanges(text, before);
  if (before.published && waiting.length === 0) {
    io.say("Your site is published, with nothing waiting for approval.", "ok");
    return "published";
  }
  if (waiting.length === 0) io.say("Nothing in tallied.yml is waiting for approval.");
  else {
    io.say("Waiting for your approval, by its place in tallied.yml:");
    for (const change of waiting) io.say(`  • ${printable(change)}`);
  }
  const answer = await io.ask("Start the run that approves everything waiting and publishes it? (y/N): ");
  if (answer === undefined) {
    io.say("Approving needs a terminal to answer in, so the first run was left for now.", "warn");
    return "skipped";
  }
  if (!/^y/i.test(answer.trim())) {
    io.say("Nothing was approved or started.", "note");
    return "declined";
  }
  if ((await configText(io, repo)) !== text)
    throw new SetupError(`${CONFIG_PATH} changed on GitHub since the list was shown: run this again to see it.`);

  const run = await startRun(io, owner, repo, branch);
  io.say(`Started the run: ${run.url}`, "ok");
  const conclusion = await withStatus(io, "Waiting for the run to finish, which takes a few minutes", (status) =>
    followRun(io, repo, run, status),
  );
  if (conclusion !== "success")
    throw new SetupError(
      `The run ${conclusion === undefined ? "didn't finish in time" : `ended: ${conclusion}`}, so nothing waiting was published. ` +
        `Its log says why (${run.url}); once that's fixed, run this again.`,
    );
  io.say("The run passed.", "ok");
  const shown = await withStatus(io, "Waiting for GitHub Pages to publish it", () =>
    publishedAfter(io, site, text, run),
  );
  if (shown === undefined) {
    io.say(`Published: ${site}`, "ok");
    return "published";
  }
  throw new SetupError(
    `The run succeeded, but ${site}tallied.json doesn't show the approved settings yet (the last read: ${shown}). ` +
      `Open the run (${run.url}) and the site in a few minutes; run this again to check.`,
  );
}

/** Runs one slow part with a status line showing, stopped however it ends. */
async function withStatus<T>(io: FirstRunIo, text: string, part: (status: Status) => Promise<T>): Promise<T> {
  const status = io.status(text);
  try {
    return await part(status);
  } finally {
    status.stop();
  }
}

/** Reads the site until it shows the approved settings: undefined once it does, else what the last read found. */
async function publishedAfter(io: FirstRunIo, site: string, text: string, run: Started): Promise<string | undefined> {
  let last = "it still showed the settings from before the run";
  for (let tries = 0; tries < PUBLISH_POLL_TRIES; tries++) {
    if (tries > 0) await io.wait(PUBLISH_POLL_MS);
    try {
      const now = await published(io, site, `${run.id}-${tries}`);
      if (now.published && waitingChanges(text, now).length === 0) return undefined;
      last = now.published ? "it still showed the settings from before the run" : "it isn't published yet";
    } catch (error) {
      if (error instanceof SetupError) last = error.message;
      else throw error;
    }
  }
  return last;
}

/** tallied.yml's text on the default branch. */
async function configText(io: FirstRunIo, repo: string): Promise<string> {
  const answer = await io.api("GET", `repos/${repo}/contents/${CONFIG_PATH}`);
  const content = field(answer.body, "content");
  if (answer.status !== 200 || typeof content !== "string")
    throw new SetupError(`GitHub didn't give ${CONFIG_PATH} (${reason(answer)}).`);
  return Buffer.from(content, "base64").toString("utf8");
}

/**
 * The settings the site has published, read with core's data-file reader as the run's baseline reads them; none when
 * it has no tallied.json yet. `cacheKey` goes in the address, so Pages' cache can't answer with an older copy.
 */
async function published(io: FirstRunIo, site: string, cacheKey: string): Promise<Published> {
  const url = new URL("tallied.json", site);
  url.searchParams.set("run", cacheKey);
  const shown = `${site}tallied.json`;
  let reply: { status: number; text: string };
  try {
    reply = await io.fetchSite(url.href);
  } catch {
    throw new SetupError(`${shown} couldn't be read from here: check your connection, then run this again.`);
  }
  if (reply.status === 404) return { published: false };
  if (reply.status !== 200) throw new SetupError(`${shown} answered ${reply.status}: run this again in a minute.`);
  // Core's reader refuses a file over the run's size limit (in bytes) as well as one it can't read.
  const read = readDataFile(reply.text);
  if (!read.ok)
    throw new SetupError(
      `${shown} isn't a tallied.json this version of Tallied can read: run this again after the next run.`,
    );
  return { published: true, settings: read.value.settings };
}

/** The widening changes in tallied.yml's text, described as the run summary does; refuses a file the run would. */
function waitingChanges(text: string, site: Published): string[] {
  const parsed = readConfig(text);
  if (!parsed.ok) {
    const first = parsed.issues
      .slice(0, 3)
      .map((issue) => printable(`${issue.path || "/"}: ${issue.message}`))
      .join("; ");
    throw new SetupError(`${CONFIG_PATH} has problems the run would refuse (${first}): fix it, then run this again.`);
  }
  return wideningChanges(parsed.value, site.published ? site.settings : undefined).map(describeChange);
}

interface Started {
  readonly id: number;
  readonly url: string;
}

/** Starts the approving run on the default branch; its ID and page. */
async function startRun(io: FirstRunIo, owner: string, repo: string, branch: string): Promise<Started> {
  const since = io.now().getTime();
  const started = await io.api("POST", `repos/${repo}/actions/workflows/${WORKFLOW}/dispatches`, {
    ref: branch,
    inputs: { approve: "true" },
    return_run_details: true,
  });
  if (started.status !== 200 && started.status !== 204)
    throw new SetupError(`GitHub didn't start the run (${reason(started)}).`);
  const id = field(started.body, "workflow_run_id");
  if (typeof id === "number" && Number.isSafeInteger(id) && id > 0) return runAt(repo, id);
  // GitHub gave no details: the run is the newest one started by hand since, by the owner, on this branch. A minute's
  // leeway covers a clock that's a little off from GitHub's.
  for (let tries = 0; tries < FIND_RUN_TRIES; tries++) {
    if (tries > 0) await io.wait(FIND_RUN_MS);
    const runs = await io.api(
      "GET",
      `repos/${repo}/actions/workflows/${WORKFLOW}/runs?event=workflow_dispatch&branch=${encodeURIComponent(branch)}&per_page=10`,
    );
    const list = field(runs.body, "workflow_runs");
    const mine = (Array.isArray(list) ? list : []).find((r) => {
      const created = Date.parse(String(field(r, "created_at")));
      return (
        String(field(field(r, "triggering_actor"), "login")).toLowerCase() === owner.toLowerCase() &&
        Number.isFinite(created) &&
        created >= since - 60_000
      );
    });
    const found = field(mine, "id");
    if (typeof found === "number" && Number.isSafeInteger(found) && found > 0) return runAt(repo, found);
  }
  throw new SetupError(
    `The run was started, but GitHub didn't say which it is: follow it in the Actions tab (https://github.com/${repo}/actions), then run this again to check it published.`,
  );
}

function runAt(repo: string, id: number): Started {
  return { id, url: `https://github.com/${repo}/actions/runs/${id}` };
}

/** Follows the run until it ends: its conclusion, or undefined when it's still going at the time limit. */
async function followRun(io: FirstRunIo, repo: string, run: Started, status: Status): Promise<string | undefined> {
  const started = io.now().getTime();
  for (let tries = 0; tries < RUN_POLL_TRIES; tries++) {
    if (tries > 0) {
      await io.wait(RUN_POLL_MS);
      status.update(
        `Waiting for the run to finish, which takes a few minutes · ${elapsed(io.now().getTime() - started)}`,
      );
    }
    const read: Answer = await io.api("GET", `repos/${repo}/actions/runs/${run.id}`);
    if (RETRYABLE(read.status)) continue;
    if (read.status !== 200)
      throw new SetupError(`GitHub didn't say how the run is going (${reason(read)}): follow it at ${run.url}`);
    if (field(read.body, "status") === "completed") {
      const conclusion = field(read.body, "conclusion");
      return typeof conclusion === "string" ? conclusion : "without a result";
    }
  }
  return undefined;
}

/** A time taken, as "2m 05s". */
export function elapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
}
