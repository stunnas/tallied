import { describe, expect, test } from "bun:test";
import { MAX_CONFIG_BYTES } from "@tallied/core/read-config";
import { BRANCH as DATA_BRANCH } from "../../action/src/write-branch.ts";
import type { Mark } from "./settings-marks.ts";
import { branchName, fromBase64, SAVE_READ_LIMIT, saveAsPullRequest, toBase64 } from "./settings-save.ts";

const SITE = { owner: "octo-cat", repo: "stats" };
// Made up, and built at run time so no secret scanner mistakes it for a real token.
const TOKEN = `ghu_${"Test".repeat(8)}`;
const REPO = "https://api.github.com/repos/octo-cat/stats";
const ORIGINAL = "# My settings ✓\nschemaVersion: 0.10.0\n";
const NOW = new Date(Date.UTC(2026, 11, 10, 9, 8, 7));
const COMMIT = "c0ffee".padEnd(40, "0");
const BRANCH = "tallied-settings-20261210-090807";

interface Call {
  readonly method: string;
  readonly url: string;
  readonly path: string;
  readonly body: unknown;
  readonly auth: string | undefined;
  readonly init: RequestInit;
}

/** What one step answers instead of the usual: a status, a body, or a throw. */
type Override = number | "throw" | { readonly body: string };

/** A GitHub holding `content` as tallied.yml on `base`; `steps` makes a step (by method and path) answer otherwise. */
function github(content = ORIGINAL, steps: Record<string, Override> = {}, base = "main") {
  const calls: Call[] = [];
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const path = url.replace(REPO, "");
    const headers = init.headers as Record<string, string>;
    calls.push({
      method,
      url,
      path,
      body: init.body === undefined ? undefined : JSON.parse(String(init.body)),
      auth: headers.authorization,
      init,
    });
    const key = `${method} ${path}`;
    const override = Object.entries(steps).find(([at]) => key.startsWith(at))?.[1];
    if (override === "throw") throw new Error("offline");
    if (typeof override === "number") return new Response("", { status: override });
    if (override !== undefined) return new Response(override.body);
    const answers: Record<string, unknown> = {
      "GET ": { default_branch: base },
      [`GET /git/ref/heads/${base}`]: { object: { sha: COMMIT } },
      [`GET /contents/tallied.yml?ref=${COMMIT}`]: {
        sha: "filesha",
        content: toBase64(content).replace(/(.{60})/g, "$1\n"),
      },
      "POST /git/refs": {},
      "PUT /contents/tallied.yml": {},
      "POST /pulls": { html_url: "https://github.com/octo-cat/stats/pull/7" },
      [`DELETE /git/refs/heads/${BRANCH}`]: {},
    };
    return key in answers ? Response.json(answers[key]) : new Response("unexpected", { status: 500 });
  }) as unknown as typeof fetch;
  return { calls, fetcher };
}

const request = (text = `${ORIGINAL}timezone: Europe/Berlin\n`, marks: readonly Mark[] = []) => ({
  site: SITE,
  token: TOKEN,
  original: ORIGINAL,
  text,
  now: NOW,
  marks,
});
const steps = (calls: readonly Call[]) => calls.map((call) => `${call.method} ${call.path}`);
const problemOf = (result: Awaited<ReturnType<typeof saveAsPullRequest>>) => (result.ok ? "" : result.problem);

describe("saving Settings' draft", () => {
  test("reads the branch's commit and the file at it, then makes a branch, commits tallied.yml and opens a pull request", async () => {
    const gh = github();
    expect(await saveAsPullRequest(request(), gh.fetcher)).toEqual({
      ok: true,
      url: "https://github.com/octo-cat/stats/pull/7",
    });
    expect(steps(gh.calls)).toEqual([
      "GET ",
      "GET /git/ref/heads/main",
      `GET /contents/tallied.yml?ref=${COMMIT}`,
      "POST /git/refs",
      "PUT /contents/tallied.yml",
      "POST /pulls",
    ]);
    const [, , , ref, put, pull] = gh.calls;
    expect(ref?.body).toEqual({ ref: `refs/heads/${BRANCH}`, sha: COMMIT });
    const commit = put?.body as { content: string; sha: string; branch: string };
    expect(fromBase64(commit.content)).toBe(`${ORIGINAL}timezone: Europe/Berlin\n`);
    expect([commit.sha, commit.branch]).toEqual(["filesha", BRANCH]);
    expect(pull?.body).toMatchObject({ head: BRANCH, base: "main" });
    // The token goes to this repo on api.github.com with every call, and nowhere else, following no redirect.
    expect(gh.calls.every((call) => call.auth === `Bearer ${TOKEN}` && call.url.startsWith(REPO))).toBe(true);
    expect(gh.calls.every((call) => call.init.redirect === "error" && call.init.cache === "no-store")).toBe(true);
  });

  test("puts the draft's marks in the pull request's text, under each mark's heading", async () => {
    const gh = github();
    const marks: Mark[] = [
      {
        kind: "less",
        setting: "exclude",
        path: "docs/**",
        text: "Excluded paths: docs/** added, its lines are left out",
      },
    ];
    expect((await saveAsPullRequest(request(undefined, marks), gh.fetcher)).ok).toBe(true);
    const pull = gh.calls.at(-1)?.body as { body?: unknown } | undefined;
    const body = String(pull?.body);
    expect(body).toContain("### Shows less on the next run\n\n- Excluded paths: `docs/**` added");
  });

  test("keeps a default branch's slashes in its ref's path", async () => {
    const gh = github(ORIGINAL, {}, "release/v2");
    expect((await saveAsPullRequest(request(), gh.fetcher)).ok).toBe(true);
    expect(steps(gh.calls)[1]).toBe("GET /git/ref/heads/release/v2");
  });

  test("writes nothing when tallied.yml changed on GitHub since the draft was opened", async () => {
    const gh = github("schemaVersion: 0.10.0\n# someone else's edit\n");
    const result = await saveAsPullRequest(request(), gh.fetcher);
    expect(problemOf(result)).toContain("changed on GitHub since Settings opened it");
    expect(gh.calls.filter((call) => call.method !== "GET")).toEqual([]);
  });

  test("a sign-in that ends says the draft wasn't saved, and signs the page out", async () => {
    const result = await saveAsPullRequest(request(), github(ORIGINAL, { "POST /git/refs": 401 }).fetcher);
    expect(result).toEqual({
      ok: false,
      problem:
        "Your sign-in ended before Settings could save, so the draft wasn't saved. Sign in again to edit Settings.",
      signedOut: true,
    });
  });

  test("each other failure says what to do, names no value, and writes nothing after the step that failed", async () => {
    for (const [at, override, problem] of [
      ["GET /git/ref", 404, "GitHub refused reading the default branch: check the sign-in App is installed"],
      ["POST /git/refs", 403, "GitHub refused making the branch: check the sign-in App can write"],
      ["GET /contents", "throw", "GitHub couldn't be reached"],
      ["GET ", { body: "<html>" }, "GitHub's answer to reading the repo wasn't readable"],
      ["GET ", { body: "{}" }, "GitHub didn't say which branch is the repo's default"],
      ["GET /git/ref", { body: '{"object":{"sha":"not a sha"}}' }, "GitHub didn't give the default branch's commit"],
      ["GET /contents", { body: '{"sha":"filesha"}' }, "GitHub didn't give tallied.yml as a file"],
      [
        "GET /contents",
        { body: '{"sha":"filesha","content":"not base64!"}' },
        "GitHub's copy of tallied.yml wasn't readable",
      ],
    ] as const) {
      const gh = github(ORIGINAL, { [at]: override });
      const result = await saveAsPullRequest(request(), gh.fetcher);
      expect([at, problemOf(result).includes(problem)]).toEqual([at, true]);
      expect(problemOf(result)).not.toContain(TOKEN);
      expect([
        at,
        gh.calls.filter((call) => call.method !== "GET" && !`${call.method} ${call.path}`.startsWith(at)),
      ]).toEqual([at, []]);
    }
  });

  test("never deletes a branch it didn't make: one it couldn't create is left alone", async () => {
    for (const status of [403, 422]) {
      const gh = github(ORIGINAL, { "POST /git/refs": status });
      expect((await saveAsPullRequest(request(), gh.fetcher)).ok).toBe(false);
      expect([status, gh.calls.filter((call) => call.method === "DELETE")]).toEqual([status, []]);
    }
  });

  test("removes the branch it made when a later step fails, so a retry leaves none behind", async () => {
    for (const [at, override, problem] of [
      ["PUT /contents", 409, "GitHub answered 409 to committing tallied.yml"],
      ["POST /pulls", 422, "GitHub answered 422 to opening the pull request"],
      ["POST /pulls", { body: '{"html_url":"javascript:alert(1)"}' }, "gave no address for it on github.com"],
      ["POST /pulls", { body: '{"html_url":"https://evil.example/pull/7"}' }, "gave no address for it on github.com"],
    ] as const) {
      const gh = github(ORIGINAL, { [at]: override });
      const result = await saveAsPullRequest(request(), gh.fetcher);
      expect([at, problemOf(result).includes(problem)]).toEqual([at, true]);
      expect([at, steps(gh.calls).at(-1)]).toEqual([at, `DELETE /git/refs/heads/${BRANCH}`]);
      // Removed, so nothing is said about a branch left behind.
      expect(problemOf(result)).not.toContain("was left on GitHub");
    }
  });

  test("still says why it failed when removing the branch fails too, and names the branch left", async () => {
    const gh = github(ORIGINAL, { "PUT /contents": 500, "DELETE ": 500 });
    const problem = problemOf(await saveAsPullRequest(request(), gh.fetcher));
    expect(problem).toContain("GitHub answered 500 to committing tallied.yml");
    expect(problem).toContain(`The branch ${BRANCH} was left on GitHub: delete it there.`);
  });

  test("a sign-in that ends after the branch was made says so, and names the branch it couldn't remove", async () => {
    const result = await saveAsPullRequest(
      request(),
      github(ORIGINAL, { "PUT /contents": 401, "DELETE ": 401 }).fetcher,
    );
    expect(result.ok ? undefined : result.signedOut).toBe(true);
    expect(problemOf(result)).toBe(
      `Your sign-in ended before Settings could save, so the draft wasn't saved. Sign in again to edit Settings. The branch ${BRANCH} was left on GitHub: delete it there.`,
    );
  });

  test("saves a tallied.yml of the run's whole limit, and refuses a re-read larger than any it could have opened", async () => {
    const full = "#".repeat(MAX_CONFIG_BYTES);
    const ok = await saveAsPullRequest({ ...request(`${full}\n`), original: full }, github(full).fetcher);
    expect(ok.ok).toBe(true);
    const huge = github(ORIGINAL, {
      "GET /contents": { body: JSON.stringify({ sha: "filesha", content: "A".repeat(SAVE_READ_LIMIT) }) },
    });
    const result = await saveAsPullRequest(request(), huge.fetcher);
    expect(problemOf(result)).toBe("tallied.yml is larger than Settings reads.");
    expect(huge.calls.filter((call) => call.method !== "GET")).toEqual([]);
  });

  test("on an address that isn't github.io, asks nothing", async () => {
    const gh = github();
    const result = await saveAsPullRequest({ ...request(), site: { owner: undefined, repo: undefined } }, gh.fetcher);
    expect(result.ok).toBe(false);
    expect(gh.calls).toEqual([]);
  });
});

describe("the helpers", () => {
  test("a branch named by the time, in UTC", () => {
    expect(branchName(NOW)).toBe(BRANCH);
  });

  test("never a branch under the run's data branch, which git can't hold beside it", () => {
    // Every Tallied repo has the run's `tallied` branch (packages/action/src/write-branch.ts), and git refuses
    // `tallied/...` next to it: GitHub answers 422, so a save there could never make its branch.
    expect(branchName(NOW).startsWith(`${DATA_BRANCH}/`)).toBe(false);
  });

  test("base64 that keeps UTF-8 both ways, GitHub's line breaks included, and refuses what isn't", () => {
    const text = "é ✓ 漢字\n".repeat(20_000);
    expect(fromBase64(toBase64(text))).toBe(text);
    expect(fromBase64(toBase64("a: 1\n").replace(/(.{2})/g, "$1\n"))).toBe("a: 1\n");
    expect(fromBase64("not base64!")).toBeUndefined();
    // Bytes that aren't UTF-8.
    expect(fromBase64(btoa("\xff\xfe"))).toBeUndefined();
  });
});
