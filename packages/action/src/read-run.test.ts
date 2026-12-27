import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { readDataFile, SCHEMA_VERSION, scanText } from "@tallied/core";
import { fingerprinter } from "./fingerprint.ts";
import { DATA_FILE_PATH } from "./paths.ts";
import {
  activityOf,
  cardProblems,
  cardsSummary,
  ELSEWHERE_LEFT_OUT,
  leakProblem,
  NUMBERS_FROM_BASELINE,
  readRun,
  runSummary,
  toSeconds,
  withoutFontData,
  withoutKeySummary,
} from "./read-run.ts";

// The card tests draw every card, at both widths, some of them twice.
setDefaultTimeout(30_000);
const NOW = new Date("2026-12-02T06:00:00.123Z");

function config(extra = ""): string {
  return [
    `schemaVersion: ${SCHEMA_VERSION}`,
    "sources:",
    "  - label: s1",
    "    kind: github",
    "    secret: TALLIED_SOURCE_1",
    extra,
  ].join("\n");
}

type Extra = Partial<
  Pick<
    Parameters<typeof readRun>[0],
    | "maxDataFileBytes"
    | "approved"
    | "approveWidening"
    | "activity"
    | "baseline"
    | "terms"
    | "sourceProblems"
    | "cards"
    | "elsewhereLeftOut"
    | "dashboard"
    | "lastPublish"
    | "fingerprint"
  >
>;
const run = (configText: string, extra: Extra = {}) =>
  readRun({
    configText,
    configName: "stats/tallied.yml",
    now: NOW,
    talliedOwner: "octo-cat",
    approved: undefined,
    approveWidening: false,
    ...extra,
  });

/** The settings a run publishes when everything in config() is approved. */
async function approvedSettings() {
  const result = await run(config(), { approveWidening: true });
  if (!result.ok) throw new Error(result.problems.join("\n"));
  return JSON.parse(result.files[0]?.text ?? "{}").settings;
}

describe("readRun", () => {
  test("a valid config gives one compact data file that the data-file reader accepts", async () => {
    const result = await run(config());
    if (!result.ok) throw new Error(result.problems.join("\n"));
    expect(result.files.map((f) => f.path)).toEqual([DATA_FILE_PATH]);
    const text = result.files[0]?.text ?? "";
    const read = readDataFile(text);
    expect(read.ok && read.value.generatedAt).toBe("2026-12-02T06:00:00Z");
    expect(text.split("\n")).toHaveLength(2);
    expect(text.endsWith("}\n")).toBe(true);
  });

  test("the configured time zone is the data file's", async () => {
    const result = await run(config("timezone: Europe/Berlin"));
    expect(result.ok && JSON.parse(result.files[0]?.text ?? "{}").timezone).toBe("Europe/Berlin");
  });

  test("an invalid config stops the run and names the file and place, not the value", async () => {
    const result = await run(config().replace("label: s1", "label: acme-client"));
    expect(result).toEqual({ ok: false, problems: [expect.stringContaining("stats/tallied.yml /sources/0/label")] });
    expect(result.ok || result.problems.join("\n")).not.toContain("acme-client");
  });

  test("a config that isn't YAML stops the run without echoing the text", async () => {
    const result = await run("sources: [acme-client");
    expect(result.ok).toBe(false);
    expect(result.ok || result.problems.join("\n")).not.toContain("acme-client");
  });

  test("a data file over the size limit stops the run", async () => {
    const result = await run(config(), { maxDataFileBytes: 10 });
    expect(result.ok).toBe(false);
    expect(result.ok || result.problems).toEqual([
      expect.stringMatching(/^tallied\.json is \d+ bytes, over the 10-byte/),
    ]);
  });
});

describe("readRun and the widening gate", () => {
  test("no baseline and no approval: the source waits, nothing is collected, and the summary says so", async () => {
    const result = await run(config());
    if (!result.ok) throw new Error(result.problems.join("\n"));
    expect(result.wideningApproved).toBe(false);
    expect(result.changes).toEqual([
      { kind: "source", path: "/sources/0" },
      { kind: "split-card", path: "/cards" },
      { kind: "contributions-elsewhere", path: "/sources" },
    ]);
    expect(JSON.parse(result.files[0]?.text ?? "{}").settings.sources).toEqual([]);
    expect(result.summary).toContain("No approved settings yet");
    expect(result.summary).toContain("/sources/0: a new source");
    expect(result.summary).toContain("waiting for your approval");
  });

  test("approved by hand: the config is published as written, and the summary lists what was approved", async () => {
    const result = await run(config(), { approveWidening: true });
    if (!result.ok) throw new Error(result.problems.join("\n"));
    expect(JSON.parse(result.files[0]?.text ?? "{}").settings.sources.map((s: { label: string }) => s.label)).toEqual([
      "s1",
    ]);
    expect(result.summary).toContain("Published 3 change(s) you approved");
  });

  test("with the approved settings as baseline, nothing waits on a scheduled run", async () => {
    const result = await run(config(), { approved: await approvedSettings() });
    if (!result.ok) throw new Error(result.problems.join("\n"));
    expect(result.changes).toEqual([]);
    expect(JSON.parse(result.files[0]?.text ?? "{}").settings.sources.map((s: { label: string }) => s.label)).toEqual([
      "s1",
    ]);
    expect(result.summary).toContain("nothing is waiting");
  });

  test("a change made since the baseline is held back until approved", async () => {
    const withCount = config("private:\n  showCount: true");
    const held = await run(withCount, { approved: await approvedSettings() });
    if (!held.ok) throw new Error(held.problems.join("\n"));
    expect(JSON.parse(held.files[0]?.text ?? "{}").settings.showCount).toBe(false);
    expect(held.summary).toContain("/private/showCount: the private-repo count turned on");
    const approved = await run(withCount, { approved: await approvedSettings(), approveWidening: true });
    expect(approved.ok && JSON.parse(approved.files[0]?.text ?? "{}").settings.showCount).toBe(true);
  });
});

describe("readRun and a group whose only active repo is private", () => {
  const PRIVATE_ID = "R_kgDOsecret";
  const groups = config("groups:\n  - { label: Client, sources: [s1] }");
  const day = (repo: string) => ({
    date: "2026-12-01",
    repo,
    commits: 2,
    prsOpened: 0,
    prsMerged: 0,
    reviews: 0,
    issuesOpened: 0,
    linesAdded: 0,
    linesRemoved: 0,
    importedAdded: 0,
    importedRemoved: 0,
    languages: [],
    commitHours: {},
    commitTypes: {},
    commitSizes: [0, 0, 0, 0, 0, 0],
    subjectLengths: [0, 0, 0, 0, 0],
    commitTimes: [],
  });
  // Another active repo outside the group too, so this one isn't the account's only active repo.
  const activity = (id = PRIVATE_ID) => ({
    repos: [
      { id, name: "octo-cat/secret", private: true, groups: ["Client"] },
      { id: "R_kgDOelsewh", name: "octo-cat/other-work", private: true, groups: [] },
    ],
    days: [day(id), day("R_kgDOelsewh")],
  });
  const key = fingerprinter("a test key that is long enough to be taken, 0123456789");
  const fileOf = (result: Awaited<ReturnType<typeof readRun>>) =>
    result.ok ? JSON.parse(result.files[0]?.text ?? "{}") : undefined;
  const clientRows = (result: Awaited<ReturnType<typeof readRun>>) =>
    (fileOf(result)?.days ?? []).filter((row: { group: string | null }) => row.group === "Client");

  test("waits until approved, then publishes by its fingerprint, and the next run keeps it", async () => {
    const approved = await approvedSettings();
    const held = await run(groups, {
      approved: { ...approved, groups: [{ label: "Client" }] },
      activity: activity(),
      fingerprint: key,
    });
    if (!held.ok) throw new Error(held.problems.join("\n"));
    expect(held.changes).toContainEqual({ kind: "private-group", path: "/groups/0" });
    expect(clientRows(held)).toEqual([]);
    expect(fileOf(held).heldGroups).toEqual(["Client"]);
    expect(held.summary).toContain("/groups/0: a group whose only active repo is private");
    const now = await run(groups, { approved, activity: activity(), fingerprint: key, approveWidening: true });
    if (!now.ok) throw new Error(now.problems.join("\n"));
    expect(clientRows(now)).toHaveLength(1);
    expect(fileOf(now).heldGroups).toBeUndefined();
    const settings = fileOf(now).settings;
    expect(settings.privateGroups).toEqual([{ label: "Client", fingerprint: key?.("Client", PRIVATE_ID) }]);
    expect(now.files[0]?.text).not.toContain(PRIVATE_ID);
    const next = await run(groups, { approved: settings, activity: activity(), fingerprint: key });
    expect(next.ok && next.changes).toEqual([]);
    expect(clientRows(next)).toHaveLength(1);
    // Another private repo taking the group over waits again.
    const other = await run(groups, { approved: settings, activity: activity("R_kgDOother1"), fingerprint: key });
    expect(other.ok && other.changes).toEqual([{ kind: "private-group", path: "/groups/0" }]);
    expect(clientRows(other)).toEqual([]);
    expect(fileOf(other).heldGroups).toEqual(["Client"]);
  });

  test("without the key it waits even on an approved run, and the summary says to add the secret", async () => {
    const result = await run(groups, {
      approved: await approvedSettings(),
      activity: activity(),
      approveWidening: true,
    });
    if (!result.ok) throw new Error(result.problems.join("\n"));
    expect(clientRows(result)).toEqual([]);
    expect(fileOf(result).settings.privateGroups).toEqual([]);
    expect(fileOf(result).heldGroups).toEqual(["Client"]);
    expect(result.summary).toContain(withoutKeySummary(["/groups/0"]));
    expect(result.summary).toContain("TALLIED_FINGERPRINT_KEY");
    expect(result.summary).not.toContain("nothing is waiting");
    // The test repo is called secret, which the leak test looks for in the summary: the note never says the word.
    expect(withoutKeySummary(["/groups/0"]).toLowerCase()).not.toContain("secret");
    expect(withoutKeySummary([])).toBe("");
  });
});

describe("readRun and anonymous row numbers", () => {
  const ROW = "R_kgDOrow001";
  const withRow = config(`private:\n  anonymousRows:\n    - id: ${ROW}\n      number: 1`);

  test("a published row removed without retiring its number is refused, even on an approved run", async () => {
    const result = await run(withRow, { approveWidening: true });
    if (!result.ok) throw new Error(result.problems.join("\n"));
    const approved = JSON.parse(result.files[0]?.text ?? "{}").settings;
    for (const approveWidening of [false, true]) {
      const removed = await run(config(), { approved, approveWidening });
      expect(removed.ok ? [] : removed.problems).toEqual([
        "stats/tallied.yml /private/retiredNumbers: is missing 1: an earlier publish showed that row, so once it's " +
          "removed its number goes here",
        NUMBERS_FROM_BASELINE,
      ]);
    }
  });

  test("an approved run with no last publish says the numbers weren't checked; one with a last publish doesn't", async () => {
    const first = await run(withRow, { approveWidening: true });
    if (!first.ok) throw new Error(first.problems.join("\n"));
    expect(first.summary).toContain("Anonymous row numbers weren't checked against a last publish");
    const approved = JSON.parse(first.files[0]?.text ?? "{}").settings;
    const next = await run(withRow, { approved, approveWidening: true });
    if (!next.ok) throw new Error(next.problems.join("\n"));
    expect(next.summary).not.toContain("weren't checked");
  });

  test("retiring the number publishes, and the data file keeps it for the next run", async () => {
    const first = await run(withRow, { approveWidening: true });
    if (!first.ok) throw new Error(first.problems.join("\n"));
    const approved = JSON.parse(first.files[0]?.text ?? "{}").settings;
    const retired = await run(config("private:\n  retiredNumbers: [1]"), { approved });
    if (!retired.ok) throw new Error(retired.problems.join("\n"));
    expect(JSON.parse(retired.files[0]?.text ?? "{}").settings.retiredNumbers).toEqual([1]);
  });
});

describe("readRun and the last publish", () => {
  const repo = { id: "R_kgDOsecret", name: "octo-cat/was-public", private: true, groups: [] };
  const lastPublish = {
    repos: [{ key: "r1", kind: "public" as const, name: "octo-cat/was-public", id: "R_kgDOsecret" }],
    anonymousRows: [],
  };

  test("a repo it showed as public that GitHub now says is private is counted in the data file, never named", async () => {
    const result = await run(config(), {
      approveWidening: true,
      activity: { repos: [{ ...repo, privateOnGitHub: true }], days: [] },
      lastPublish,
    });
    if (!result.ok) throw new Error(result.problems.join("\n"));
    const text = result.files[0]?.text ?? "";
    expect(JSON.parse(text).visibility).toEqual({ madePublic: [], madePrivate: 1 });
    expect(text).not.toContain("was-public");
  });

  test("without a last publish, the data file says nothing about visibility", async () => {
    const result = await run(config(), {
      approveWidening: true,
      activity: { repos: [{ ...repo, privateOnGitHub: true }], days: [] },
    });
    if (!result.ok) throw new Error(result.problems.join("\n"));
    expect(JSON.parse(result.files[0]?.text ?? "{}")).not.toHaveProperty("visibility");
  });
});

describe("runSummary", () => {
  test("says why there's no baseline", async () => {
    const summary = runSummary([], false, { outcome: "absent", reason: "this repo has no Pages site yet" });
    expect(summary).toContain("No approved settings yet (this repo has no Pages site yet)");
    // Unapproved, it publishes no rows that weren't approved, so there's no number to check.
    expect(summary).not.toContain("weren't checked");
  });

  test("on the first approved run, doesn't call the approved changes unapproved", async () => {
    const summary = runSummary([{ kind: "source", path: "/sources/0" }], true, {
      outcome: "absent",
      reason: "no deployed tallied.json",
    });
    expect(summary).toContain("No approved settings before this run");
    expect(summary).not.toContain("nothing counts as approved");
    expect(summary).toContain("Published 1 change(s) you approved");
  });

  test("on an approved run past a baseline that couldn't be read, says so", async () => {
    const summary = runSummary([], true, { outcome: "failed", reason: "the Pages API answered 500" });
    expect(summary).toContain("couldn't be read (the Pages API answered 500); this run approved the config as written");
    expect(summary).toContain("Anonymous row numbers weren't checked against a last publish");
  });

  test("names changes only by their place in the config, and says how to approve them", async () => {
    const summary = runSummary([{ kind: "named-repo", path: "/named/repos/2" }], false, { outcome: "found" });
    expect(summary).toContain("- /named/repos/2: a new named repo");
    expect(summary).toContain('on the default branch with "Approve waiting changes" ticked');
  });
});

describe("the run summary goes through the leak test", () => {
  test("a private name in the summary stops the run, and the problem doesn't repeat it", async () => {
    const result = await run(config(), {
      activity: { repos: [{ id: "R_kgDOsecret", name: "acme/secret-app", private: true, groups: [] }], days: [] },
      baseline: { outcome: "absent", reason: "acme/secret-app" },
    });
    expect(result.ok).toBe(false);
    const problems = result.ok ? [] : result.problems;
    expect(problems.some((p) => p.startsWith("Leak test: private-repo-name in run summary"))).toBe(true);
    expect(problems.join("\n")).not.toContain("secret-app");
  });
});

describe("where the dashboard signs in", () => {
  test("is published beside the dashboard, and goes through the leak test like any file", async () => {
    const signIn = { path: "dashboard/sign-in.json", text: '{"url":"https://tallied-sign-in.octo-cat.workers.dev"}\n' };
    const published = await run(config(), { dashboard: [signIn] });
    if (!published.ok) throw new Error(published.problems.join("\n"));
    expect(published.files).toContainEqual(signIn);
    // A Worker address that happens to hold a private repo's name stops the run, as any file would.
    const leaking = { ...signIn, text: '{"url":"https://secret-app.octo-cat.workers.dev"}\n' };
    const stopped = await run(config(), {
      dashboard: [leaking],
      activity: { repos: [{ id: "R_kgDOsecret", name: "acme/secret-app", private: true, groups: [] }], days: [] },
    });
    expect(stopped.ok ? [] : stopped.problems.filter((p) => p.includes("dashboard/sign-in.json")).length).toBe(1);
  });
});

describe("the sources' leak terms reach the leak test", () => {
  const activity = {
    repos: [{ id: "R_kgDOpublic9", name: "octo-cat/acme-labs.io", private: false, groups: ["All"] }],
    days: [],
  };

  test("an unnamed source owner's login in a published name stops the run, but only with the terms", async () => {
    const withTerms = await run(config(), {
      approveWidening: true,
      activity,
      terms: { unnamedOwners: [{ login: "acme-labs" }], emails: [] },
    });
    expect(withTerms.ok).toBe(false);
    const problems = withTerms.ok ? [] : withTerms.problems;
    expect(problems.some((p) => p.startsWith("Leak test: unnamed-owner in tallied.json"))).toBe(true);
    expect((await run(config(), { approveWidening: true, activity })).ok).toBe(true);
  });

  test("a source's own failure stands as it is; a place in the config names the file", async () => {
    const result = await run(config(), {
      sourceProblems: [
        "source s1: a GraphQL query failed: GitHub answered 401",
        "named.repos[0]: a fork",
        "private.anonymousRows[0]: a fork",
      ],
    });
    expect(result.ok ? [] : result.problems.slice(0, 3)).toEqual([
      "source s1: a GraphQL query failed: GitHub answered 401",
      "stats/tallied.yml named.repos[0]: a fork",
      "stats/tallied.yml private.anonymousRows[0]: a fork",
    ]);
  });
});

describe("problem messages name the rule and place, never the matched text", () => {
  test("a text violation gives its line; a shape violation gives its path", async () => {
    expect(leakProblem({ rule: "private-repo-name", path: "cards/a.svg", line: 12 })).toBe(
      "Leak test: private-repo-name in cards/a.svg:12",
    );
    expect(leakProblem({ rule: "row-not-opted-in", path: "/repos/2" })).toBe("Leak test: row-not-opted-in in /repos/2");
  });

  test("a card that breaks the allow-list gives the rule and line, and other files aren't card-checked", async () => {
    const card = '<svg xmlns="http://www.w3.org/2000/svg">\n<script>acme-client</script>\n</svg>';
    const problems = cardProblems({ path: "cards/a.svg", text: card });
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((p) => /^Card check: [a-z-]+ in cards\/a\.svg:\d+$/.test(p))).toBe(true);
    expect(problems.join("\n")).not.toContain("acme-client");
    expect(cardProblems({ path: "tallied.json", text: card })).toEqual([]);
  });
});

describe("toSeconds", () => {
  test("drops milliseconds and keeps UTC", async () => {
    expect(toSeconds(NOW)).toBe("2026-12-02T06:00:00Z");
  });
});

describe("the followers collect returns", () => {
  test("go into the data file when given, and are left out when not", async () => {
    const withFollowers = await run(config(), { activity: { repos: [], days: [], followers: 9 } });
    const without = await run(config(), { activity: { repos: [], days: [] } });
    expect(
      withFollowers.ok &&
        JSON.parse(withFollowers.files.find((f) => f.path === "tallied.json")?.text ?? "{}").followers,
    ).toBe(9);
    expect(
      without.ok && "followers" in JSON.parse(without.files.find((f) => f.path === "tallied.json")?.text ?? "{}"),
    ).toBe(false);
  });
});

describe("a run that draws cards", () => {
  const FONTS = new URL("../../render-cards/fonts/", import.meta.url);
  const cards = { fontsDir: FONTS, site: "https://octo-cat.github.io/stats/" };

  test("publishes the cards beside the data file, checks them, and ends the summary with the snippet", async () => {
    const result = await run(config(), { approveWidening: true, cards });
    if (!result.ok) throw new Error(result.problems.join("\n"));
    const paths = result.files.map((f) => f.path);
    expect(paths[0]).toBe(DATA_FILE_PATH);
    expect(paths).toContain("cards/profile.svg");
    expect(paths).toContain("cards/split-narrow.svg");
    expect(paths.slice(-2)).toEqual(["cards/README.md", "cards/look.json"]);
    expect(result.summary).toContain("### Cards");
    expect(result.summary).toContain('<img src="https://octo-cat.github.io/stats/cards/profile.svg"');
  });

  test("a scoped public repo whose owner also owns a counted private repo: the owner is already named by the repo", async () => {
    // acme isn't in named.owners and owns a counted private repo, so the leak test treats acme as unnamed, except
    // that acme/site is shown, so its owner is too ("shown anyway"). The scoped card adds no name tallied.json
    // doesn't already publish, and the private repo's name stays out of every file.
    const activity = {
      repos: [
        { id: "R_kgDOacmesite", name: "acme/site", private: false, groups: ["All"] },
        { id: "R_kgDOacmesec1", name: "acme/secret-app", private: true, groups: ["All"] },
      ],
      days: [],
    };
    const result = await run(config("cards:\n  scoped:\n    - { card: projects, repo: acme/site }"), {
      approveWidening: true,
      activity,
      cards,
    });
    if (!result.ok) throw new Error(result.problems.join("\n"));
    const text = (path: string) => result.files.find((f) => f.path === path)?.text ?? "";
    expect(text(DATA_FILE_PATH)).toContain('"acme/site"');
    expect(text("cards/projects-1.svg")).toContain("acme/site");
    for (const file of result.files) expect([file.path, file.text.includes("secret-app")]).toEqual([file.path, false]);
  });

  test("the Split card waits for the owner's approval, then is drawn", async () => {
    const waiting = await run(config(), { cards });
    if (!waiting.ok) throw new Error(waiting.problems.join("\n"));
    expect(waiting.files.some((f) => f.path.startsWith("cards/split"))).toBe(false);
    expect(waiting.files.find((f) => f.path === "cards/README.md")?.text).not.toContain("split.svg");
    expect(waiting.summary).toContain("/cards: the Split card, your public against your private work");
    expect(JSON.parse(waiting.files[0]?.text ?? "{}").settings.splitCard).toBe(false);
    const approved = await run(config(), { approveWidening: true, cards });
    if (!approved.ok) throw new Error(approved.problems.join("\n"));
    expect(approved.files.map((f) => f.path)).toContain("cards/split.svg");
    expect(JSON.parse(approved.files[0]?.text ?? "{}").settings.splitCard).toBe(true);
  });

  test("a scoped card naming a collected repo by node ID is drawn, through the data file's own key", async () => {
    const activity = {
      repos: [
        { id: "R_kgDOpublic1", name: "octo-cat/open-tool", private: false, groups: ["All"] },
        { id: "R_kgDOnamed01", name: "octo-cat/side-thing", private: true, groups: ["All"] },
      ],
      days: [],
    };
    const result = await run(
      config("named:\n  repos: [R_kgDOnamed01]\ncards:\n  scoped:\n    - { card: activity, repo: R_kgDOnamed01 }"),
      { approveWidening: true, activity, cards },
    );
    if (!result.ok) throw new Error(result.problems.join("\n"));
    expect(result.files.find((f) => f.path === "cards/activity-1.svg")?.text).toContain("octo-cat/side-thing");
  });

  test("a card the run can't draw stops it, naming the card or its place in the config", async () => {
    const result = await run(config("cards:\n  scoped:\n    - { card: profile, repo: R_kgDOunknown }"), {
      approveWidening: true,
      cards,
    });
    expect(result.ok ? [] : result.problems).toEqual([
      "stats/tallied.yml /cards/scoped/0: names no public or named repo in the data file",
    ]);
  });

  test("a card holding an unnamed private repo's name stops the run, by the leak test", async () => {
    // A group label is the user's own text; one that is a private repo's name puts it on the scoped card's title.
    const activity = {
      repos: [{ id: "R_kgDOsecret", name: "octo-cat/secret-app", private: true, groups: ["All"] }],
      days: [],
    };
    const result = await run(config("cards:\n  scoped:\n    - { card: rhythm, group: All }"), {
      approveWidening: true,
      activity,
      cards,
    });
    expect(result.ok).toBe(true);
    const leaking = await run(
      config(
        "groups:\n  - label: octo-cat/secret-app\n    sources: [s1]\ncards:\n  scoped:\n    - { card: rhythm, group: octo-cat/secret-app }",
      ),
      { approveWidening: true, activity, cards },
    );
    const problems = leaking.ok ? [] : leaking.problems;
    expect(problems.some((p) => p.startsWith("Leak test: private-repo-name in cards/rhythm-1.svg"))).toBe(true);
  });

  test("a group label that is an unnamed private repo's short name stops the run, by the leak test", async () => {
    // Labels are the user's free text, so the leak test doesn't count one as a word it may publish anyway.
    const activity = {
      repos: [{ id: "R_kgDOsecret", name: "octo-cat/secret-app", private: true, groups: [] }],
      days: [],
    };
    const harmless = await run(config("groups:\n  - label: Work\n    sources: [s1]"), {
      approveWidening: true,
      activity,
      cards,
    });
    expect(harmless.ok).toBe(true);
    const leaking = await run(config("groups:\n  - label: Secret-App\n    sources: [s1]"), {
      approveWidening: true,
      activity,
      cards,
    });
    const problems = leaking.ok ? [] : leaking.problems;
    expect(problems.some((p) => p.startsWith("Leak test: private-repo-name in "))).toBe(true);
  });
});

describe("contributions elsewhere through the run", () => {
  const activity = { repos: [], days: [], elsewhere: [{ date: "2026-11-30", contributions: 3 }] };

  test("are published once approved, and wait in the summary until then", async () => {
    const approved = await run(config(), { approveWidening: true, activity });
    if (!approved.ok) throw new Error(approved.problems.join("\n"));
    expect(JSON.parse(approved.files[0]?.text ?? "{}").elsewhere).toEqual([{ date: "2026-11-30", contributions: 3 }]);
    const waiting = await run(config(), { activity });
    if (!waiting.ok) throw new Error(waiting.problems.join("\n"));
    expect("elsewhere" in JSON.parse(waiting.files[0]?.text ?? "{}")).toBe(false);
    expect(waiting.summary).toContain("/sources: contributions elsewhere turned on");
  });

  test("left out because a source reads a private repo, say so in the summary while they're published", async () => {
    const leftOut = await run(config(), { approveWidening: true, elsewhereLeftOut: true });
    if (!leftOut.ok) throw new Error(leftOut.problems.join("\n"));
    expect(leftOut.summary).toContain(ELSEWHERE_LEFT_OUT);
    // Approval turns them on; the summary doesn't claim they were published.
    expect(leftOut.summary).toContain("/sources: contributions elsewhere turned on");
    expect(leftOut.summary).not.toMatch(/elsewhere[^\n]*published for the first time/);
    expect("elsewhere" in JSON.parse(leftOut.files[0]?.text ?? "{}")).toBe(false);
    // Not yet approved, they aren't published anyway, so there's nothing to explain.
    const waiting = await run(config(), { elsewhereLeftOut: true });
    if (!waiting.ok) throw new Error(waiting.problems.join("\n"));
    expect(waiting.summary).not.toContain(ELSEWHERE_LEFT_OUT);
    const read = await run(config(), { approveWidening: true });
    if (!read.ok) throw new Error(read.problems.join("\n"));
    expect(read.summary).not.toContain(ELSEWHERE_LEFT_OUT);
  });

  test("activityOf carries them from what the sources collected", () => {
    expect(activityOf({ repos: [], days: [], elsewhere: activity.elsewhere }).elsewhere).toEqual(activity.elsewhere);
    expect("elsewhere" in activityOf({ repos: [], days: [] })).toBe(false);
  });
});

describe("the cards summary", () => {
  test("names repeated scoped entries by their place, then folds the snippet", () => {
    const text = cardsSummary("<img>", ["/cards/scoped/1"]);
    expect(text).toContain("repeats an earlier card for the same group or repo: /cards/scoped/1.");
    expect(text.indexOf("/cards/scoped/1")).toBeLessThan(text.indexOf("<details>"));
    expect(cardsSummary("<img>")).not.toContain("Not drawn");
  });
});

describe("font data in the leak test", () => {
  const FONT = "data:font/ttf;base64,AAEAAA+acme/BBB";
  const card = { path: "cards/a.svg", text: `<style>@font-face{src:url("${FONT}")}</style><text>hi</text>` };

  test("only the fonts the renderer embedded are left out, so a chance match in their bytes can't stop a run", () => {
    expect(withoutFontData(card, [FONT]).text).toBe(
      '<style>@font-face{src:url("data:font/embedded")}</style><text>hi</text>',
    );
    expect(withoutFontData(card, [])).toBe(card);
  });

  test("a font's URL anywhere but inside its url() is still scanned", () => {
    const shown = { path: "cards/a.svg", text: `<text>${FONT}</text>` };
    expect(withoutFontData(shown, [FONT])).toBe(shown);
  });

  test("a private owner whose login happens to appear in a card's font bytes doesn't stop the run", async () => {
    const cards = {
      fontsDir: new URL("../../render-cards/fonts/", import.meta.url),
      site: "https://octo-cat.github.io/s/",
    };
    const first = await run(config(), { approveWidening: true, cards });
    if (!first.ok) throw new Error(first.problems.join("\n"));
    const font =
      first.files.find((f) => f.path === "cards/profile.svg")?.text.match(/base64,([A-Za-z0-9+/=]+)/)?.[1] ?? "";
    // A word in the font's base64 standing alone between + or / signs, as a login would be matched.
    const word = font.match(/(?<=[+/])[A-Za-z]{4,}(?=[+/])/)?.[0]?.toLowerCase() ?? "";
    expect(word).not.toBe("");
    // Without leaving the fonts out, the leak scan would stop the run on that word.
    const profile = first.files.find((f) => f.path === "cards/profile.svg") ?? { path: "", text: "" };
    const unstripped = scanText([profile], {
      privateRepoNames: [],
      privateRepoNodeIds: [],
      privateRepoDatabaseIds: [],
      unnamedOwners: [{ login: word }],
      emails: [],
      publishedWords: [],
    });
    expect(unstripped.map((v) => v.rule)).toContain("unnamed-owner");
    const again = await run(config(), {
      approveWidening: true,
      cards,
      terms: { unnamedOwners: [{ login: word }], emails: [] },
    });
    expect(again.ok ? [] : again.problems).toEqual([]);
  });

  test("text made to look like a font is still scanned", () => {
    const lookalike = { path: "cards/a.svg", text: "<text>data:font/ttf;base64,acme/secret-app</text>" };
    expect(withoutFontData(lookalike, [FONT]).text).toContain("secret-app");
  });
});
