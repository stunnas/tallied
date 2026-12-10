import { describe, expect, test } from "bun:test";
import { branchName, fromBase64, saveAsPullRequest, toBase64 } from "./settings-save.ts";

const SITE = { owner: "octo-cat", repo: "stats" };
// Made up, and built at run time so no secret scanner mistakes it for a real token.
const TOKEN = `ghu_${"Test".repeat(8)}`;
const REPO = "https://api.github.com/repos/octo-cat/stats";
const ORIGINAL = "# My settings ✓\nschemaVersion: 0.9.0\n";
const NOW = new Date(Date.UTC(2026, 11, 10, 9, 8, 7));

interface Call {
  readonly method: string;
  readonly url: string;
  readonly body: unknown;
  readonly auth: string | undefined;
}

/** A GitHub holding `content` as tallied.yml on main; `fail` makes one step answer a status, or throw. */
function github(content = ORIGINAL, fail: { readonly at?: string; readonly status?: number | "throw" } = {}) {
  const calls: Call[] = [];
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const headers = init.headers as Record<string, string>;
    calls.push({
      method,
      url,
      body: init.body === undefined ? undefined : JSON.parse(String(init.body)),
      auth: headers.authorization,
    });
    const key = `${method} ${url.replace(REPO, "")}`;
    if (fail.at !== undefined && key.startsWith(fail.at)) {
      if (fail.status === "throw") throw new Error("offline");
      return new Response("", { status: fail.status ?? 500 });
    }
    if (key === "GET ") return Response.json({ default_branch: "main" });
    if (key === "GET /contents/tallied.yml?ref=main")
      return Response.json({ sha: "filesha", content: toBase64(content).replace(/(.{60})/g, "$1\n") });
    if (key === "GET /git/ref/heads/main") return Response.json({ object: { sha: "commitsha" } });
    if (key === "POST /git/refs") return Response.json({}, { status: 201 });
    if (key === "PUT /contents/tallied.yml") return Response.json({}, { status: 201 });
    if (key === "POST /pulls")
      return Response.json({ html_url: "https://github.com/octo-cat/stats/pull/7" }, { status: 201 });
    return new Response("unexpected", { status: 500 });
  }) as unknown as typeof fetch;
  return { calls, fetcher };
}

const request = (text = `${ORIGINAL}timezone: Europe/Berlin\n`) => ({
  site: SITE,
  token: TOKEN,
  original: ORIGINAL,
  text,
  now: NOW,
});

describe("saving Settings' draft", () => {
  test("makes a branch from the default branch, commits tallied.yml to it, and opens a pull request", async () => {
    const gh = github();
    expect(await saveAsPullRequest(request(), gh.fetcher)).toEqual({
      ok: true,
      url: "https://github.com/octo-cat/stats/pull/7",
    });
    expect(gh.calls.map((call) => `${call.method} ${call.url.replace(REPO, "")}`)).toEqual([
      "GET ",
      "GET /contents/tallied.yml?ref=main",
      "GET /git/ref/heads/main",
      "POST /git/refs",
      "PUT /contents/tallied.yml",
      "POST /pulls",
    ]);
    const [, , , ref, put, pull] = gh.calls;
    expect(ref?.body).toEqual({ ref: "refs/heads/tallied/settings-20261210-090807", sha: "commitsha" });
    const commit = put?.body as { content: string; sha: string; branch: string };
    expect(fromBase64(commit.content)).toBe(`${ORIGINAL}timezone: Europe/Berlin\n`);
    expect([commit.sha, commit.branch]).toEqual(["filesha", "tallied/settings-20261210-090807"]);
    expect(pull?.body).toMatchObject({ head: "tallied/settings-20261210-090807", base: "main" });
    // The token goes to api.github.com with every call, and nowhere else.
    expect(gh.calls.every((call) => call.auth === `Bearer ${TOKEN}` && call.url.startsWith(REPO))).toBe(true);
  });

  test("writes nothing when tallied.yml changed on GitHub since the draft was opened", async () => {
    const gh = github("schemaVersion: 0.9.0\n# someone else's edit\n");
    const result = await saveAsPullRequest(request(), gh.fetcher);
    expect(result).toMatchObject({ ok: false, signedOut: false });
    expect(result.ok ? "" : result.problem).toContain("changed on GitHub since Settings opened it");
    expect(gh.calls.filter((call) => call.method !== "GET")).toEqual([]);
  });

  test("a refused token signs the page out; each other failure says what to do, naming no value", async () => {
    for (const [at, status, problem, signedOut] of [
      ["GET ", 401, "Your sign-in has ended", true],
      ["POST /git/refs", 403, "GitHub refused making the branch: check the sign-in App can write", false],
      ["PUT /contents", 404, "GitHub refused committing tallied.yml", false],
      ["POST /pulls", 422, "GitHub answered 422 to opening the pull request", false],
      ["GET /git/ref", "throw", "GitHub couldn't be reached", false],
    ] as const) {
      const result = await saveAsPullRequest(request(), github(ORIGINAL, { at, status }).fetcher);
      expect([at, result.ok, result.ok ? undefined : result.signedOut]).toEqual([at, false, signedOut]);
      const text = result.ok ? "" : result.problem;
      expect([at, text.includes(problem)]).toEqual([at, true]);
      expect(text).not.toContain(TOKEN);
    }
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
    expect(branchName(NOW)).toBe("tallied/settings-20261210-090807");
  });

  test("base64 that keeps UTF-8 both ways, GitHub's line breaks included, and refuses what isn't", () => {
    const text = "é ✓ 漢字\n".repeat(20_000);
    expect(fromBase64(toBase64(text))).toBe(text);
    expect(fromBase64(toBase64("a: 1\n").replace(/(.{2})/g, "$1\n"))).toBe("a: 1\n");
    expect(fromBase64("not base64!")).toBeUndefined();
  });
});
