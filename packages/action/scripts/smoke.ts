// Runs the committed bundle the way GitHub runs it: under Node, with inputs as INPUT_* variables and a local server
// standing in for the Pages API. It checks `read` on
// a broken config, without a token, then on the template's config as a scheduled run (the source waits for approval,
// and the cards are drawn),
// as a scheduled run with the box ticked and as a re-run with it ticked (still nothing approved), and as a new run the owner approved by hand on the default branch, which must then
// read the source and so stops on its unset token (the smoke test never calls GitHub). Then it runs `write` against a bare repo in a
// temporary folder, and checks that a missing GITHUB_REPOSITORY and an unknown command fail the step. Node 24 runs
// this file as it is (it strips the types).
//
// Usage: node packages/action/scripts/smoke.ts
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const bundle = resolve("packages/action/dist/index.js");
const templateConfig = resolve("template/tallied.yml");
const root = mkdtempSync(join(tmpdir(), "tallied-smoke-"));

interface Step {
  readonly ok: boolean;
  readonly output: string;
}

/**
 * Runs the bundle as one step; output is stdout and stderr together, as the step's log shows them. It runs
 * asynchronously, so the local Pages server below can answer while the step waits on it.
 */
function step(inputs: Record<string, string>, extraEnv: Record<string, string> = {}): Promise<Step> {
  const env: Record<string, string> = { PATH: process.env.PATH ?? "", HOME: root, ...extraEnv };
  for (const [name, value] of Object.entries(inputs)) env[`INPUT_${name.toUpperCase()}`] = value;
  return new Promise((done) => {
    execFile(process.execPath, [bundle], { cwd: root, env, encoding: "utf8" }, (error, stdout, stderr) => {
      done({ ok: error === null, output: `${stdout}${stderr}` });
    });
  });
}

// Stands in for GitHub's API: this repo has no Pages site yet, so a run has no baseline.
const api = createServer((request, response) => {
  response.writeHead(request.url === "/repos/octo-cat/stats/pages" ? 404 : 500).end();
});
await new Promise<void>((listening) => api.listen(0, "127.0.0.1", listening));
const apiUrl = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;

function settingsIn(dir: string): { sources?: unknown } {
  const file: { schemaVersion?: unknown; generatedAt?: unknown; settings?: { sources?: unknown } } = JSON.parse(
    readFileSync(join(dir, "tallied.json"), "utf8"),
  );
  check(/^\d+\.\d+\.\d+$/.test(String(file.schemaVersion)), "tallied.json has no schemaVersion");
  check(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(String(file.generatedAt)), "tallied.json has no generatedAt");
  return file.settings ?? {};
}

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`Smoke test failed: ${message}`);
}

try {
  const out = join(root, "out");
  const summary = join(root, "summary.md");
  const token = "ghs_smokeTestToken1234567890";
  const run = {
    GITHUB_REPOSITORY_OWNER: "octo-cat",
    GITHUB_REPOSITORY: "octo-cat/stats",
    GITHUB_API_URL: apiUrl,
    GITHUB_STEP_SUMMARY: summary,
  };
  const scheduled = { ...run, GITHUB_EVENT_NAME: "schedule", GITHUB_TRIGGERING_ACTOR: "octo-cat" };
  const event = join(root, "event.json");
  writeFileSync(event, JSON.stringify({ repository: { default_branch: "main" } }));
  const byHand = {
    ...run,
    GITHUB_EVENT_NAME: "workflow_dispatch",
    GITHUB_TRIGGERING_ACTOR: "octo-cat",
    GITHUB_REF: "refs/heads/main",
    GITHUB_RUN_ATTEMPT: "1",
    GITHUB_EVENT_PATH: event,
  };

  // A broken config: the step fails, writes nothing, and names the place without echoing the value.
  const broken = join(root, "broken.yml");
  writeFileSync(broken, readFileSync(templateConfig, "utf8").replace("label: s1", "label: acme-client"));
  const bad = await step({ command: "read", config: broken, "out-dir": out, token }, scheduled);
  check(!bad.ok, "read passed a broken config");
  check(!existsSync(out), "read wrote files for a broken config");
  check(bad.output.includes("/sources/0/label"), `read didn't say where the config broke: ${bad.output}`);
  check(!bad.output.includes("acme-client"), "read echoed a config value into the log");

  const noToken = await step({ command: "read", config: templateConfig, "out-dir": out }, scheduled);
  check(!noToken.ok && noToken.output.includes("read needs the token input"), "read ran without a token");

  // A scheduled run with no baseline: the new source waits, and the summary says so by its place in the config.
  const waiting = await step({ command: "read", config: templateConfig, "out-dir": out, token }, scheduled);
  check(waiting.ok, `a scheduled read failed: ${waiting.output}`);
  check(waiting.output.startsWith(`::add-mask::${token}`), "read didn't mask the token first");
  check(JSON.stringify(settingsIn(out).sources) === "[]", "a scheduled run published a source nobody approved");
  check(readFileSync(summary, "utf8").includes("/sources/0: a new source"), "the summary doesn't list the source");
  check(waiting.output.includes("waiting for approval"), "the log doesn't point to the waiting change");
  // The bundle finds the fonts render-cards keeps from dist/, and draws every card with them.
  const profile = join(out, "cards", "profile.svg");
  check(existsSync(profile) && readFileSync(profile, "utf8").includes("data:font/"), "the profile card wasn't drawn");
  const dashboard = join(out, "dashboard", "index.html");
  check(
    existsSync(dashboard) && !waiting.output.includes("The dashboard wasn't published"),
    "the dashboard wasn't published beside the cards",
  );
  check(
    readFileSync(join(out, "index.html"), "utf8").includes('url=dashboard/"'),
    "the site's root page, which opens the dashboard, wasn't published",
  );
  check(readFileSync(summary, "utf8").includes("<img src="), "the summary doesn't end with the README snippet");

  // The box ticked on a scheduled run or a re-run does nothing; ticked by the owner on a new run by hand, it approves
  // the source, so the run reads it and stops on its unset token.
  const ticked = await step(
    { command: "read", config: templateConfig, "out-dir": out, token, approve: "true" },
    scheduled,
  );
  check(ticked.ok && JSON.stringify(settingsIn(out).sources) === "[]", "a scheduled run approved a change");
  const rerun = await step(
    { command: "read", config: templateConfig, "out-dir": out, token, approve: "true" },
    { ...byHand, GITHUB_RUN_ATTEMPT: "2" },
  );
  check(rerun.ok && JSON.stringify(settingsIn(out).sources) === "[]", "a re-run approved a change");
  const approved = await step(
    { command: "read", config: templateConfig, "out-dir": out, token, approve: "true" },
    byHand,
  );
  check(!approved.ok, "the owner's approved run published without reading its source");
  check(
    approved.output.includes("source s1: TALLIED_SOURCE_1 isn't set; add it to the read step's env"),
    `the approved run didn't say which token is missing: ${approved.output}`,
  );

  const remote = join(root, "remote.git");
  execFileSync("git", ["init", "--quiet", "--bare", remote]);
  const repo = { GITHUB_SERVER_URL: `file://${root}`, GITHUB_REPOSITORY: "remote" };
  // A token is masked before anything else is logged, and appears nowhere but in its own add-mask line.
  const first = await step({ command: "write", "out-dir": out, token }, repo);
  check(first.ok && first.output.includes("Committed"), `the first write didn't commit: ${first.output}`);
  check(first.output.startsWith(`::add-mask::${token}`), "write didn't mask the token first");
  check(first.output.split(token).length === 2, "the token appears in the log outside its add-mask line");
  const again = await step({ command: "write", "out-dir": out }, repo);
  check(again.ok && again.output.includes("Nothing changed"), `a repeat write committed: ${again.output}`);
  const tree = execFileSync("git", ["-C", remote, "ls-tree", "--name-only", "tallied"], { encoding: "utf8" });
  check(
    tree.trim() === "cards\ndashboard\nindex.html\ntallied.json",
    `the tallied branch holds ${JSON.stringify(tree)}`,
  );

  const noRepo = await step({ command: "write", "out-dir": out });
  check(!noRepo.ok && noRepo.output.includes("GITHUB_REPOSITORY isn't set"), "write ran without GITHUB_REPOSITORY");
  const unknown = await step({ command: "nope", "out-dir": out }, repo);
  check(!unknown.ok && unknown.output.includes("Unknown command"), "an unknown command didn't fail the step");
  console.log(`Smoke test passed under Node ${process.version}.`);
} finally {
  api.close();
  rmSync(root, { recursive: true, force: true });
}
