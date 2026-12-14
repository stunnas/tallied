import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { judgeAge, MAX_HOURS } from "./age.ts";

const NOW = new Date("2026-12-14T14:00:00Z");
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();

describe("judgeAge", () => {
  test("up to the limit is fresh, and just past it isn't, saying where to look", () => {
    expect(judgeAge(hoursAgo(MAX_HOURS), NOW)).toEqual({ ok: true, hours: MAX_HOURS });
    const stale = judgeAge(hoursAgo(MAX_HOURS + 0.1), NOW);
    expect(stale.ok ? "" : stale.problem).toContain(`36 hours old, more than ${MAX_HOURS}`);
    expect(stale.ok ? "" : stale.problem).toContain("Actions tab");
  });

  test("no usable time, or one in the future past an hour's drift, fails", () => {
    for (const value of [undefined, 7, "yesterday"])
      expect(judgeAge(value, NOW)).toEqual({ ok: false, problem: "tallied.json has no readable generatedAt." });
    expect(judgeAge(hoursAgo(-0.5), NOW)).toEqual({ ok: true, hours: 0 });
    expect(judgeAge(hoursAgo(-1), NOW).ok).toBe(true);
    expect(judgeAge(hoursAgo(-2), NOW)).toEqual({ ok: false, problem: "tallied.json's generatedAt is in the future." });
  });
});

describe("the alarm's sparse checkout", () => {
  // .github/workflows/freshness.yml checks out only the script and what it imports, and installs nothing, so every
  // file the script loads must be listed there, and none of them may import anything else.
  const repo = new URL("../../../", import.meta.url);
  const read = (path: string) => readFileSync(new URL(path, repo), "utf8");
  const imports = (path: string) => [...read(path).matchAll(/^import .* from "([^"]+)";$/gm)].map((m) => m[1] ?? "");

  test("lists every file the script imports, and those import nothing", () => {
    const workflow = read(".github/workflows/freshness.yml");
    const listed = [...workflow.matchAll(/^ {12}(packages\/\S+)$/gm)].map((m) => m[1]);
    expect(imports("packages/action/scripts/freshness.ts")).toEqual(["../src/age.ts"]);
    expect(listed).toEqual(["packages/action/scripts/freshness.ts", "packages/action/src/age.ts"]);
    expect(imports("packages/action/src/age.ts")).toEqual([]);
  });
});
