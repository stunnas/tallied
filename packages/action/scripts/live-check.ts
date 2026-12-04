// Runs the weekly live check (src/live-check.ts) with the workflow's own token, writes its summary to the job
// summary, and fails the step on any problem. Only .github/workflows/live-check.yml runs it, on a schedule or by hand.
//
// Usage: GITHUB_TOKEN=… bun packages/action/scripts/live-check.ts
import { appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { liveCheck } from "../src/live-check.ts";

const token = process.env.GITHUB_TOKEN ?? "";
if (token === "") {
  console.error("GITHUB_TOKEN isn't set.");
  process.exit(1);
}

const result = await liveCheck({
  configText: readFileSync(resolve("template/tallied.yml"), "utf8"),
  token,
  now: new Date(),
});
const summaryPath = process.env.GITHUB_STEP_SUMMARY;
if (summaryPath !== undefined && summaryPath !== "") appendFileSync(summaryPath, result.summary);
console.log(result.summary);
process.exit(result.problems.length === 0 ? 0 : 1);
