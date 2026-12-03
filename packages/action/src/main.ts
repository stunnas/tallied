// The Action's work, started by entry.ts. It reads the step's inputs and runs one command:
//
// - `read`: reads the config and the deployed baseline, applies the widening gate, publishes, runs the leak test, the
//   card check and the data file's size limit, and writes the files to `out-dir` only when every check passes. The
//   workflow then uploads that folder. The job summary lists what was approved or is waiting.
// - `write`: commits the files in `out-dir`, downloaded from the `read` job, to the `tallied` branch.
//
// It uses Node's built-in modules only, no Bun APIs, so the bundle runs on the runner's own Node.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { type ApprovalInput, approvalRefusal, approvesWidening, defaultBranchOf } from "./approval.ts";
import { fetchBaseline } from "./baseline.ts";
import { maskAll, privateTerms } from "./mask.ts";
import { readRun } from "./read-run.ts";
import { type Workflow, workflow } from "./workflow.ts";
import { writeBranch } from "./write-branch.ts";

/** What main reaches outside the process through, so tests can stand in for it. */
export interface Outside {
  readonly fetch?: typeof fetch;
  readonly now?: () => Date;
}

export async function main(
  wf: Workflow = workflow(),
  env: NodeJS.ProcessEnv = process.env,
  outside: Outside = {},
): Promise<void> {
  const command = wf.getInput("command", true);
  const outDir = resolve(wf.getInput("out-dir", true));
  const token = wf.getInput("token");
  if (token !== "") wf.setSecret(token);
  const repository = env.GITHUB_REPOSITORY ?? "";
  if (repository === "") throw new Error("GITHUB_REPOSITORY isn't set.");
  const now = outside.now ?? (() => new Date());
  if (command === "read")
    return read(wf, env, outside, now(), { configPath: wf.getInput("config", true), outDir, token, repository });
  if (command === "write") return write(wf, env, now(), { outDir, token, repository });
  throw new Error(`Unknown command "${command}": use read or write.`);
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
  const baseline = await fetchBaseline({
    apiUrl: env.GITHUB_API_URL ?? "https://api.github.com",
    repository: inputs.repository,
    token: inputs.token,
    cacheKey: env.GITHUB_RUN_ID ?? String(now.getTime()),
    ...(outside.fetch === undefined ? {} : { fetch: outside.fetch }),
  });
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
  const result = readRun({
    configText: await readFile(inputs.configPath, "utf8"),
    configName: inputs.configPath,
    now,
    talliedOwner: env.GITHUB_REPOSITORY_OWNER ?? "",
    approved: baseline.outcome === "found" ? baseline.file.settings : undefined,
    baseline: baseline.outcome === "found" ? { outcome: "found" } : baseline,
    approveWidening,
    ...(refusal === undefined ? {} : { approvalRefusal: refusal }),
  });
  // Masked before anything about the run is logged, so a failed check can't print a private name either.
  if (result.collected !== undefined) maskAll(privateTerms(result.collected), wf.setSecret);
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
