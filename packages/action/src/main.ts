// The Action's work, started by entry.ts. It reads the step's inputs and runs one command:
//
// - `read`: reads the config, publishes, runs the leak test, the card check and the data file's size limit, and
//   writes the files to `out-dir` only when every check passes. The workflow then uploads that folder.
// - `write`: commits the files in `out-dir`, downloaded from the `read` job, to the `tallied` branch.
//
// It uses Node's built-in modules only, no Bun APIs, so the bundle runs on the runner's own Node.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { maskAll, privateTerms } from "./mask.ts";
import { readRun } from "./read-run.ts";
import { type Workflow, workflow } from "./workflow.ts";
import { writeBranch } from "./write-branch.ts";

export async function main(wf: Workflow = workflow(), env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const command = wf.getInput("command", true);
  const outDir = resolve(wf.getInput("out-dir", true));
  if (command === "read") return read(wf, env, wf.getInput("config", true), outDir);
  if (command === "write") return write(wf, env, outDir, wf.getInput("token"));
  throw new Error(`Unknown command "${command}": use read or write.`);
}

async function read(wf: Workflow, env: NodeJS.ProcessEnv, configPath: string, outDir: string): Promise<void> {
  const result = readRun({
    configText: await readFile(configPath, "utf8"),
    configName: configPath,
    now: new Date(),
    talliedOwner: env.GITHUB_REPOSITORY_OWNER ?? "",
  });
  // Masked before anything about the run is logged, so a failed check can't print a private name either.
  if (result.collected !== undefined) maskAll(privateTerms(result.collected), wf.setSecret);
  if (!result.ok) {
    for (const problem of result.problems) wf.error(problem);
    throw new Error(`Nothing was written: ${result.problems.length} problem(s) found.`);
  }
  for (const file of result.files) {
    const target = resolve(outDir, file.path);
    // Output paths come from Tallied's own code; this stops one from ever landing outside the folder.
    if (!target.startsWith(outDir + sep)) throw new Error("An output path points outside out-dir.");
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, file.text);
  }
  wf.info(`Wrote ${result.files.length} file(s); every check passed.`);
}

async function write(wf: Workflow, env: NodeJS.ProcessEnv, filesDir: string, token: string): Promise<void> {
  if (token !== "") wf.setSecret(token);
  const server = env.GITHUB_SERVER_URL ?? "https://github.com";
  const repository = env.GITHUB_REPOSITORY ?? "";
  if (repository === "") throw new Error("GITHUB_REPOSITORY isn't set.");
  const result = await writeBranch({
    filesDir,
    remote: `${server}/${repository}.git`,
    ...(token === "" ? {} : { token }),
    date: new Date().toISOString().slice(0, 10),
  });
  wf.info(result.changed ? `Committed ${result.commit} to the tallied branch.` : "Nothing changed; no commit.");
}
