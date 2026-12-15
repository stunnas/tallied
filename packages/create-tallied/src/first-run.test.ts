import { describe, expect, test } from "bun:test";
import type { SetupError } from "./errors.ts";
import { loggedStatus, publishedFor, type Statuses, scriptedAsk } from "./fake-github.ts";
import { elapsed, type FirstRunIo, firstRun, RUN_POLL_TRIES } from "./first-run.ts";
import type { Answer, Method } from "./github.ts";
import { configFor, TEMPLATE } from "./template.ts";

const REPO = "octo-cat/stats";
const SITE = "https://octo-cat.github.io/stats/";
const CONFIG = configFor(TEMPLATE[0]?.text ?? "", "America/New_York");

interface Options {
  answers?: (string | undefined)[];
  /** tallied.yml's text, by read; the last repeats. */
  configs?: string[];
  /** What the site answers for tallied.json, by read; the last repeats. */
  site?: ({ status: number; text: string } | Error)[];
  /** The run's status reads; the last repeats. */
  runs?: { status: string; conclusion?: string }[];
  /** Whether the dispatch gives the run's details. */
  details?: boolean;
  dispatchStatus?: number;
  runList?: unknown[];
  /** Answers for run reads by status code before the run object, in turn. */
  runReadStatuses?: number[];
  configStatus?: number;
}

function setUp(options: Options = {}) {
  const lines: string[] = [];
  const statuses: Statuses = { running: 0 };
  const requests: { method: Method; path: string; body?: unknown }[] = [];
  const configs = [...(options.configs ?? [CONFIG])];
  const site = [...(options.site ?? [{ status: 404, text: "" }])];
  const runs = [...(options.runs ?? [{ status: "in_progress" }, { status: "completed", conclusion: "success" }])];
  let dispatched = false;
  const siteReads: string[] = [];
  const ok = (status: number, body?: unknown): Answer => ({ status, headers: new Map(), body });
  const io: FirstRunIo = {
    status: loggedStatus(lines, statuses),
    api: async (method, path, body) => {
      requests.push({ method, path, body });
      if (path === `repos/${REPO}/contents/tallied.yml` && options.configStatus !== undefined)
        return ok(options.configStatus, { message: "Oops" });
      if (path === `repos/${REPO}/contents/tallied.yml`) {
        const text = configs.length > 1 ? (configs.shift() ?? "") : (configs[0] ?? "");
        return ok(200, { content: Buffer.from(text).toString("base64") });
      }
      if (path === `repos/${REPO}/actions/workflows/tallied.yml/dispatches`) {
        dispatched = true;
        if (options.dispatchStatus !== undefined) return ok(options.dispatchStatus, { message: "Nope" });
        return options.details === false ? ok(204) : ok(200, { workflow_run_id: 42, html_url: "x" });
      }
      if (path.startsWith(`repos/${REPO}/actions/workflows/tallied.yml/runs`))
        return ok(200, {
          workflow_runs: [
            ...(options.runList ?? [
              { id: 42, status: "queued", created_at: "2026-12-15T12:00:03Z", triggering_actor: { login: "octo-cat" } },
              {
                id: 41,
                status: "completed",
                created_at: "2026-12-15T09:00:00Z",
                triggering_actor: { login: "octo-cat" },
              },
            ]),
          ],
        });
      if (path === `repos/${REPO}/actions/runs/42` && (options.runReadStatuses?.length ?? 0) > 0)
        return ok(options.runReadStatuses?.shift() ?? 500, { message: "Oops" });
      if (path === `repos/${REPO}/actions/runs/42`) {
        const run = runs.length > 1 ? runs.shift() : runs[0];
        return ok(200, run);
      }
      return ok(404, { message: "Not Found" });
    },
    say: (line) => lines.push(line),
    ask: scriptedAsk([...(options.answers ?? ["y"])]),
    wait: async () => {},
    now: () => new Date("2026-12-15T12:00:00Z"),
    fetchSite: async (url) => {
      siteReads.push(url);
      // Before the run: the first answer; after it, published once the run has been dispatched.
      const next = site.length > 1 ? site.shift() : site[0];
      if (next instanceof Error) throw next;
      if (dispatched && options.site === undefined) return { status: 200, text: publishedFor(CONFIG) };
      return next ?? { status: 404, text: "" };
    },
  };
  const run = async () => {
    try {
      return { state: await firstRun(io, "octo-cat", REPO, SITE, "main"), error: undefined };
    } catch (error) {
      return { state: undefined, error: error as SetupError };
    }
  };
  return { lines, requests, siteReads, statuses, run, out: () => lines.join("\n") };
}

describe("the first run", () => {
  test("lists what's waiting, by its place in tallied.yml, and asks before anything", async () => {
    const t = setUp({ answers: ["n"] });
    expect((await t.run()).state).toBe("declined");
    expect(t.out()).toContain("Waiting for your approval, by its place in tallied.yml:");
    expect(t.out()).toContain("  • /sources/0: a new source");
    expect(t.requests.some((r) => r.path.endsWith("/dispatches"))).toBe(false);
  });

  test("on a yes, starts one approving run on the default branch, follows it, and confirms it published", async () => {
    const t = setUp();
    const { state, error } = await t.run();
    expect(error).toBeUndefined();
    expect(state).toBe("published");
    const dispatch = t.requests.find((r) => r.path.endsWith("/dispatches"));
    expect(dispatch?.body).toEqual({ ref: "main", inputs: { approve: "true" }, return_run_details: true });
    expect(t.out()).toContain("Started the run: https://github.com/octo-cat/stats/actions/runs/42");
    expect(t.out()).toContain(`Published: ${SITE}`);
    // The waits show as status lines: the run's with the time it has taken, then Pages'.
    expect(t.out()).toContain("Waiting for the run to finish, which takes a few minutes\n");
    expect(t.out()).toMatch(/Waiting for the run to finish, which takes a few minutes · \dm \d\ds/);
    expect(t.out()).toContain("Waiting for GitHub Pages to publish it");
    expect(t.statuses.running).toBe(0);
  });

  test("finds the run when GitHub gives no details", async () => {
    const t = setUp({ details: false });
    expect((await t.run()).state).toBe("published");
    expect(t.out()).toContain("actions/runs/42");
  });

  test("no terminal: nothing is started", async () => {
    const t = setUp({ answers: [undefined] });
    expect((await t.run()).state).toBe("skipped");
    expect(t.requests.some((r) => r.method === "POST")).toBe(false);
  });

  test("already published with nothing waiting: says so and asks nothing", async () => {
    const t = setUp({
      answers: [],
      site: [{ status: 200, text: publishedFor(CONFIG) }],
    });
    expect((await t.run()).state).toBe("published");
    expect(t.out()).toContain("Your site is published, with nothing waiting for approval.");
    expect(t.requests.some((r) => r.method === "POST")).toBe(false);
  });
});

describe("when it doesn't go through", () => {
  test("tallied.yml changed between the list and the yes: nothing is started", async () => {
    const t = setUp({ configs: [CONFIG, `${CONFIG}\n# edited\n`] });
    expect((await t.run()).error?.message).toContain("changed on GitHub since the list was shown");
    expect(t.requests.some((r) => r.path.endsWith("/dispatches"))).toBe(false);
  });

  test("a run that fails says nothing was published, with its link", async () => {
    const t = setUp({ runs: [{ status: "completed", conclusion: "failure" }] });
    const { error } = await t.run();
    expect(error?.message).toContain("The run ended: failure, so nothing waiting was published.");
    expect(error?.message).toContain("https://github.com/octo-cat/stats/actions/runs/42");
    expect(error?.retry).toBe(true);
    // Its status line is stopped though the step threw.
    expect(t.statuses.running).toBe(0);
  });

  test("a run still going at the time limit says so", async () => {
    const t = setUp({ runs: [{ status: "in_progress" }] });
    expect((await t.run()).error?.message).toContain("didn't finish in time");
    expect(t.requests.filter((r) => r.path.endsWith("/runs/42"))).toHaveLength(RUN_POLL_TRIES);
  });

  test("a run that succeeded but whose site doesn't show the settings yet", async () => {
    const t = setUp({ site: [{ status: 404, text: "" }] });
    const { error } = await t.run();
    expect(error?.message).toContain("doesn't show the approved settings yet");
    expect(error?.message).toContain("(the last read: it isn't published yet)");
    expect(t.statuses.running).toBe(0);
  });

  test("GitHub refusing to start the run", async () => {
    const t = setUp({ dispatchStatus: 403 });
    expect((await t.run()).error?.message).toBe("GitHub didn't start the run (403 Nope).");
  });

  test("a tallied.yml the run would refuse is named, before anything is asked", async () => {
    const t = setUp({ configs: ["version: 1\nsources: not a list\n"] });
    expect((await t.run()).error?.message).toContain("tallied.yml has problems the run would refuse");
  });

  test("a site that can't be read, or answers oddly, stops it", async () => {
    const unreachable = setUp({ site: [new Error("offline")] });
    expect((await unreachable.run()).error?.message).toContain("couldn't be read from here");
    const odd = setUp({ site: [{ status: 500, text: "" }] });
    expect((await odd.run()).error?.message).toContain("answered 500");
    const notOurs = setUp({ site: [{ status: 200, text: "<html>" }] });
    expect((await notOurs.run()).error?.message).toContain("isn't a tallied.json this version of Tallied can read");
  });
});

describe("more of how it goes", () => {
  test("every read of the site asks past Pages' cache", async () => {
    const t = setUp();
    await t.run();
    expect(t.siteReads.length).toBeGreaterThanOrEqual(2);
    for (const url of t.siteReads) expect(url).toMatch(/^https:\/\/octo-cat\.github\.io\/stats\/tallied\.json\?run=/);
    expect(new Set(t.siteReads).size).toBe(t.siteReads.length);
  });

  test("a site already published with one new source lists only that", async () => {
    const withTwo = CONFIG.replace(
      /sources:\n/,
      "sources:\n  - label: s2\n    kind: github\n    secret: TALLIED_SOURCE_2\n",
    );
    const t = setUp({ answers: ["n"], configs: [withTwo], site: [{ status: 200, text: publishedFor(CONFIG) }] });
    await t.run();
    const listed = t.lines.filter((l) => l.startsWith("  • /"));
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatch(/^ {2}• \/sources\/\d: a new source$/);
  });

  test("a published file the run's reader refuses is named, not crashed on", async () => {
    const t = setUp({ site: [{ status: 200, text: JSON.stringify({ settings: {} }) }] });
    expect((await t.run()).error?.message).toContain("isn't a tallied.json this version of Tallied can read");
  });

  test("tallied.yml GitHub doesn't give stops before anything", async () => {
    const t = setUp({ configStatus: 500 });
    expect((await t.run()).error?.message).toBe("GitHub didn't give tallied.yml (500 Oops).");
  });

  test("a run GitHub doesn't name, and none started since is found: says where to follow it", async () => {
    const t = setUp({
      details: false,
      runList: [
        { id: 41, status: "queued", created_at: "2026-12-15T09:00:00Z", triggering_actor: { login: "octo-cat" } },
        { id: 43, status: "queued", created_at: "2026-12-15T12:00:03Z", triggering_actor: { login: "someone" } },
      ],
    });
    expect((await t.run()).error?.message).toContain("GitHub didn't say which it is");
    expect(t.requests.filter((r) => r.path.includes("/runs?"))).toHaveLength(6);
  });

  test("a busy GitHub is asked again; a refusal says why at once", async () => {
    const busy = setUp({ runReadStatuses: [502, 429] });
    expect((await busy.run()).state).toBe("published");
    const refused = setUp({ runReadStatuses: [404] });
    expect((await refused.run()).error?.message).toContain("GitHub didn't say how the run is going (404 Oops)");
  });

  test("a completed run with no conclusion is reported as such", async () => {
    const t = setUp({ runs: [{ status: "completed" }] });
    expect((await t.run()).error?.message).toContain("The run ended: without a result");
  });

  test("a site read that fails after the run is retried, and its reason given if it never works", async () => {
    const recovers = setUp({
      site: [{ status: 404, text: "" }, new Error("reset"), { status: 200, text: publishedFor(CONFIG) }],
    });
    expect((await recovers.run()).state).toBe("published");
    const never = setUp({ site: [{ status: 404, text: "" }, new Error("reset")] });
    expect((await never.run()).error?.message).toContain("couldn't be read from here");
  });

  test("printed problems drop control characters", async () => {
    const t = setUp({ configs: ["version: 1\nsources: \u001b[2Jnot a list\n"] });
    expect((await t.run()).error?.message).not.toContain("\u001b");
  });
});

describe("the reason given when the site never catches up", () => {
  test("a site still on the settings from before the run says so", async () => {
    // Published before with another source than tallied.yml's: its source stays waiting after the run.
    const t = setUp({ site: [{ status: 200, text: publishedFor(CONFIG.replace("label: s1", "label: s2")) }] });
    const { error } = await t.run();
    expect(error?.message).toContain("(the last read: it still showed the settings from before the run)");
  });

  test("a file over the run's size limit is refused by core's reader", async () => {
    const t = setUp({ site: [{ status: 200, text: `${"x".repeat(64 * 1024 * 1024 + 1)}` }] });
    expect((await t.run()).error?.message).toContain("isn't a tallied.json this version of Tallied can read");
  });
});

describe("elapsed", () => {
  test("minutes and zero-padded seconds", () => {
    expect(elapsed(0)).toBe("0m 00s");
    expect(elapsed(125_400)).toBe("2m 05s");
    expect(elapsed(-5)).toBe("0m 00s");
  });
});
