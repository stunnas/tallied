import { describe, expect, test } from "bun:test";
import type { Issue, Parsed } from "./issues.ts";
import { MAX_CONFIG_BYTES, readConfig } from "./read-config.ts";

const MINIMAL = `schemaVersion: 0.1.0
sources:
  - { label: s1, kind: github, secret: TALLIED_SOURCE_1 }
`;

// A repo node ID in each form GitHub uses, made up for these tests.
const REPO_ID = "R_kgDOAbCdEf";
const LEGACY_REPO_ID = "MDEwOlJlcG9zaXRvcnkxMjM0NTY=";

function issuesOf(result: Parsed<unknown>): Issue[] {
  if (result.ok) throw new Error("expected the config to be refused");
  return result.issues;
}

function withSource(extra: string): string {
  return `${MINIMAL}${extra}`;
}

describe("readConfig accepts", () => {
  test("a minimal config, with every default filled in", () => {
    const result = readConfig(MINIMAL);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual({
      schemaVersion: "0.1.0",
      timezone: undefined,
      sources: [{ label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" }],
      groups: [{ label: "All", sources: ["s1"], repos: [], privateDetail: "counts", countReposYouDontOwn: true }],
      private: { default: "totals", detail: "counts", anonymousRows: [] },
      named: { repos: [], owners: [] },
      countReposYouDontOwn: true,
      coAuthoredLines: "none",
      exclude: [],
      languages: { top: 5, minShare: 0.01 },
    });
  });

  test("a full config, with comments, where groups inherit the global settings unless they set their own", () => {
    const result = readConfig(`# My stats
schemaVersion: 0.1.0
timezone: Europe/Berlin
sources:
  - label: s1
    kind: github
    secret: TALLIED_SOURCE_1 # personal account
  - { label: s2, kind: github, secret: TALLIED_SOURCE_2 }
groups:
  - { label: Personal, sources: [s1], repos: [octo-cat/hello.world] }
  - { label: Studio, sources: [s2], privateDetail: monthly, countReposYouDontOwn: false }
private:
  detail: daily
  anonymousRows: [${REPO_ID}]
named:
  repos: [${LEGACY_REPO_ID}]
  owners: [octo-cat]
countReposYouDontOwn: true
coAuthoredLines: split
exclude: ["docs/**", "*.snap"]
languages: { top: 8, minShare: 0.02 }
`);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.groups).toEqual([
      {
        label: "Personal",
        sources: ["s1"],
        repos: ["octo-cat/hello.world"],
        privateDetail: "daily",
        countReposYouDontOwn: true,
      },
      { label: "Studio", sources: ["s2"], repos: [], privateDetail: "monthly", countReposYouDontOwn: false },
    ]);
    expect(result.value.timezone).toBe("Europe/Berlin");
    expect(result.value.coAuthoredLines).toBe("split");
  });
});

describe("readConfig refuses what would put private things in a public file", () => {
  test.each([
    ["an org's node ID", "O_kgDOAbCdEf"],
    ["a user's node ID", "U_kgDOAbCdEf"],
    ["a legacy org node ID", "MDEyOk9yZ2FuaXphdGlvbjk5MTk="],
    ["a repo name instead of an ID", "octo-cat/secret-project"],
  ])("%s in private.anonymousRows", (_, id) => {
    const issues = issuesOf(readConfig(withSource(`private:\n  anonymousRows: [${id}]\n`)));
    expect(issues.map((i) => i.path)).toContain("/private/anonymousRows/0");
  });

  test("an org node ID in named.repos", () => {
    const issues = issuesOf(readConfig(withSource("named:\n  repos: [O_kgDOAbCdEf]\n")));
    expect(issues.map((i) => i.path)).toContain("/named/repos/0");
  });

  test("a source label that isn't neutral", () => {
    const issues = issuesOf(readConfig(MINIMAL.replace("label: s1", "label: acme-corp")));
    expect(issues.map((i) => i.path)).toContain("/sources/0/label");
  });

  test.each([
    ["a token-like value", "ghp_not_a_real_token"],
    ["an owner-named secret", "TALLIED_ACME_TOKEN"],
  ])("%s as a source's secret", (_, secret) => {
    const issues = issuesOf(readConfig(MINIMAL.replace("TALLIED_SOURCE_1", secret)));
    expect(issues.map((i) => i.path)).toContain("/sources/0/secret");
  });

  test("a field the schema doesn't know, such as an email list", () => {
    const issues = issuesOf(readConfig(withSource("emails: [me@example.com]\n")));
    expect(issues.some((i) => i.path === "" || i.path === "/emails")).toBe(true);
  });

  test("messages never quote the value that failed", () => {
    const issues = issuesOf(readConfig(withSource("private:\n  anonymousRows: [octo-cat/secret-project]\n")));
    expect(JSON.stringify(issues)).not.toContain("secret-project");
  });
});

describe("readConfig refuses a config whose parts don't fit together", () => {
  test("a group that names a source not in sources", () => {
    const issues = issuesOf(readConfig(withSource("groups:\n  - { label: Work, sources: [s2] }\n")));
    expect(issues).toContainEqual({ path: "/groups/0/sources/0", message: "names no source in sources (s2)" });
  });

  test("a group with no sources and no repos", () => {
    const issues = issuesOf(readConfig(withSource("groups:\n  - { label: Empty }\n")));
    expect(issues).toContainEqual({ path: "/groups/0", message: "has no sources and no repos" });
  });

  test("repeated source labels, secret names and group labels", () => {
    const text = `schemaVersion: 0.1.0
sources:
  - { label: s1, kind: github, secret: TALLIED_SOURCE_1 }
  - { label: s1, kind: github, secret: TALLIED_SOURCE_1 }
groups:
  - { label: Work, sources: [s1, s1] }
  - { label: Work, sources: [s1] }
`;
    const paths = issuesOf(readConfig(text)).map((i) => i.path);
    expect(paths).toEqual(
      expect.arrayContaining(["/sources/1/label", "/sources/1/secret", "/groups/1/label", "/groups/0/sources/1"]),
    );
  });

  test("a repo that is both named and anonymous", () => {
    const issues = issuesOf(
      readConfig(withSource(`private:\n  anonymousRows: [${REPO_ID}]\nnamed:\n  repos: [${REPO_ID}]\n`)),
    );
    expect(issues.map((i) => i.path)).toContain("/private/anonymousRows/0");
  });

  test("the same owner twice, in different case", () => {
    const issues = issuesOf(readConfig(withSource("named:\n  owners: [Octo-Cat, octo-cat]\n")));
    expect(issues.map((i) => i.path)).toContain("/named/owners/1");
  });

  test("a time zone that matches the pattern but doesn't exist", () => {
    const issues = issuesOf(readConfig(withSource("timezone: Mars/Olympus_Mons\n")));
    expect(issues).toContainEqual({ path: "/timezone", message: "is not a time zone this runtime knows" });
  });

  test.each([
    ["languages.top below 3", "languages: { top: 2 }\n", "/languages/top"],
    ["languages.top above 8", "languages: { top: 9 }\n", "/languages/top"],
    ["languages.top not a whole number", "languages: { top: 4.5 }\n", "/languages/top"],
    ["languages.minShare above 0.2", "languages: { minShare: 0.5 }\n", "/languages/minShare"],
    ["an unknown private-detail level", "private: { detail: everything }\n", "/private/detail"],
    ["an unknown private default", "private: { default: names }\n", "/private/default"],
  ])("%s", (_, extra, path) => {
    expect(issuesOf(readConfig(withSource(extra))).map((i) => i.path)).toContain(path);
  });

  test("no sources at all", () => {
    expect(issuesOf(readConfig("schemaVersion: 0.1.0\nsources: []\n")).map((i) => i.path)).toContain("/sources");
  });
});

describe("readConfig refuses unsafe or unreadable YAML", () => {
  test("a syntax error, reported by code and position without quoting the line", () => {
    const issues = issuesOf(readConfig("schemaVersion: 0.1.0\nsources: [secret-project\n"));
    expect(issues.length).toBeGreaterThan(0);
    for (const issue of issues) {
      expect(issue.message).toStartWith("YAML ");
      expect(issue.message).not.toContain("secret-project");
    }
  });

  test("a duplicate key", () => {
    const issues = issuesOf(readConfig(`${MINIMAL}schemaVersion: 0.1.0\n`));
    expect(issues[0]?.message).toStartWith("YAML DUPLICATE_KEY");
  });

  test("aliases, which could expand a small file into a huge one", () => {
    const text = `schemaVersion: 0.1.0
sources:
  - &a { label: s1, kind: github, secret: TALLIED_SOURCE_1 }
groups:
  - { label: A, sources: [s1] }
exclude: [*a]
`;
    expect(issuesOf(readConfig(text))[0]?.message).toContain("aliases");
  });

  test("a custom tag, which the parser would otherwise turn into a plain string", () => {
    const issues = issuesOf(readConfig(`${MINIMAL}exclude: [!!js/function "x"]\n`));
    expect(issues[0]?.message).toStartWith("YAML TAG_RESOLVE_FAILED");
  });

  test("a file larger than the limit, before parsing it", () => {
    const issues = issuesOf(readConfig(`${MINIMAL}#${"x".repeat(MAX_CONFIG_BYTES)}\n`));
    expect(issues).toEqual([{ path: "", message: `is larger than ${MAX_CONFIG_BYTES} bytes` }]);
  });

  test.each([
    ["missing", "sources: []\n", "is missing or not a version such as 0.1.0"],
    ["not a version", "schemaVersion: one\n", "is missing or not a version such as 0.1.0"],
    ["newer", "schemaVersion: 0.2.0\n", "is 0.2.0, newer than this version of Tallied reads"],
    ["older", "schemaVersion: 0.0.1\n", "is 0.0.1, older than this version of Tallied reads"],
  ])("a schemaVersion that's %s", (_, text, message) => {
    expect(issuesOf(readConfig(text))).toEqual([{ path: "/schemaVersion", message }]);
  });

  test("a document that isn't a mapping", () => {
    expect(issuesOf(readConfig("- just\n- a list\n"))[0]?.path).toBe("/schemaVersion");
  });
});
