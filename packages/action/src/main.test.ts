// Runs main's read command end to end, with a fake fetch standing in for the Pages API and site, and a temporary
// folder for the config, the event payload and out-dir.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SCHEMA_VERSION } from "@tallied/core";
import { main } from "./main.ts";
import { readRun } from "./read-run.ts";
import { workflow } from "./workflow.ts";

const API = "https://api.github.test";
const SITE = "https://octo-cat.github.io/stats/";
const CONFIG = `schemaVersion: ${SCHEMA_VERSION}\nsources:\n  - label: s1\n    kind: github\n    secret: TALLIED_SOURCE_1\n`;

let root = "";
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "tallied-main-test-"));
  await writeFile(join(root, "tallied.yml"), CONFIG);
  await writeFile(join(root, "event.json"), JSON.stringify({ repository: { default_branch: "main" } }));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

/** The data file an approved run deploys: the baseline that approves source s1. */
function approvedFile(): string {
  const result = readRun({
    configText: CONFIG,
    configName: "tallied.yml",
    now: new Date("2026-12-01T06:00:00Z"),
    talliedOwner: "octo-cat",
    approved: undefined,
    approveWidening: true,
  });
  if (!result.ok) throw new Error(result.problems.join("\n"));
  return result.files[0]?.text ?? "";
}

type Site = "deployed" | "no-pages" | "broken";

function fakeFetch(site: Site): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = String(input);
    if (url === `${API}/repos/octo-cat/stats/pages`) {
      if (site === "no-pages") return new Response("", { status: 404 });
      if (site === "broken") return new Response("", { status: 502 });
      return Response.json({ html_url: SITE });
    }
    if (url.startsWith(`${SITE}tallied.json`)) return new Response(approvedFile());
    throw new TypeError("fetch failed");
  }) as typeof fetch;
}

async function read(site: Site, env: Record<string, string> = {}, approve = "") {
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
    await main(wf, fullEnv, { fetch: fakeFetch(site), now: () => new Date("2026-12-02T06:00:00Z") });
  } catch (e) {
    error = e as Error;
  }
  const out = join(root, "out", "tallied.json");
  const written = existsSync(out) ? JSON.parse(await readFile(out, "utf8")) : undefined;
  return { error, summary: summary.join(""), log: log.join(""), written };
}

const byHand = { GITHUB_EVENT_NAME: "workflow_dispatch" };
const labels = (file: { settings: { sources: { label: string }[] } }) => file.settings.sources.map((s) => s.label);

describe("main read", () => {
  test("a scheduled run publishes what the deployed baseline approved", async () => {
    const { error, written, summary } = await read("deployed");
    expect(error).toBeUndefined();
    expect(labels(written)).toEqual(["s1"]);
    expect(summary).toContain("nothing is waiting");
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
    const { error, written, summary } = await read("broken", byHand, "true");
    expect(error).toBeUndefined();
    expect(labels(written)).toEqual(["s1"]);
    expect(summary).toContain("this run approved the config as written");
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

  test("the token is masked before anything else is logged", async () => {
    const { log } = await read("deployed");
    expect(log.startsWith("::add-mask::ghs_test")).toBe(true);
  });
});
