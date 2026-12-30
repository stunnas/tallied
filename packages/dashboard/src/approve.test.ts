import { describe, expect, test } from "bun:test";
import { publish, SCHEMA_VERSION } from "@tallied/core";
import { collected, config } from "@tallied/core/test-data";
import { runMessage } from "./approval.tsx";
import { CHANGED, runState, startApprovingRun, WORKFLOW, waitingChanges } from "./approve.ts";

const SITE = { owner: "octo-cat", repo: "stats" };
// Made up, and built at run time so no secret scanner mistakes it for a real token.
const TOKEN = `ghu_${"Test".repeat(8)}`;
const REPO = "https://api.github.com/repos/octo-cat/stats";

// A tallied.yml with core's test config's one source, which its published settings approve.
const FILE = `# My Tallied settings.
schemaVersion: ${SCHEMA_VERSION}
sources:
  - label: s1
    kind: github
    secret: TALLIED_SOURCE_1
`;
const SECOND_SOURCE = `${FILE}  - label: s2
    kind: github
    secret: TALLIED_SOURCE_2
`;
const approved = () => publish(collected([], []), config()).settings;

describe("waitingChanges", () => {
  test("the approved settings themselves wait for nothing", () => {
    expect(waitingChanges(FILE, approved())).toEqual({ ok: true, changes: [] });
  });

  test("a new source waits, described as the run summary describes it", () => {
    expect(waitingChanges(SECOND_SOURCE, approved())).toEqual({ ok: true, changes: ["/sources/1: a new source"] });
  });

  test("a group the last run held waits, while tallied.yml still lists it", () => {
    const groups = `${FILE}groups:\n  - label: All\n    sources: [s1]\n  - label: Side project\n    sources: [s1]\n`;
    expect(waitingChanges(groups, approved(), ["Side project"])).toEqual({
      ok: true,
      changes: ["Group Side project: held by the last run, as its only active repo is private"],
    });
    // Taken out of tallied.yml since, it has nothing left to approve.
    expect(waitingChanges(FILE, approved(), ["Side project"])).toEqual({ ok: true, changes: [] });
  });

  test("a tallied.yml the run would refuse lists nothing", () => {
    expect(waitingChanges("schemaVersion: [", approved())).toEqual({ ok: false });
    expect(waitingChanges(`${FILE}unknownSetting: true\n`, approved())).toEqual({ ok: false });
  });

  test("a tallied.yml that drops a number the last publish used is refused, as the run refuses it even approving", () => {
    const row = "private:\n  anonymousRows:\n    - id: R_kgDOanon01\n      number: 1\n";
    const published = publish(
      collected([], []),
      config({ private: { anonymousRows: [{ id: "R_kgDOanon01", number: 1 }] } }),
    );
    // The row removed without retiring its number, or its number given to another repo.
    expect(waitingChanges(FILE, published.settings)).toEqual({ ok: false });
    expect(waitingChanges(`${FILE}${row.replace("anon01", "other1")}`, published.settings)).toEqual({ ok: false });
    // Removed and retired, nothing waits.
    expect(waitingChanges(`${FILE}private:\n  retiredNumbers: [1]\n`, published.settings)).toEqual({
      ok: true,
      changes: [],
    });
  });
});

interface Call {
  readonly method: string;
  readonly path: string;
  readonly body: unknown;
  readonly auth: string | undefined;
}

/** What one step answers instead of the usual: a status, a body, or a throw. */
type Override = number | "throw" | { readonly body: string; readonly status?: number };

/** A GitHub holding `content` as tallied.yml on `base`; `steps` makes a step (by method and path) answer otherwise. */
function github(content = SECOND_SOURCE, steps: Record<string, Override> = {}, base = "main") {
  const calls: Call[] = [];
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const path = url.replace(REPO, "");
    const headers = init.headers as Record<string, string>;
    calls.push({
      method,
      path,
      body: init.body === undefined ? undefined : JSON.parse(String(init.body)),
      auth: headers.authorization,
    });
    const key = `${method} ${path}`;
    const override = Object.entries(steps).find(([at]) => key === at)?.[1];
    if (override === "throw") throw new Error("offline");
    if (typeof override === "number") return new Response(override === 204 ? null : "", { status: override });
    if (override !== undefined) return new Response(override.body, { status: override.status ?? 200 });
    if (key === "GET /contents/tallied.yml") return new Response(content);
    const answers: Record<string, unknown> = {
      "GET ": { default_branch: base },
      "POST /actions/workflows/tallied.yml/dispatches": {
        workflow_run_id: 4242,
        run_url: `${REPO}/actions/runs/4242`,
        html_url: "https://github.com/octo-cat/stats/actions/runs/4242",
      },
      "GET /actions/runs/4242": { status: "completed", conclusion: "success" },
    };
    return key in answers ? Response.json(answers[key]) : new Response("unexpected", { status: 500 });
  }) as unknown as typeof fetch;
  return { calls, fetcher };
}

const steps = (calls: readonly Call[]) => calls.map((call) => `${call.method} ${call.path}`);
const problemOf = (result: { readonly ok: boolean; readonly problem?: string }) =>
  result.ok ? "" : (result.problem ?? "");

describe("startApprovingRun", () => {
  test("reads tallied.yml again, then starts the workflow on the default branch with approve ticked", async () => {
    const gh = github(SECOND_SOURCE, {}, "trunk");
    expect(await startApprovingRun(SITE, TOKEN, SECOND_SOURCE, gh.fetcher)).toEqual({
      ok: true,
      runId: 4242,
      url: "https://github.com/octo-cat/stats/actions/runs/4242",
    });
    expect(steps(gh.calls)).toEqual([
      "GET ",
      "GET /contents/tallied.yml",
      "POST /actions/workflows/tallied.yml/dispatches",
    ]);
    expect(gh.calls[2]?.body).toEqual({ ref: "trunk", inputs: { approve: "true" }, return_run_details: true });
    expect(gh.calls.every((call) => call.auth === `Bearer ${TOKEN}`)).toBe(true);
  });

  test("starts nothing when tallied.yml changed since the list was made", async () => {
    const gh = github(`${SECOND_SOURCE}timezone: UTC\n`);
    const result = await startApprovingRun(SITE, TOKEN, SECOND_SOURCE, gh.fetcher);
    expect(problemOf(result)).toBe(CHANGED);
    expect(steps(gh.calls)).not.toContain("POST /actions/workflows/tallied.yml/dispatches");
  });

  test("a 204 with no run details still counts as started, with nothing to follow", async () => {
    const gh = github(SECOND_SOURCE, { "POST /actions/workflows/tallied.yml/dispatches": 204 });
    expect(await startApprovingRun(SITE, TOKEN, SECOND_SOURCE, gh.fetcher)).toEqual({
      ok: true,
      runId: undefined,
      url: undefined,
    });
  });

  test("a run page that isn't on github.com, or an ID that isn't one, isn't kept", async () => {
    const gh = github(SECOND_SOURCE, {
      "POST /actions/workflows/tallied.yml/dispatches": {
        body: JSON.stringify({ workflow_run_id: "4242", html_url: "https://example.com/run" }),
      },
    });
    expect(await startApprovingRun(SITE, TOKEN, SECOND_SOURCE, gh.fetcher)).toEqual({
      ok: true,
      runId: undefined,
      url: undefined,
    });
  });

  test("a refused start says the App needs Actions write", async () => {
    const gh = github(SECOND_SOURCE, { "POST /actions/workflows/tallied.yml/dispatches": 403 });
    const result = await startApprovingRun(SITE, TOKEN, SECOND_SOURCE, gh.fetcher);
    expect(problemOf(result)).toContain("can write this repo's Actions");
  });

  test("a repo answer that names no default branch starts nothing", async () => {
    const gh = github(SECOND_SOURCE, { "GET ": { body: "{}" } });
    expect(problemOf(await startApprovingRun(SITE, TOKEN, SECOND_SOURCE, gh.fetcher))).toContain("default");
    expect(steps(gh.calls)).not.toContain(`POST /actions/workflows/${WORKFLOW}/dispatches`);
  });

  test("a start answered with text that isn't JSON is a problem, not a throw", async () => {
    const gh = github(SECOND_SOURCE, { [`POST /actions/workflows/${WORKFLOW}/dispatches`]: { body: "nope" } });
    expect(problemOf(await startApprovingRun(SITE, TOKEN, SECOND_SOURCE, gh.fetcher))).toContain("wasn't readable");
  });

  test("an ended sign-in signs out", async () => {
    const gh = github(SECOND_SOURCE, { "GET ": 401 });
    expect(await startApprovingRun(SITE, TOKEN, SECOND_SOURCE, gh.fetcher)).toMatchObject({
      ok: false,
      signedOut: true,
    });
  });

  test("GitHub out of reach is a problem, not a throw", async () => {
    const gh = github(SECOND_SOURCE, { "GET /contents/tallied.yml": "throw" });
    expect(problemOf(await startApprovingRun(SITE, TOKEN, SECOND_SOURCE, gh.fetcher))).toContain("couldn't be reached");
  });

  test("a page off github.io knows no repo, and asks nothing", async () => {
    const gh = github();
    const result = await startApprovingRun({ owner: undefined, repo: undefined }, TOKEN, SECOND_SOURCE, gh.fetcher);
    expect(result.ok).toBe(false);
    expect(gh.calls).toEqual([]);
  });
});

describe("runState", () => {
  test("a run still going hasn't ended", async () => {
    const gh = github(SECOND_SOURCE, {
      "GET /actions/runs/4242": { body: JSON.stringify({ status: "in_progress", conclusion: null }) },
    });
    expect(await runState(SITE, TOKEN, 4242, gh.fetcher)).toEqual({ ok: true, ended: false });
  });

  test("a run that ended says whether it succeeded", async () => {
    expect(await runState(SITE, TOKEN, 4242, github().fetcher)).toEqual({ ok: true, ended: true, succeeded: true });
    const failed = github(SECOND_SOURCE, {
      "GET /actions/runs/4242": { body: JSON.stringify({ status: "completed", conclusion: "cancelled" }) },
    });
    expect(await runState(SITE, TOKEN, 4242, failed.fetcher)).toEqual({ ok: true, ended: true, succeeded: false });
  });

  test("an ended sign-in signs out", async () => {
    const gh = github(SECOND_SOURCE, { "GET /actions/runs/4242": 401 });
    expect(await runState(SITE, TOKEN, 4242, gh.fetcher)).toMatchObject({ ok: false, signedOut: true });
  });

  test("a refused read is a problem", async () => {
    const gh = github(SECOND_SOURCE, { "GET /actions/runs/4242": 404 });
    expect((await runState(SITE, TOKEN, 4242, gh.fetcher)).ok).toBe(false);
  });
});

describe("runMessage", () => {
  test("says only what the page knows, then the run's own result", () => {
    expect(runMessage({ status: "running" }, 1)).toStartWith("Run started.");
    expect(runMessage({ status: "unknown" }, 1)).toBe("Run started. Follow it on GitHub.");
    expect(runMessage({ status: "failed" }, 1)).toBe(
      "The run didn't succeed. Open it on GitHub to see why, and what it published.",
    );
    expect(runMessage({ status: "succeeded" }, 1)).toContain("Reading tallied.json again");
    expect(runMessage({ status: "succeeded", reread: "read" }, 0)).toBe(
      "Approved: the run published the waiting changes.",
    );
    expect(runMessage({ status: "succeeded", reread: "read" }, 2)).toContain("changes are still waiting");
    expect(runMessage({ status: "succeeded", reread: "unread" }, 2)).toContain("couldn't be read again");
  });

  test("claims nothing about what was published until tallied.yml is read, or when it can't be", () => {
    expect(runMessage({ status: "succeeded", reread: "read" }, "checking")).toBe(
      "The run finished. Checking what's still waiting…",
    );
    expect(runMessage({ status: "succeeded", reread: "read" }, "unknown")).toContain("couldn't be checked");
  });
});
