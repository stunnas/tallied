// Each standard scenario builds, and git reports exactly the history its spec describes, so metric tests can trust it.
import { afterAll, describe, expect, test } from "bun:test";
import { skippedPath } from "@tallied/core";
import { type BuiltRepo, buildRepo, utcAsZ } from "./git-repo.ts";
import { SCENARIOS, type ScenarioName } from "./scenarios.ts";

const repos = new Map<ScenarioName, BuiltRepo>();
async function repo(name: ScenarioName): Promise<BuiltRepo> {
  const existing = repos.get(name);
  if (existing !== undefined) return existing;
  const built = await buildRepo(SCENARIOS[name].spec);
  repos.set(name, built);
  return built;
}
afterAll(async () => {
  await Promise.all([...repos.values()].map((r) => r.remove()));
});

/** One row per commit, oldest first: subject, author email, author date with offset, and lines added/removed per file. */
function history(
  r: BuiltRepo,
): { subject: string; email: string; date: string; files: Record<string, [number, number]> }[] {
  const out = utcAsZ(r.git("log", "--reverse", "--numstat", "--format=@@%s|%ae|%aI", "--first-parent", "main"));
  return out
    .split("@@")
    .filter((block) => block.trim() !== "")
    .map((block) => {
      const [head = "", ...lines] = block.trim().split("\n");
      const [subject = "", email = "", date = ""] = head.split("|");
      const files: Record<string, [number, number]> = {};
      for (const line of lines.filter((l) => l.trim() !== "")) {
        const [added = "", removed = "", path = ""] = line.split("\t");
        files[path] = [Number(added), Number(removed)];
      }
      return { subject, email, date, files };
    });
}

describe("scenario fixtures", () => {
  test.each(Object.keys(SCENARIOS) as ScenarioName[])("%s builds with one commit per spec entry", async (name) => {
    const r = await repo(name);
    expect(r.shas).toHaveLength(SCENARIOS[name].spec.commits.length);
    expect(new Set(r.shas).size).toBe(r.shas.length);
  });

  test("authorship: who wrote each commit, and the co-author trailers", async () => {
    const r = await repo("authorship");
    expect(history(r).map((c) => [c.email, Object.values(c.files)[0]])).toEqual([
      ["octo@work.example.com", [10, 0]],
      ["octo@home.example.com", [20, 0]],
      ["1234567+octo-cat@users.noreply.github.com", [30, 0]],
      ["mona@example.com", [40, 0]],
      ["mona@example.com", [50, 0]],
      ["octo@work.example.com", [60, 0]],
    ]);
    // One entry per commit, oldest first, so a trailer on the wrong commit fails.
    const trailers = r.git("log", "--reverse", "--format=%(trailers:key=Co-authored-by,valueonly,separator=;)%x00");
    expect(
      trailers
        .split("\0")
        .map((t) => t.trim())
        .slice(0, -1),
    ).toEqual(["", "", "", "", "Octo Cat <octo@work.example.com>", "Mona Lisa <mona@example.com>"]);
  });

  test("timeZones: dates keep their offsets, and the rebased commit's committer date is later", async () => {
    const r = await repo("timeZones");
    expect(history(r).map((c) => c.date)).toEqual([
      "2026-03-02T00:30:00+09:00",
      "2026-03-01T23:30:00-08:00",
      "2026-03-03T09:00:00Z",
    ]);
    expect(utcAsZ(r.git("log", "-1", "--format=%cI")).trim()).toBe("2026-03-05T09:00:00Z");
  });

  test("noise: every kind of file lands in one commit with its exact line count", async () => {
    const [commit] = history(await repo("noise"));
    expect(commit?.files).toEqual({
      "bun.lock": [300, 0],
      "dist/app.min.js": [800, 0],
      "docs/guide.md": [9, 0],
      "package-lock.json": [400, 0],
      "pnpm-lock.yaml": [600, 0],
      "src/app.ts": [12, 0],
      "vendor/lib.js": [700, 0],
      "yarn.lock": [500, 0],
    });
  });

  test("merges: main's first-parent history is base then the merge, which has two parents", async () => {
    const r = await repo("merges");
    expect(history(r).map((c) => c.subject)).toEqual(["chore: base", "Merge branch 'feature'"]);
    expect(r.git("log", "-1", "--format=%P").trim().split(" ")).toHaveLength(2);
    expect(r.git("rev-list", "--count", "--no-merges", "main").trim()).toBe("3");
  });

  test("bots: the bot commits carry GitHub's real bot names and noreply addresses", async () => {
    const r = await repo("bots");
    expect(r.git("log", "--reverse", "--format=%an <%ae> / %cn").trim().split("\n")).toEqual([
      "Octo Cat <octo@work.example.com> / Octo Cat",
      "dependabot[bot] <49699333+dependabot[bot]@users.noreply.github.com> / github-actions[bot]",
      "github-actions[bot] <41898282+github-actions[bot]@users.noreply.github.com> / github-actions[bot]",
      "Tallied <41898282+github-actions[bot]@users.noreply.github.com> / Tallied",
    ]);
  });

  test("imports: 5,000 and 5,001 added lines, then the 5,001 removed", async () => {
    const r = await repo("imports");
    expect(history(r).map((c) => Object.values(c.files)[0])).toEqual([
      [5000, 0],
      [5001, 0],
      [0, 5001],
    ]);
  });
});

describe("the noise scenario and core's path rules", () => {
  test("core skips its lockfiles, vendor/ and dist/, and counts src/ and docs/", () => {
    const files = Object.keys(SCENARIOS.noise.spec.commits[0].files);
    const counted = files.filter((path) => skippedPath(path) === undefined);
    expect(counted.sort()).toEqual(["docs/guide.md", "src/app.ts"]);
  });
});
