import { describe, expect, test } from "bun:test";
import { readDataFile, SCHEMA_VERSION } from "@tallied/core";
import { DATA_FILE_PATH } from "./paths.ts";
import { cardProblems, leakProblem, readRun, runSummary, toSeconds } from "./read-run.ts";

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
    "maxDataFileBytes" | "approved" | "approveWidening" | "activity" | "baseline" | "terms" | "sourceProblems"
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
function approvedSettings() {
  const result = run(config(), { approveWidening: true });
  if (!result.ok) throw new Error(result.problems.join("\n"));
  return JSON.parse(result.files[0]?.text ?? "{}").settings;
}

describe("readRun", () => {
  test("a valid config gives one compact data file that the data-file reader accepts", () => {
    const result = run(config());
    if (!result.ok) throw new Error(result.problems.join("\n"));
    expect(result.files.map((f) => f.path)).toEqual([DATA_FILE_PATH]);
    const text = result.files[0]?.text ?? "";
    const read = readDataFile(text);
    expect(read.ok && read.value.generatedAt).toBe("2026-12-02T06:00:00Z");
    expect(text.split("\n")).toHaveLength(2);
    expect(text.endsWith("}\n")).toBe(true);
  });

  test("the configured time zone is the data file's", () => {
    const result = run(config("timezone: Europe/Berlin"));
    expect(result.ok && JSON.parse(result.files[0]?.text ?? "{}").timezone).toBe("Europe/Berlin");
  });

  test("an invalid config stops the run and names the file and place, not the value", () => {
    const result = run(config().replace("label: s1", "label: acme-client"));
    expect(result).toEqual({ ok: false, problems: [expect.stringContaining("stats/tallied.yml /sources/0/label")] });
    expect(result.ok || result.problems.join("\n")).not.toContain("acme-client");
  });

  test("a config that isn't YAML stops the run without echoing the text", () => {
    const result = run("sources: [acme-client");
    expect(result.ok).toBe(false);
    expect(result.ok || result.problems.join("\n")).not.toContain("acme-client");
  });

  test("a data file over the size limit stops the run", () => {
    const result = run(config(), { maxDataFileBytes: 10 });
    expect(result.ok).toBe(false);
    expect(result.ok || result.problems).toEqual([
      expect.stringMatching(/^tallied\.json is \d+ bytes, over the 10-byte/),
    ]);
  });
});

describe("readRun and the widening gate", () => {
  test("no baseline and no approval: the source waits, nothing is collected, and the summary says so", () => {
    const result = run(config());
    if (!result.ok) throw new Error(result.problems.join("\n"));
    expect(result.wideningApproved).toBe(false);
    expect(result.changes).toEqual([{ kind: "source", path: "/sources/0" }]);
    expect(JSON.parse(result.files[0]?.text ?? "{}").settings.sources).toEqual([]);
    expect(result.summary).toContain("No approved settings yet");
    expect(result.summary).toContain("/sources/0: a new source");
    expect(result.summary).toContain("waiting for your approval");
  });

  test("approved by hand: the config is published as written, and the summary lists what was approved", () => {
    const result = run(config(), { approveWidening: true });
    if (!result.ok) throw new Error(result.problems.join("\n"));
    expect(JSON.parse(result.files[0]?.text ?? "{}").settings.sources.map((s: { label: string }) => s.label)).toEqual([
      "s1",
    ]);
    expect(result.summary).toContain("Published 1 change(s) you approved");
  });

  test("with the approved settings as baseline, nothing waits on a scheduled run", () => {
    const result = run(config(), { approved: approvedSettings() });
    if (!result.ok) throw new Error(result.problems.join("\n"));
    expect(result.changes).toEqual([]);
    expect(JSON.parse(result.files[0]?.text ?? "{}").settings.sources.map((s: { label: string }) => s.label)).toEqual([
      "s1",
    ]);
    expect(result.summary).toContain("nothing is waiting");
  });

  test("a change made since the baseline is held back until approved", () => {
    const withCount = config("private:\n  showCount: true");
    const held = run(withCount, { approved: approvedSettings() });
    if (!held.ok) throw new Error(held.problems.join("\n"));
    expect(JSON.parse(held.files[0]?.text ?? "{}").settings.showCount).toBe(false);
    expect(held.summary).toContain("/private/showCount: the private-repo count turned on");
    const approved = run(withCount, { approved: approvedSettings(), approveWidening: true });
    expect(approved.ok && JSON.parse(approved.files[0]?.text ?? "{}").settings.showCount).toBe(true);
  });
});

describe("runSummary", () => {
  test("says why there's no baseline", () => {
    expect(runSummary([], false, { outcome: "absent", reason: "this repo has no Pages site yet" })).toContain(
      "No approved settings yet (this repo has no Pages site yet)",
    );
  });

  test("on the first approved run, doesn't call the approved changes unapproved", () => {
    const summary = runSummary([{ kind: "source", path: "/sources/0" }], true, {
      outcome: "absent",
      reason: "no deployed tallied.json",
    });
    expect(summary).toContain("No approved settings before this run");
    expect(summary).not.toContain("nothing counts as approved");
    expect(summary).toContain("Published 1 change(s) you approved");
  });

  test("on an approved run past a baseline that couldn't be read, says so", () => {
    expect(runSummary([], true, { outcome: "failed", reason: "the Pages API answered 500" })).toContain(
      "couldn't be read (the Pages API answered 500); this run approved the config as written",
    );
  });

  test("names changes only by their place in the config, and says how to approve them", () => {
    const summary = runSummary([{ kind: "named-repo", path: "/named/repos/2" }], false, { outcome: "found" });
    expect(summary).toContain("- /named/repos/2: a new named repo");
    expect(summary).toContain('on the default branch with "Approve waiting changes" ticked');
  });
});

describe("the run summary goes through the leak test", () => {
  test("a private name in the summary stops the run, and the problem doesn't repeat it", () => {
    const result = run(config(), {
      activity: { repos: [{ id: "R_kgDOsecret", name: "acme/secret-app", private: true, groups: [] }], days: [] },
      baseline: { outcome: "absent", reason: "acme/secret-app" },
    });
    expect(result.ok).toBe(false);
    const problems = result.ok ? [] : result.problems;
    expect(problems.some((p) => p.startsWith("Leak test: private-repo-name in run summary"))).toBe(true);
    expect(problems.join("\n")).not.toContain("secret-app");
  });
});

describe("the sources' leak terms reach the leak test", () => {
  const activity = {
    repos: [{ id: "R_kgDOpublic9", name: "octo-cat/acme-labs.io", private: false, groups: ["All"] }],
    days: [],
  };

  test("an unnamed source owner's login in a published name stops the run, but only with the terms", () => {
    const withTerms = run(config(), {
      approveWidening: true,
      activity,
      terms: { unnamedOwners: [{ login: "acme-labs" }], emails: [] },
    });
    expect(withTerms.ok).toBe(false);
    const problems = withTerms.ok ? [] : withTerms.problems;
    expect(problems.some((p) => p.startsWith("Leak test: unnamed-owner in tallied.json"))).toBe(true);
    expect(run(config(), { approveWidening: true, activity }).ok).toBe(true);
  });

  test("a source's own failure stands as it is; a place in the config names the file", () => {
    const result = run(config(), {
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
  test("a text violation gives its line; a shape violation gives its path", () => {
    expect(leakProblem({ rule: "private-repo-name", path: "cards/a.svg", line: 12 })).toBe(
      "Leak test: private-repo-name in cards/a.svg:12",
    );
    expect(leakProblem({ rule: "row-not-opted-in", path: "/repos/2" })).toBe("Leak test: row-not-opted-in in /repos/2");
  });

  test("a card that breaks the allow-list gives the rule and line, and other files aren't card-checked", () => {
    const card = '<svg xmlns="http://www.w3.org/2000/svg">\n<script>acme-client</script>\n</svg>';
    const problems = cardProblems({ path: "cards/a.svg", text: card });
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((p) => /^Card check: [a-z-]+ in cards\/a\.svg:\d+$/.test(p))).toBe(true);
    expect(problems.join("\n")).not.toContain("acme-client");
    expect(cardProblems({ path: "tallied.json", text: card })).toEqual([]);
  });
});

describe("toSeconds", () => {
  test("drops milliseconds and keeps UTC", () => {
    expect(toSeconds(NOW)).toBe("2026-12-02T06:00:00Z");
  });
});

describe("the followers collect returns", () => {
  test("go into the data file when given, and are left out when not", () => {
    const withFollowers = run(config(), { activity: { repos: [], days: [], followers: 9 } });
    const without = run(config(), { activity: { repos: [], days: [] } });
    expect(
      withFollowers.ok &&
        JSON.parse(withFollowers.files.find((f) => f.path === "tallied.json")?.text ?? "{}").followers,
    ).toBe(9);
    expect(
      without.ok && "followers" in JSON.parse(without.files.find((f) => f.path === "tallied.json")?.text ?? "{}"),
    ).toBe(false);
  });
});
