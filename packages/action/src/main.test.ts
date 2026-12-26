// Runs main's read command end to end, with a fake fetch standing in for the Pages API and site, and a temporary
// folder for the config, the event payload and out-dir.
import { afterEach, beforeEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync } from "node:fs";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SCHEMA_VERSION } from "@tallied/core";
import type { CollectInput, CollectResult } from "@tallied/source-github";
import { SourceError } from "@tallied/source-github";
import { cardAlts } from "../../dashboard/src/snippet.ts";
import { main, pagesAddress } from "./main.ts";
import { activityOf, ELSEWHERE_LEFT_OUT, readRun } from "./read-run.ts";
import { workflow } from "./workflow.ts";

const API = "https://api.github.test";
// A custom domain, so a snippet from the Pages API's address can't be mistaken for the default one.
const SITE = "https://stats.example.com/";
const DEFAULT_SITE = "https://octo-cat.github.io/stats/";
const CONFIG = `schemaVersion: ${SCHEMA_VERSION}\nsources:\n  - label: s1\n    kind: github\n    secret: TALLIED_SOURCE_1\n`;

// Each read draws every card, at both widths.
setDefaultTimeout(30_000);
let root = "";
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "tallied-main-test-"));
  await writeFile(join(root, "tallied.yml"), CONFIG);
  await writeFile(join(root, "event.json"), JSON.stringify({ repository: { default_branch: "main" } }));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  deployed = approvedFile;
});

/** The data file an approved run deploys: the baseline that approves source s1, showing octo-cat/tool by name. */
async function approvedFile(): Promise<string> {
  const result = await readRun({
    configText: CONFIG,
    configName: "tallied.yml",
    now: new Date("2026-12-01T06:00:00Z"),
    talliedOwner: "octo-cat",
    approved: undefined,
    approveWidening: true,
    // Its repos only: the deployed file needs octo-cat/tool by name, not the fake day's figures.
    activity: activityOf({ repos: (await fakeCollect([])({} as CollectInput)).repos, days: [] }),
  });
  if (!result.ok) throw new Error(result.problems.join("\n"));
  return result.files[0]?.text ?? "";
}

/** The file the Pages site serves: the approved one, unless a test deploys another. */
let deployed: () => Promise<string> = approvedFile;

type Site = "deployed" | "no-pages" | "broken";

function fakeFetch(site: Site): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = String(input);
    if (url === `${API}/repos/octo-cat/stats/pages`) {
      if (site === "no-pages") return new Response("", { status: 404 });
      if (site === "broken") return new Response("", { status: 502 });
      return Response.json({ html_url: SITE });
    }
    if (url.startsWith(`${SITE}tallied.json`)) return new Response(await deployed());
    throw new TypeError("fetch failed");
  }) as typeof fetch;
}

/** A stand-in for the sources: one public repo, one private repo of an unnamed org, and what it was called with. */
function fakeCollect(calls: CollectInput[], fail?: unknown, problems: string[] = []) {
  return async (input: CollectInput): Promise<CollectResult> => {
    calls.push(input);
    if (fail !== undefined) throw fail;
    return {
      repos: [
        { id: "R_kgDOpublic1", name: "octo-cat/tool", private: false, groups: ["All"] },
        {
          id: "R_kgDOsecret1",
          databaseId: 700002,
          name: "acme-labs/client-app",
          ownerId: "O_acme",
          private: true,
          groups: ["All"],
        },
      ],
      days: [
        {
          date: "2026-12-01",
          repo: "R_kgDOsecret1",
          commits: 2,
          prsOpened: 1,
          prsMerged: 0,
          reviews: 0,
          issuesOpened: 0,
          linesAdded: 10,
          linesRemoved: 1,
          importedAdded: 0,
          importedRemoved: 0,
          languages: [{ name: "TypeScript", added: 10, removed: 1 }],
          commitHours: { "9": 2 },
          commitTypes: { feat: 2 },
          commitSizes: [1, 0, 0, 0, 0, 0],
          subjectLengths: [1, 0, 0, 0, 0],
          commitTimes: [Date.parse("2026-12-01T09:00:00Z"), Date.parse("2026-12-01T09:20:00Z")],
        },
      ],
      followers: 5,
      terms: { unnamedOwners: [{ login: "acme-labs", nodeId: "O_acme" }], emails: ["octo@example.com"] },
      problems,
    };
  };
}

const TOKENS = { TALLIED_SOURCE_1: "github_pat_test1", TALLIED_EMAILS: "octo@example.com, ,other@example.com" };

async function read(
  site: Site,
  env: Record<string, string> = {},
  approve = "",
  collect = fakeCollect([]),
  dashboardDir?: URL,
) {
  const summary: string[] = [];
  const log: string[] = [];
  const fullEnv = {
    INPUT_COMMAND: "read",
    INPUT_CONFIG: join(root, "tallied.yml"),
    "INPUT_OUT-DIR": join(root, "out"),
    INPUT_TOKEN: "ghs_test",
    INPUT_APPROVE: approve,
    GITHUB_REPOSITORY: "octo-cat/stats",
    GITHUB_REPOSITORY_OWNER: "octo-cat",
    GITHUB_API_URL: API,
    GITHUB_EVENT_NAME: "schedule",
    GITHUB_TRIGGERING_ACTOR: "octo-cat",
    GITHUB_REF: "refs/heads/main",
    GITHUB_RUN_ATTEMPT: "1",
    GITHUB_EVENT_PATH: join(root, "event.json"),
    GITHUB_STEP_SUMMARY: "summary.md",
    RUNNER_TEMP: root,
    ...TOKENS,
    ...env,
  };
  const wf = workflow(
    fullEnv,
    (text) => log.push(text),
    () => {},
    (_path, text) => summary.push(text),
  );
  let error: Error | undefined;
  try {
    await main(wf, fullEnv, {
      fetch: fakeFetch(site),
      now: () => new Date("2026-12-02T06:00:00Z"),
      collect,
      // No test may download fonts: a card needing one fails instead.
      remoteFonts: { get: () => Promise.reject(new Error("no downloads in tests")) },
      ...(dashboardDir === undefined ? {} : { dashboardDir }),
    });
  } catch (e) {
    error = e as Error;
  }
  const out = join(root, "out", "tallied.json");
  const written = existsSync(out) ? JSON.parse(await readFile(out, "utf8")) : undefined;
  const snippet = join(root, "out", "cards", "README.md");
  const cards = existsSync(snippet) ? await readFile(snippet, "utf8") : undefined;
  return { error, summary: summary.join(""), log: log.join(""), written, cards };
}

const byHand = { GITHUB_EVENT_NAME: "workflow_dispatch" };
const labels = (file: { settings: { sources: { label: string }[] } }) => file.settings.sources.map((s) => s.label);

describe("main read", () => {
  test("a scheduled run publishes what the deployed baseline approved", async () => {
    const { error, written, summary, cards, log } = await read("deployed");
    expect(error).toBeUndefined();
    expect(labels(written)).toEqual(["s1"]);
    expect(summary).toContain("nothing is waiting");
    // The cards are drawn too, and the snippet loads them from the address the Pages API gave.
    expect(existsSync(join(root, "out", "cards", "split-narrow.svg"))).toBe(true);
    expect(cards).toContain(`<img src="${SITE}cards/profile.svg"`);
    expect(summary).toContain("### Cards");
    // And the dashboard, beside them, which reads each card's alt text from that snippet.
    expect(existsSync(join(root, "out", "dashboard", "index.html"))).toBe(true);
    expect(log).not.toContain("The dashboard wasn't published");
    const alts = cardAlts(cards ?? "");
    expect([...alts.keys()].sort()).toEqual(
      ["activity", "commit-style", "languages", "profile", "projects", "pull-requests", "rhythm", "split"].sort(),
    );
    for (const [card, alt] of alts)
      expect([card, alt.length > 20, alt.includes("&quot;")]).toEqual([card, true, false]);
  });

  test("a missing or changed dashboard file: the run still publishes, warns, and leaves the dashboard out", async () => {
    const built = new URL("../dist/dashboard/", import.meta.url);
    for (const change of ["missing", "changed"] as const) {
      const dir = join(root, `dashboard-${change}`);
      await cp(fileURLToPath(built), dir, { recursive: true });
      if (change === "missing") await rm(join(dir, "app.css"));
      else await writeFile(join(dir, "app.css"), "changed");
      await rm(join(root, "out"), { recursive: true, force: true });
      const { error, written, log } = await read("deployed", {}, "", fakeCollect([]), pathToFileURL(`${dir}/`));
      expect(error).toBeUndefined();
      expect(labels(written)).toEqual(["s1"]);
      expect(log).toContain(
        `::warning::The dashboard wasn't published: dashboard/app.css ${change === "missing" ? "is missing from the Action" : "differs from the Action's build"}.`,
      );
      expect(existsSync(join(root, "out", "dashboard"))).toBe(false);
    }
  });

  test("publishes the sign-in Worker's address beside the dashboard when TALLIED_SIGN_IN_URL names one", async () => {
    await rm(join(root, "out"), { recursive: true, force: true });
    const worker = "https://tallied-sign-in.octo-cat.workers.dev";
    const { error, log } = await read("deployed", { TALLIED_SIGN_IN_URL: worker });
    expect(error).toBeUndefined();
    expect(await readFile(join(root, "out", "dashboard", "sign-in.json"), "utf8")).toBe(`{"url":"${worker}"}\n`);
    expect(log).not.toContain("TALLIED_SIGN_IN_URL");
  });

  test("without TALLIED_SIGN_IN_URL, publishes the empty sign-in file, and says nothing about it", async () => {
    await rm(join(root, "out"), { recursive: true, force: true });
    const { error, log } = await read("deployed");
    expect(error).toBeUndefined();
    expect(await readFile(join(root, "out", "dashboard", "sign-in.json"), "utf8")).toBe("{}\n");
    expect(log).not.toContain("TALLIED_SIGN_IN_URL");
  });

  test("a bad TALLIED_SIGN_IN_URL is a warning, and the run still publishes, with no Sign in", async () => {
    await rm(join(root, "out"), { recursive: true, force: true });
    const { error, written, log } = await read("deployed", { TALLIED_SIGN_IN_URL: "http://plain.example" });
    expect(error).toBeUndefined();
    expect(labels(written)).toEqual(["s1"]);
    expect(log).toContain("::warning::TALLIED_SIGN_IN_URL isn't a plain https address");
    expect(log).not.toContain("plain.example");
    expect(existsSync(join(root, "out", "dashboard", "index.html"))).toBe(true);
    expect(await readFile(join(root, "out", "dashboard", "sign-in.json"), "utf8")).toBe("{}\n");
  });

  test("without the dashboard, the Worker's address isn't published either, and nothing is said about it", async () => {
    const dir = join(root, "dashboard-for-sign-in");
    await cp(fileURLToPath(new URL("../dist/dashboard/", import.meta.url)), dir, { recursive: true });
    await rm(join(dir, "app.css"));
    // A good address isn't published, and a bad one isn't even checked, so neither says anything.
    for (const address of ["https://tallied-sign-in.octo-cat.workers.dev", "http://plain.example"]) {
      await rm(join(root, "out"), { recursive: true, force: true });
      const env = { TALLIED_SIGN_IN_URL: address };
      const { error, log } = await read("deployed", env, "", fakeCollect([]), pathToFileURL(`${dir}/`));
      expect(error).toBeUndefined();
      expect(existsSync(join(root, "out", "dashboard"))).toBe(false);
      expect([address, log.includes("TALLIED_SIGN_IN_URL")]).toEqual([address, false]);
    }
  });

  test("before Pages is on, the snippet uses the address GitHub gives a Pages site by default", async () => {
    const { cards } = await read("no-pages");
    expect(cards).toContain(`<img src="${DEFAULT_SITE}cards/profile.svg"`);
  });

  test("a first setup publishes no sources, and the summary says why", async () => {
    const { written, summary } = await read("no-pages");
    expect(labels(written)).toEqual([]);
    expect(summary).toContain("No approved settings yet (this repo has no Pages site yet)");
  });

  test("a scheduled run whose baseline can't be read stops, writes nothing, and says why in the summary", async () => {
    const { error, written, summary } = await read("broken");
    expect(error?.message).toContain("the Pages API answered 502");
    expect(written).toBeUndefined();
    expect(summary).toContain("Nothing was published");
  });

  test("the owner's approved run on the default branch publishes even past a broken baseline", async () => {
    const { error, written, summary, cards } = await read("broken", byHand, "true");
    expect(error).toBeUndefined();
    expect(labels(written)).toEqual(["s1"]);
    expect(summary).toContain("this run approved the config as written");
    // The Pages API failed, so the snippet falls back to the default address.
    expect(cards).toContain(`<img src="${DEFAULT_SITE}cards/profile.svg"`);
  });

  test("the owner's run with the box ticked on another branch approves nothing", async () => {
    const { written } = await read("no-pages", { ...byHand, GITHUB_REF: "refs/heads/try" }, "true");
    expect(labels(written)).toEqual([]);
  });

  test("past a broken baseline, a ticked box that can't approve says why", async () => {
    const { error, summary } = await read("broken", { ...byHand, GITHUB_REF: "refs/heads/try" }, "true");
    expect(error).toBeDefined();
    expect(summary).toContain("was ticked, but this run isn't on the default branch");
  });

  test("a re-run of the owner's approved run approves nothing, and the summary says to start a new run", async () => {
    const { written, summary } = await read("no-pages", { ...byHand, GITHUB_RUN_ATTEMPT: "2" }, "true");
    expect(labels(written)).toEqual([]);
    expect(summary).toContain(
      "can't approve this run: this run is a re-run, which keeps its first attempt's tallied.yml: start a new run",
    );
  });

  test("with no event payload to name the default branch, nothing is approved, and the summary says why", async () => {
    const { written, summary } = await read(
      "no-pages",
      { ...byHand, GITHUB_EVENT_PATH: join(root, "missing.json") },
      "true",
    );
    expect(labels(written)).toEqual([]);
    expect(summary).toContain("can't approve this run: the run's event payload doesn't name the default branch");
  });

  test("collects with each approved source's token and the emails, and publishes the activity", async () => {
    const calls: CollectInput[] = [];
    const { error, written } = await read("deployed", {}, "", fakeCollect(calls));
    expect(error).toBeUndefined();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.sources).toEqual([{ label: "s1", token: "github_pat_test1", ownerLogin: undefined }]);
    expect(calls[0]?.emails).toEqual(["octo@example.com", "other@example.com"]);
    expect(calls[0]?.talliedOwner).toBe("octo-cat");
    const total = written.days.find((day: { group: string | null }) => day.group === null);
    expect(total).toMatchObject({ date: "2026-12-01", commits: 2, linesAdded: 10 });
    // The followers collect returns reach the data file.
    expect(written.followers).toBe(5);
    expect(JSON.stringify(written)).not.toContain("acme");
  });

  test("the deployed file's repos reach the data file: one it showed by name, now private on GitHub, is counted", async () => {
    const base = fakeCollect([]);
    const madePrivate = async (input: CollectInput): Promise<CollectResult> => {
      const collected = await base(input);
      return {
        ...collected,
        repos: collected.repos.map((r) =>
          r.name === "octo-cat/tool" ? { ...r, private: true, privateOnGitHub: true } : r,
        ),
      };
    };
    const { error, written } = await read("deployed", {}, "", madePrivate);
    expect(error).toBeUndefined();
    expect(written.visibility).toEqual({ madePublic: [], madePrivate: 1 });
    expect(JSON.stringify(written)).not.toContain("octo-cat/tool");
    // Unchanged, the same repos say nothing about visibility.
    expect((await read("deployed")).written).not.toHaveProperty("visibility");
  });

  test("the deployed file's anonymous rows reach the data file: one whose repo is now public is listed by name", async () => {
    const withRow = `${CONFIG}private:\n  anonymousRows:\n    - id: R_kgDOpublic1\n      number: 4\n`;
    await writeFile(join(root, "tallied.yml"), withRow);
    const base = fakeCollect([]);
    // The deployed file showed octo-cat/tool as Private project 4, from when it was private.
    deployed = async () => {
      const repos = (await base({} as CollectInput)).repos.map((r) =>
        r.name === "octo-cat/tool" ? { ...r, private: true, privateOnGitHub: true } : r,
      );
      const result = await readRun({
        configText: withRow,
        configName: "tallied.yml",
        now: new Date("2026-12-01T06:00:00Z"),
        talliedOwner: "octo-cat",
        approved: undefined,
        approveWidening: true,
        activity: activityOf({ repos, days: [] }),
      });
      if (!result.ok) throw new Error(result.problems.join("\n"));
      return result.files[0]?.text ?? "";
    };
    const { error, written } = await read("deployed");
    expect(error).toBeUndefined();
    expect(written.visibility).toEqual({ madePublic: [{ number: 4, name: "octo-cat/tool" }], madePrivate: 0 });
  });

  test("says in the summary when the sources left contributions elsewhere out", async () => {
    const base = fakeCollect([]);
    const leftOut = async (input: CollectInput): Promise<CollectResult> => ({
      ...(await base(input)),
      elsewhereLeftOut: true,
    });
    const { error, written, summary } = await read("no-pages", byHand, "true", leftOut);
    expect(error).toBeUndefined();
    expect(written.settings.contributionsElsewhere).toBe(true);
    expect(summary).toContain(ELSEWHERE_LEFT_OUT);
  });

  test("reads no source that isn't approved yet", async () => {
    const calls: CollectInput[] = [];
    const { written } = await read("no-pages", {}, "", fakeCollect(calls));
    expect(calls).toHaveLength(0);
    expect(labels(written)).toEqual([]);
  });

  test("stops when an approved source's token isn't set, naming only the secret", async () => {
    const calls: CollectInput[] = [];
    const { error, log, written } = await read("deployed", { TALLIED_SOURCE_1: "" }, "", fakeCollect(calls));
    expect(error?.message).toContain("1 problem(s) found");
    expect(log).toContain("::error::source s1: TALLIED_SOURCE_1 isn't set; add it to the read step's env");
    expect(written).toBeUndefined();
    expect(calls).toHaveLength(0);
  });

  test("stops on a problem collect finds in the config, naming the file and the place", async () => {
    const problem = "groups[0].repos[0]: that repo is a fork";
    const { error, log, written } = await read("deployed", {}, "", fakeCollect([], undefined, [problem]));
    expect(error?.message).toContain("1 problem(s) found");
    expect(log).toContain(`::error::${join(root, "tallied.yml")} ${problem}`);
    expect(written).toBeUndefined();
  });

  test("collects nothing for a config that doesn't read", async () => {
    await writeFile(join(root, "tallied.yml"), "schemaVersion: nope\n");
    const calls: CollectInput[] = [];
    const { error, written } = await read("deployed", {}, "", fakeCollect(calls));
    expect(error).toBeDefined();
    expect(calls).toHaveLength(0);
    expect(written).toBeUndefined();
  });

  test("replaces any other failure of the sources with a fixed message naming its class", async () => {
    const { error, log } = await read("deployed", {}, "", fakeCollect([], new TypeError("acme-labs/client-app broke")));
    expect(error?.message).toBe("Collecting from the sources failed unexpectedly (TypeError); nothing was written.");
    expect(log).not.toContain("client-app");
  });

  test("names an unexpected error's class only when it's a plain word, and never its text", async () => {
    const odd = Object.assign(new Error("acme-labs/client-app"), { name: "Bad Name/acme" });
    for (const thrown of ["acme-labs/client-app", odd]) {
      const { error, log } = await read("deployed", {}, "", fakeCollect([], thrown));
      expect(error?.message).toBe("Collecting from the sources failed unexpectedly; nothing was written.");
      expect(log).not.toContain("client-app");
    }
  });

  test("passes a fine-grained source's <secret>_OWNER, trimmed, and ignores one that's only spaces", async () => {
    const calls: CollectInput[] = [];
    await read("deployed", { TALLIED_SOURCE_1_OWNER: " acme-labs " }, "", fakeCollect(calls));
    expect(calls[0]?.sources).toEqual([{ label: "s1", token: "github_pat_test1", ownerLogin: "acme-labs" }]);
    const blank: CollectInput[] = [];
    await read("deployed", { TALLIED_SOURCE_1_OWNER: "   " }, "", fakeCollect(blank));
    expect(blank[0]?.sources[0]?.ownerLogin).toBeUndefined();
  });

  test("splits TALLIED_EMAILS on commas and new lines", async () => {
    const calls: CollectInput[] = [];
    await read("deployed", { TALLIED_EMAILS: "a@example.com\nb@example.com,\n" }, "", fakeCollect(calls));
    expect(calls[0]?.emails).toEqual(["a@example.com", "b@example.com"]);
  });

  test("stops on a source's failure, naming only its label", async () => {
    const failing = fakeCollect([], new SourceError("source s1: a GraphQL query failed: GitHub answered 401"));
    const { error, log, written } = await read("deployed", {}, "", failing);
    expect(error).toBeDefined();
    expect(log).toContain("source s1: a GraphQL query failed: GitHub answered 401");
    expect(written).toBeUndefined();
  });

  test("masks the tokens, emails, owner and private names before anything about the run is logged", async () => {
    const { log } = await read("deployed", {
      TALLIED_SOURCE_1_OWNER: "owner-only-login",
      TALLIED_FINGERPRINT_KEY: "a-fingerprint-key-for-tests",
    });
    const lines = log.split("\n");
    const firstOther = lines.findIndex((line) => line !== "" && !line.startsWith("::add-mask::"));
    expect(firstOther).toBeGreaterThan(0);
    for (const term of [
      "github_pat_test1",
      "a-fingerprint-key-for-tests",
      "owner-only-login",
      "octo@example.com",
      "other@example.com",
      "acme-labs",
      "acme-labs/client-app",
      "client-app",
      "R_kgDOsecret1",
      "O_acme",
      "700002",
    ]) {
      const at = lines.indexOf(`::add-mask::${term}`);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(at).toBeLessThan(firstOther);
    }
  });

  test("the token is masked before anything else is logged", async () => {
    const { log } = await read("deployed");
    expect(log.startsWith("::add-mask::ghs_test")).toBe(true);
  });
});

describe("the Pages address", () => {
  test("is <owner>.github.io/<repo>/, in lowercase for the owner, or the root for a repo named <owner>.github.io", () => {
    expect(pagesAddress("Octo-Cat/Stats")).toBe("https://octo-cat.github.io/Stats/");
    expect(pagesAddress("octo-cat/Octo-Cat.github.io")).toBe("https://octo-cat.github.io/");
  });
});

describe("main freshness", () => {
  async function check(site: Site, now: string, env: Record<string, string> = {}) {
    const summary: string[] = [];
    const log: string[] = [];
    const asked: string[] = [];
    const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
      asked.push(String(input));
      return fakeFetch(site)(input, init);
    }) as typeof fetch;
    const fullEnv = {
      INPUT_COMMAND: "freshness",
      INPUT_TOKEN: "ghs_test",
      GITHUB_REPOSITORY: "octo-cat/stats",
      GITHUB_API_URL: API,
      GITHUB_STEP_SUMMARY: "summary.md",
      ...env,
    };
    const wf = workflow(
      fullEnv,
      (text) => log.push(text),
      () => {},
      (_path, text) => summary.push(text),
    );
    let error: Error | undefined;
    try {
      await main(wf, fullEnv, { fetch: fetcher, now: () => new Date(now) });
    } catch (e) {
      error = e as Error;
    }
    return { error, summary: summary.join(""), log: log.join(""), asked };
  }

  test("passes on a site that published within 36 hours, needing no out-dir, and adds nothing to the summary", async () => {
    // The deployed file was generated at 2026-12-01T06:00:00Z.
    const { error, log, summary, asked } = await check("deployed", "2026-12-02T12:00:00Z", { GITHUB_RUN_ID: "77" });
    expect(error).toBeUndefined();
    expect(log).toContain("tallied.json was published 30.0 hours ago, within 36.");
    expect(summary).toBe("");
    // The site is asked with the run's ID, so the Pages cache can't answer with a copy from before the last deploy.
    expect(asked).toEqual([`${API}/repos/octo-cat/stats/pages`, `${SITE}tallied.json?run=77`]);
  });

  test("a file dated a little in the future reads as just published", async () => {
    const { error, log } = await check("deployed", "2026-12-01T05:30:00Z");
    expect(error).toBeUndefined();
    expect(log).toContain("tallied.json was published 0.0 hours ago, within 36.");
  });

  test("fails on a stale site, with the reason in the summary", async () => {
    const { error, summary } = await check("deployed", "2026-12-02T19:00:00Z");
    expect(error?.message).toContain("tallied.json is 37 hours old, more than 36");
    expect(summary).toContain("## Tallied freshness alarm");
    expect(summary).toContain("may be turned off, or failing");
  });

  test("fails when the site can't be read, or has nothing published yet", async () => {
    const broken = await check("broken", "2026-12-02T12:00:00Z");
    expect(broken.error?.message).toBe("The site couldn't be read: the Pages API answered 502.");
    expect(broken.summary).toBe(
      "## Tallied freshness alarm\n\nThe site couldn't be read: the Pages API answered 502.\n",
    );
    const none = await check("no-pages", "2026-12-02T12:00:00Z");
    expect(none.error?.message).toStartWith("Nothing to check:");
    expect(none.summary).toContain("Nothing to check:");
  });

  test("fails without the token, before asking anything", async () => {
    const { error, asked } = await check("deployed", "2026-12-02T12:00:00Z", { INPUT_TOKEN: "" });
    expect(error?.message).toBe("freshness needs the token input (the workflow's GITHUB_TOKEN) for the Pages API.");
    expect(asked).toEqual([]);
  });

  test("read and write still need out-dir, now action.yml no longer requires it", async () => {
    for (const command of ["read", "write"]) {
      const { error, asked } = await check("deployed", "2026-12-02T12:00:00Z", {
        INPUT_COMMAND: command,
        INPUT_CONFIG: "tallied.yml",
      });
      expect(error?.message).toBe("Input required and not supplied: out-dir");
      expect(asked).toEqual([]);
    }
  });

  test("an unknown command names them all", async () => {
    const { error } = await check("deployed", "2026-12-02T12:00:00Z", { INPUT_COMMAND: "fresh" });
    expect(error?.message).toBe('Unknown command "fresh": use read, write, freshness or due.');
  });
});

describe("main due", () => {
  async function due(site: Site, now: string, env: Record<string, string> = {}, config = CONFIG) {
    await writeFile(join(root, "tallied.yml"), config);
    const outputs: string[] = [];
    const summary: string[] = [];
    const log: string[] = [];
    const asked: string[] = [];
    const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
      asked.push(String(input));
      return fakeFetch(site)(input, init);
    }) as typeof fetch;
    const fullEnv = {
      INPUT_COMMAND: "due",
      INPUT_TOKEN: "ghs_test",
      INPUT_CONFIG: join(root, "tallied.yml"),
      GITHUB_REPOSITORY: "octo-cat/stats",
      GITHUB_API_URL: API,
      GITHUB_EVENT_NAME: "schedule",
      GITHUB_STEP_SUMMARY: "summary.md",
      GITHUB_OUTPUT: "output.txt",
      ...env,
    };
    const wf = workflow(
      fullEnv,
      (text) => log.push(text),
      () => {},
      (path, text) => (path === "output.txt" ? outputs : summary).push(text),
    );
    let error: Error | undefined;
    try {
      await main(wf, fullEnv, { fetch: fetcher, now: () => new Date(now) });
    } catch (e) {
      error = e as Error;
    }
    return { error, outputs: outputs.join(""), summary: summary.join(""), log: log.join(""), asked };
  }

  // The deployed file was generated at 2026-12-01T06:00:00Z; the config's hour is the default, 06:00 UTC.
  test("a scheduled wake after the site published that day isn't due, and says so in the summary", async () => {
    const { error, outputs, log, summary } = await due("deployed", "2026-12-01T09:17:00Z");
    expect(error).toBeUndefined();
    expect(outputs).toBe("due=false\n");
    expect(log).toContain("Not due: the site published at 2026-12-01T06:00:00Z");
    expect(summary).toContain("Not due, so nothing ran");
  });

  test("the next day's hour makes it due", async () => {
    const { outputs, log } = await due("deployed", "2026-12-02T06:17:00Z");
    expect(outputs).toBe("due=true\n");
    expect(log).toContain("Due: 06:00 UTC came at 2026-12-02T06:00:00.000Z, since the site last published.");
  });

  test("the config's hour and time zone count", async () => {
    const config = `${CONFIG}timezone: Asia/Tokyo\nschedule: { hour: 22 }\n`;
    // 22:00 in Tokyo is 13:00 UTC.
    expect((await due("deployed", "2026-12-01T12:17:00Z", {}, config)).outputs).toBe("due=false\n");
    expect((await due("deployed", "2026-12-01T13:17:00Z", {}, config)).outputs).toBe("due=true\n");
  });

  test("a run started by hand is due without reading the config or the site", async () => {
    const { outputs, asked } = await due("deployed", "2026-12-01T09:17:00Z", {
      GITHUB_EVENT_NAME: "workflow_dispatch",
    });
    expect(outputs).toBe("due=true\n");
    expect(asked).toEqual([]);
  });

  test("nothing published or a site that can't be read: due in the hours after 06:00, with the reason logged", async () => {
    const none = await due("no-pages", "2026-12-02T07:17:00Z");
    expect(none.outputs).toBe("due=true\n");
    expect(none.log).toContain("the site's tallied.json:");
    expect((await due("broken", "2026-12-02T07:17:00Z")).outputs).toBe("due=true\n");
    // Later in the day it waits for tomorrow, so a site that stays broken isn't run every hour.
    expect((await due("broken", "2026-12-02T15:17:00Z")).outputs).toBe("due=false\n");
  });

  test("a refused or missing tallied.yml goes by the default hour, naming why", async () => {
    // 06:00 UTC on the 2nd has come since the 1st's publish.
    const refused = await due("deployed", "2026-12-02T06:17:00Z", {}, `${CONFIG}schedule: { hour: 24 }\n`);
    expect(refused.outputs).toBe("due=true\n");
    expect(refused.log).toContain("has problems the run would refuse, first at /schedule/hour");
    const missing = await due("deployed", "2026-12-02T06:17:00Z", { INPUT_CONFIG: join(root, "nowhere.yml") });
    expect(missing.outputs).toBe("due=true\n");
    expect(missing.log).toContain("nowhere.yml couldn't be read (ENOENT)");
  });

  test("a reason holding a line break from tallied.yml is logged on one line", async () => {
    // A map's keys are the file's own, and an issue's path names them.
    const config = `${CONFIG}cards: { languageColorOverrides: { "x\\n::error::y": "bad" } }\n`;
    const { log } = await due("deployed", "2026-12-02T06:17:00Z", {}, config);
    expect(log).toContain("first at /cards/languageColorOverrides/x ::error::y");
    const lines = log.split("\n").filter((line) => line.includes("Due:"));
    expect(lines).toHaveLength(1);
    expect(log).not.toMatch(/^::error::y/m);
  });

  test("needs the token", async () => {
    const { error } = await due("deployed", "2026-12-01T09:17:00Z", { INPUT_TOKEN: "" });
    expect(error?.message).toBe("due needs the token input (the workflow's GITHUB_TOKEN) for the Pages API.");
  });
});
