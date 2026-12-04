// Runs the live check (src/live-check.ts), writes its summary to the job summary when there is one, and fails on any
// problem. .github/workflows/live-check.yml runs it weekly with the workflow's own token. It can also run locally with
// a token that sees no private repo; it stops before reading anything when GitHub lists one for the token, or
// doesn't answer.
//
// Usage: GITHUB_TOKEN=… bun packages/action/scripts/live-check.ts
import { appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { liveCheck } from "../src/live-check.ts";

const CONFIG = "template/tallied.yml";

const token = process.env.GITHUB_TOKEN ?? "";
if (token === "") {
  console.error("GITHUB_TOKEN isn't set.");
  process.exit(1);
}

const result = await liveCheck({
  configText: readFileSync(resolve(CONFIG), "utf8"),
  configName: CONFIG,
  token,
  now: new Date(),
});
const summaryPath = process.env.GITHUB_STEP_SUMMARY;
if (summaryPath !== undefined && summaryPath !== "") appendFileSync(summaryPath, result.summary);
console.log(result.summary);
process.exit(result.problems.length === 0 ? 0 : 1);
