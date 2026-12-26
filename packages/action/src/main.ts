// The Action's work, started by entry.ts. It reads the step's inputs and runs one command:
//
// - `read`: reads the config and the deployed baseline, applies the widening gate, collects from the sources the
//   published config lists (each source's token from the env var its config entry names: the run App's installation
//   token for that owner, or a fine-grained token for one owner; `<secret>_OWNER` when set; and TALLIED_EMAILS), publishes
//   (with the dashboard and, beside it, the sign-in Worker's address when TALLIED_SIGN_IN_URL is set; a group whose
//   only active repo is private approved by a fingerprint keyed with TALLIED_FINGERPRINT_KEY: fingerprint.ts),
//   draws the cards (fonts for other scripts downloaded into a folder of the run's own), runs the leak test, the card
//   check and the data file's size limit, and writes the files to `out-dir` only when every check passes. The workflow
//   then uploads that folder. The job summary lists what was approved or is waiting. Every token, email, owner and
//   private name the run learns is masked in the log before anything about the run is logged, except terms too short
//   to mask (mask.ts).
// - `write`: commits the files in `out-dir`, downloaded from the `read` job, to the `tallied` branch.
// - `freshness`: fails when this repo's Pages site last published longer ago than age.ts's MAX_HOURS (freshness.ts),
//   for an alarm workflow beside the daily one. It needs only the token, for the Pages API, and writes no files.
// - `due`: sets the step output `due` to "true" when this run should publish, else "false" (due.ts: a scheduled run
//   is due once tallied.yml's schedule.hour has come, within a few hours, since the site last published), so a
//   workflow that wakes every hour skips the rest. It needs the config and the token, for the Pages API, and no
//   source token.
//
// It uses Node's built-in modules only, no Bun APIs, so the bundle runs on the runner's own Node.

import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import type { ResolvedConfig } from "@tallied/core";
import { readConfig } from "@tallied/core/read-config";
import { githubSource, type RemoteSource } from "@tallied/render-cards";
import { type CollectInput, type CollectResult, collect, SourceError } from "@tallied/source-github";
import { MAX_HOURS } from "./age.ts";
import { type ApprovalInput, approvalRefusal, approvesWidening, defaultBranchOf } from "./approval.ts";
import { type BaselineInput, fetchBaseline } from "./baseline.ts";
import { dashboardFiles, signInFile } from "./dashboard.ts";
import { type DueInput, isDue } from "./due.ts";
import { errorKind } from "./error-kind.ts";
import { fingerprinter } from "./fingerprint.ts";
import { checkOwnSite } from "./freshness.ts";
import { maskAll, privateTerms } from "./mask.ts";
import { activityOf, publishingConfig, readRun } from "./read-run.ts";
import { type Workflow, workflow } from "./workflow.ts";
import { writeBranch } from "./write-branch.ts";

/** What main reaches outside the process through, so tests can stand in for it. */
export interface Outside {
  readonly fetch?: typeof fetch;
  readonly now?: () => Date;
  /** Stands in for the sources in tests. */
  readonly collect?: (input: CollectInput) => Promise<CollectResult>;
  /** Stands in for the download of fonts for other scripts in tests. */
  readonly remoteFonts?: RemoteSource;
  /** Stands in for the Action's dist/dashboard/ in tests. */
  readonly dashboardDir?: URL;
}

/** The fonts render-cards keeps, beside the bundle in the Action's checkout (dist/ and src/ are both two levels in). */
const FONTS_DIR = new URL("../../render-cards/fonts/", import.meta.url);
/** The dashboard the Action's build wrote, in dist/ beside the bundle (from src/ too, one level in). */
const DASHBOARD_BUILD = new URL("../dist/dashboard/", import.meta.url);

export async function main(
  wf: Workflow = workflow(),
  env: NodeJS.ProcessEnv = process.env,
  outside: Outside = {},
): Promise<void> {
  const command = wf.getInput("command", true);
  const token = wf.getInput("token");
  if (token !== "") wf.setSecret(token);
  const repository = env.GITHUB_REPOSITORY ?? "";
  if (repository === "") throw new Error("GITHUB_REPOSITORY isn't set.");
  const now = outside.now ?? (() => new Date());
  if (command === "freshness") return freshness(wf, env, outside, now(), { token, repository });
  if (command === "due")
    return due(wf, env, outside, now(), { configPath: wf.getInput("config", true), token, repository });
  const outDir = () => resolve(wf.getInput("out-dir", true));
  if (command === "read")
    return read(wf, env, outside, now(), {
      configPath: wf.getInput("config", true),
      outDir: outDir(),
      token,
      repository,
    });
  if (command === "write") return write(wf, env, now(), { outDir: outDir(), token, repository });
  throw new Error(`Unknown command "${command}": use read, write, freshness or due.`);
}

async function due(
  wf: Workflow,
  env: NodeJS.ProcessEnv,
  outside: Outside,
  now: Date,
  inputs: { readonly configPath: string; readonly token: string; readonly repository: string },
): Promise<void> {
  if (inputs.token === "")
    throw new Error("due needs the token input (the workflow's GITHUB_TOKEN) for the Pages API.");
  const eventName = env.GITHUB_EVENT_NAME ?? "";
  // Only a scheduled run reads the config and the site, and only to decide whether to skip.
  const result =
    eventName === "schedule"
      ? isDue({ eventName, now, ...(await scheduleAndSite(env, outside, now, inputs)) })
      : isDue({ eventName, now, schedule: undefined, lastPublished: undefined });
  wf.setOutput("due", String(result.due));
  // The reason can hold a path from tallied.yml, whose keys may hold line breaks: kept to one line, so no part of it
  // starts a line of its own, where the runner would read a workflow command.
  const why = result.why.replace(/[\r\n\u2028\u2029]+/g, " ");
  wf.info(result.due ? `Due: ${why}.` : `Not due: ${why}.`);
  if (!result.due) wf.appendSummary(`## Tallied\n\nNot due, so nothing ran: ${why}.\n`);
}

/** The config's schedule and when the site last published, each with why it couldn't be read when it couldn't. */
async function scheduleAndSite(
  env: NodeJS.ProcessEnv,
  outside: Outside,
  now: Date,
  inputs: { readonly configPath: string; readonly token: string; readonly repository: string },
): Promise<Pick<DueInput, "schedule" | "lastPublished" | "problem">> {
  const problems: string[] = [];
  let schedule: DueInput["schedule"];
  try {
    const parsed = readConfig(await readFile(inputs.configPath, "utf8"));
    if (parsed.ok) schedule = { hour: parsed.value.scheduleHour, timezone: parsed.value.timezone ?? "UTC" };
    else
      problems.push(
        `${inputs.configPath} has problems the run would refuse, first at ${parsed.issues[0]?.path || "/"}`,
      );
  } catch (error) {
    const code = (error as { readonly code?: unknown } | undefined)?.code;
    problems.push(
      `${inputs.configPath} couldn't be read${typeof code === "string" && /^E[A-Z]+$/.test(code) ? ` (${code})` : errorKind(error)}`,
    );
  }
  const baseline = await fetchBaseline(baselineInput(env, outside, now, inputs));
  if (baseline.outcome !== "found") problems.push(`the site's tallied.json: ${baseline.reason}`);
  return {
    schedule,
    lastPublished: baseline.outcome === "found" ? baseline.file.generatedAt : undefined,
    ...(problems.length === 0 ? {} : { problem: problems.join("; ") }),
  };
}

async function freshness(
  wf: Workflow,
  env: NodeJS.ProcessEnv,
  outside: Outside,
  now: Date,
  inputs: { readonly token: string; readonly repository: string },
): Promise<void> {
  if (inputs.token === "")
    throw new Error("freshness needs the token input (the workflow's GITHUB_TOKEN) for the Pages API.");
  const result = await checkOwnSite(baselineInput(env, outside, now, inputs), now);
  if (!result.ok) {
    wf.appendSummary(`## Tallied freshness alarm\n\n${result.problem}\n`);
    throw new Error(result.problem);
  }
  wf.info(`tallied.json was published ${result.hours.toFixed(1)} hours ago, within ${MAX_HOURS}.`);
}

/** Where the Pages API and the site are, for both commands that read the deployed data file. */
function baselineInput(
  env: NodeJS.ProcessEnv,
  outside: Outside,
  now: Date,
  inputs: { readonly token: string; readonly repository: string },
): BaselineInput {
  return {
    apiUrl: env.GITHUB_API_URL ?? "https://api.github.com",
    repository: inputs.repository,
    token: inputs.token,
    cacheKey: env.GITHUB_RUN_ID ?? String(now.getTime()),
    ...(outside.fetch === undefined ? {} : { fetch: outside.fetch }),
  };
}

interface ReadInputs {
  readonly configPath: string;
  readonly outDir: string;
  readonly token: string;
  readonly repository: string;
}

async function read(wf: Workflow, env: NodeJS.ProcessEnv, outside: Outside, now: Date, inputs: ReadInputs) {
  if (inputs.token === "")
    throw new Error("read needs the token input (the workflow's GITHUB_TOKEN) for the Pages API.");
  // The fingerprint key is masked before anything is logged, like every other secret the run reads.
  const fingerprintKey = env.TALLIED_FINGERPRINT_KEY;
  if (fingerprintKey !== undefined && fingerprintKey !== "") wf.setSecret(fingerprintKey);
  const approval: ApprovalInput = {
    eventName: env.GITHUB_EVENT_NAME ?? "",
    triggeringActor: env.GITHUB_TRIGGERING_ACTOR ?? "",
    repositoryOwner: env.GITHUB_REPOSITORY_OWNER ?? "",
    ref: env.GITHUB_REF ?? "",
    defaultBranch: defaultBranchOf(await readEvent(env.GITHUB_EVENT_PATH)),
    runAttempt: env.GITHUB_RUN_ATTEMPT ?? "",
    approveInput: wf.getInput("approve"),
  };
  const approveWidening = approvesWidening(approval);
  const refusal = approvalRefusal(approval);
  const baseline = await fetchBaseline(baselineInput(env, outside, now, inputs));
  // A baseline that exists but can't be read must not reset what was approved, so a run without approval stops here
  // and nothing is deployed. The owner's approved run can still publish, so a broken baseline can always be replaced.
  if (baseline.outcome === "failed" && !approveWidening) {
    const ticked = refusal === undefined ? "" : `"Approve waiting changes" was ticked, but ${refusal}. `;
    wf.appendSummary(
      `## Tallied\n\nNothing was published: the approved settings couldn't be read (${baseline.reason}). The last ` +
        `deploy stays. ${ticked}If this keeps happening, start a new run of this workflow (Run workflow, not ` +
        'Re-run) on the default branch with "Approve waiting changes" ticked.\n',
    );
    throw new Error(`Nothing was written: the approved settings couldn't be read (${baseline.reason}).`);
  }
  const configText = await readFile(inputs.configPath, "utf8");
  const approved = baseline.outcome === "found" ? baseline.file.settings : undefined;
  // What the deployed file showed, for the repos that changed visibility since.
  const lastPublish =
    baseline.outcome === "found"
      ? { repos: baseline.file.repos, anonymousRows: baseline.file.settings.anonymousRows }
      : undefined;
  const talliedOwner = env.GITHUB_REPOSITORY_OWNER ?? "";
  const parsed = readConfig(configText);
  // An invalid config collects nothing; readRun reports it.
  const fromSources = parsed.ok
    ? await collectSources(wf, env, outside, now, {
        config: publishingConfig(parsed.value, approved, approveWidening),
        talliedOwner,
      })
    : { sourceProblems: [] };
  const dashboard = await dashboardFiles(outside.dashboardDir ?? DASHBOARD_BUILD);
  if (dashboard.warning !== undefined) wf.warning(dashboard.warning);
  // Where the dashboard signs in, published beside it, and only when the dashboard itself is.
  const signIn = dashboard.files.length > 0 ? signInFile(env.TALLIED_SIGN_IN_URL) : undefined;
  if (signIn?.warning !== undefined) wf.warning(signIn.warning);
  const dashboardOut = signIn === undefined ? dashboard.files : [...dashboard.files, signIn.file];
  const result = await readRun({
    configText,
    configName: inputs.configPath,
    now,
    talliedOwner,
    approved,
    ...(lastPublish === undefined ? {} : { lastPublish }),
    ...fromSources,
    baseline: baseline.outcome === "found" ? { outcome: "found" } : baseline,
    approveWidening,
    ...(refusal === undefined ? {} : { approvalRefusal: refusal }),
    cards: {
      fontsDir: FONTS_DIR,
      remote: outside.remoteFonts ?? (await remoteFonts(env)),
      site:
        baseline.outcome === "failed"
          ? pagesAddress(inputs.repository)
          : (baseline.site ?? pagesAddress(inputs.repository)),
    },
    dashboard: dashboardOut,
    fingerprint: fingerprinter(fingerprintKey),
  });
  if (!result.ok) {
    for (const problem of result.problems) wf.error(problem);
    throw new Error(`Nothing was written: ${result.problems.length} problem(s) found.`);
  }
  for (const file of result.files) {
    const target = resolve(inputs.outDir, file.path);
    // Output paths come from Tallied's own code; this stops one from ever landing outside the folder.
    if (!target.startsWith(inputs.outDir + sep)) throw new Error("An output path points outside out-dir.");
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, file.text);
  }
  wf.appendSummary(result.summary);
  const waiting = result.wideningApproved ? 0 : result.changes.length;
  wf.info(
    `Wrote ${result.files.length} file(s); every check passed.` +
      (waiting > 0 ? ` ${waiting} change(s) are waiting for approval: see the job summary.` : ""),
  );
}

interface SourcesInput {
  /** The config the run publishes with, so a source that isn't approved is never read. */
  readonly config: ResolvedConfig;
  readonly talliedOwner: string;
}

/**
 * Collects from the sources the published config lists. Every secret value is masked before anything is logged, and
 * so is every private name, owner and ID collected. A source's failure names only its label, and becomes a problem
 * that stops the run, like a missing token. Any other failure is replaced by a fixed message that names only the
 * error's class, so its text, which this
 * run didn't write, can't reach the log before the names it might hold are masked.
 */
async function collectSources(
  wf: Workflow,
  env: NodeJS.ProcessEnv,
  outside: Outside,
  now: Date,
  input: SourcesInput,
): Promise<{
  activity?: Pick<CollectResult, "repos" | "days">;
  terms?: CollectResult["terms"];
  sourceProblems: string[];
  elsewhereLeftOut?: true;
}> {
  const { config } = input;
  if (config.sources.length === 0) return { sourceProblems: [] };
  const emails = (env.TALLIED_EMAILS ?? "")
    .split(/[,\n]/)
    .map((email) => email.trim())
    .filter((email) => email !== "");
  const sources = config.sources.map((source) => ({
    label: source.label,
    secret: source.secret,
    token: env[source.secret] ?? "",
    ownerLogin: env[`${source.secret}_OWNER`]?.trim() || undefined,
  }));
  maskAll([...sources.flatMap((s) => [s.token, s.ownerLogin ?? ""]), ...emails], wf.setSecret);
  const missing = sources.filter((source) => source.token === "");
  if (missing.length > 0) {
    return {
      sourceProblems: missing.map(
        (source) => `source ${source.label}: ${source.secret} isn't set; add it to the read step's env`,
      ),
    };
  }
  try {
    const result = await (outside.collect ?? collect)({
      config,
      sources: sources.map(({ label, token, ownerLogin }) => ({ label, token, ownerLogin })),
      emails,
      talliedOwner: input.talliedOwner,
      now,
    });
    maskAll(
      [...privateTerms(result), ...result.terms.unnamedOwners.flatMap((owner) => [owner.login, owner.nodeId ?? ""])],
      wf.setSecret,
    );
    return {
      activity: activityOf(result),
      terms: result.terms,
      sourceProblems: [...result.problems],
      ...(result.elsewhereLeftOut === true ? { elsewhereLeftOut: true } : {}),
    };
  } catch (error) {
    if (error instanceof SourceError) return { sourceProblems: [error.message] };
    // The error's class is set by code, never by outside data, so it can be named; its message can't.
    const kind = errorKind(error);
    throw new Error(`Collecting from the sources failed unexpectedly${kind}; nothing was written.`);
  }
}

/**
 * Fonts for other scripts, downloaded from google/fonts at the pinned commit into a folder of this run's own inside the
 * runner's temp folder, and checked against their pins (render-cards' remote.ts). The folder is made on every read and
 * never removed: the runner clears its temp folder after each job.
 */
async function remoteFonts(env: NodeJS.ProcessEnv): Promise<RemoteSource> {
  const dir = await mkdtemp(join(env.RUNNER_TEMP || tmpdir(), "tallied-fonts-"));
  return githubSource({ cacheDir: pathToFileURL(`${dir}${sep}`) });
}

/**
 * The address GitHub gives a Pages site by default, for when the Pages API gave none (a first run, before Pages is
 * on) or the baseline failed: https://<owner>.github.io/<repo>/, or the root for a repo named <owner>.github.io. It assumes github.com: on
 * GitHub Enterprise Server the snippet's address is right only once the Pages API gives one.
 */
export function pagesAddress(repository: string): string {
  const [owner = "", name = ""] = repository.toLowerCase().split("/");
  return name === `${owner}.github.io`
    ? `https://${name}/`
    : `https://${owner}.github.io/${repository.split("/")[1] ?? ""}/`;
}

/**
 * The run's event payload, or undefined when there's none to read. Then no default branch is known, so nothing is
 * approved, and approvalRefusal says so in the summary.
 */
async function readEvent(path: string | undefined): Promise<unknown> {
  if (path === undefined || path === "") return undefined;
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    return undefined;
  }
}

interface WriteInputs {
  readonly outDir: string;
  readonly token: string;
  readonly repository: string;
}

async function write(wf: Workflow, env: NodeJS.ProcessEnv, now: Date, inputs: WriteInputs): Promise<void> {
  const server = env.GITHUB_SERVER_URL ?? "https://github.com";
  const result = await writeBranch({
    filesDir: inputs.outDir,
    remote: `${server}/${inputs.repository}.git`,
    ...(inputs.token === "" ? {} : { token: inputs.token }),
    date: now.toISOString().slice(0, 10),
  });
  wf.info(result.changed ? `Committed ${result.commit} to the tallied branch.` : "Nothing changed; no commit.");
}
