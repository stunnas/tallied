// Runs the committed bundle the way GitHub runs it: under Node, with inputs as INPUT_* variables. It checks `read` on
// the template's config and on a broken one, then `write` against a bare repo in a temporary folder, and fails on
// anything unexpected. Node 24 runs this file as it is (it strips the types).
//
// Usage: node packages/action/scripts/smoke.ts
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const bundle = resolve("packages/action/dist/index.js");
const templateConfig = resolve("template/tallied.yml");
const root = mkdtempSync(join(tmpdir(), "tallied-smoke-"));

interface Step {
  readonly ok: boolean;
  readonly output: string;
}

/** Runs the bundle as one step; output is stdout and stderr together, as the step's log shows them. */
function step(inputs: Record<string, string>, extraEnv: Record<string, string> = {}): Step {
  const env: Record<string, string> = { PATH: process.env.PATH ?? "", HOME: root, ...extraEnv };
  for (const [name, value] of Object.entries(inputs)) env[`INPUT_${name.toUpperCase()}`] = value;
  try {
    const output = execFileSync(process.execPath, [bundle], { cwd: root, env, encoding: "utf8", stdio: "pipe" });
    return { ok: true, output };
  } catch (error) {
    const e = error as { stdout?: string; stderr?: string };
    return { ok: false, output: `${e.stdout ?? ""}${e.stderr ?? ""}` };
  }
}

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`Smoke test failed: ${message}`);
}

try {
  const out = join(root, "out");
  const owner = { GITHUB_REPOSITORY_OWNER: "octo-cat" };

  // A broken config: the step fails, writes nothing, and names the place without echoing the value.
  const broken = join(root, "broken.yml");
  writeFileSync(broken, readFileSync(templateConfig, "utf8").replace("label: s1", "label: acme-client"));
  const bad = step({ command: "read", config: broken, "out-dir": out }, owner);
  check(!bad.ok, "read passed a broken config");
  check(!existsSync(out), "read wrote files for a broken config");
  check(bad.output.includes("/sources/0/label"), `read didn't say where the config broke: ${bad.output}`);
  check(!bad.output.includes("acme-client"), "read echoed a config value into the log");

  const good = step({ command: "read", config: templateConfig, "out-dir": out }, owner);
  check(good.ok, `read failed on the template config: ${good.output}`);
  const file: { schemaVersion?: unknown; generatedAt?: unknown } = JSON.parse(
    readFileSync(join(out, "tallied.json"), "utf8"),
  );
  check(/^\d+\.\d+\.\d+$/.test(String(file.schemaVersion)), "tallied.json has no schemaVersion");
  check(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(String(file.generatedAt)), "tallied.json has no generatedAt");

  const remote = join(root, "remote.git");
  execFileSync("git", ["init", "--quiet", "--bare", remote]);
  const repo = { GITHUB_SERVER_URL: `file://${root}`, GITHUB_REPOSITORY: "remote" };
  // A token is masked before anything else is logged, and appears nowhere but in its own add-mask line.
  const token = "ghs_smokeTestToken1234567890";
  const first = step({ command: "write", "out-dir": out, token }, repo);
  check(first.ok && first.output.includes("Committed"), `the first write didn't commit: ${first.output}`);
  check(first.output.startsWith(`::add-mask::${token}`), "write didn't mask the token first");
  check(first.output.split(token).length === 2, "the token appears in the log outside its add-mask line");
  const again = step({ command: "write", "out-dir": out }, repo);
  check(again.ok && again.output.includes("Nothing changed"), `a repeat write committed: ${again.output}`);
  const tree = execFileSync("git", ["-C", remote, "ls-tree", "--name-only", "tallied"], { encoding: "utf8" });
  check(tree.trim() === "tallied.json", `the tallied branch holds ${JSON.stringify(tree)}`);

  const noRepo = step({ command: "write", "out-dir": out });
  check(!noRepo.ok && noRepo.output.includes("GITHUB_REPOSITORY isn't set"), "write ran without GITHUB_REPOSITORY");
  const unknown = step({ command: "nope", "out-dir": out });
  check(!unknown.ok && unknown.output.includes("Unknown command"), "an unknown command didn't fail the step");
  console.log(`Smoke test passed under Node ${process.version}.`);
} finally {
  rmSync(root, { recursive: true, force: true });
}
