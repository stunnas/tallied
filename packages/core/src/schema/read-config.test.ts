import { describe, expect, test } from "bun:test";
import linguist from "../languages/linguist-languages.json" with { type: "json" };
import { publish } from "../publish/publish.ts";
import { collected } from "../publish/publish-test-data.ts";
import { wideningChanges } from "../publish/widening.ts";
import type { Issue, Parsed } from "./issues.ts";
import { MAX_CONFIG_BYTES, readConfig } from "./read-config.ts";

const MINIMAL = `schemaVersion: 0.12.0
sources:
  - { label: s1, kind: github, secret: TALLIED_SOURCE_1 }
`;

// A repo node ID in each form GitHub uses, made up for these tests.
const REPO_ID = "R_kgDOAbCdEf";
const OTHER_REPO_ID = "R_kgDOGhIjKl";
const LEGACY_REPO_ID = "MDEwOlJlcG9zaXRvcnkxMjM0NTY=";

function issuesOf(result: Parsed<unknown>): Issue[] {
  if (result.ok) throw new Error("expected the config to be refused");
  return result.issues;
}

function pathsOf(text: string): string[] {
  return issuesOf(readConfig(text)).map((i) => i.path);
}

function withSource(extra: string): string {
  return `${MINIMAL}${extra}`;
}

describe("readConfig accepts", () => {
  test("a minimal config, with every default filled in", () => {
    expect(readConfig(MINIMAL)).toEqual({
      ok: true,
      value: {
        schemaVersion: "0.12.0",
        timezone: undefined,
        scheduleHour: 6,
        sources: [{ label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" }],
        groups: [{ label: "All", sources: ["s1"], repos: [], countReposYouDontOwn: true }],
        private: { default: "totals", anonymousRows: [], retiredNumbers: [], showCount: false },
        named: { repos: [], owners: [] },
        firstReviewTimes: false,
        splitCard: true,
        contributionsElsewhere: true,
        countReposYouDontOwn: true,
        coAuthoredLines: "none",
        exclude: [],
        languages: { top: 5, minShare: 0.01, hide: [] },
        cards: {
          layout: "signal",
          preset: "signal",
          mode: "auto",
          languageColors: undefined,
          languageMarks: "logo",
          languageLogos: "respect",
          languageColorOverrides: {},
          trophies: [],
          scoped: [],
        },
      },
    });
  });

  test("a full config, with comments, where groups inherit the global settings unless they set their own", () => {
    const result = readConfig(`# My stats
schemaVersion: 0.12.0
timezone: Europe/Berlin
sources:
  - label: s1
    kind: github
    secret: TALLIED_SOURCE_1 # personal account
  - { label: s2, kind: github, secret: TALLIED_SOURCE_2 }
groups:
  - { label: Personal, sources: [s1], repos: [octo-cat/hello.world] }
  - { label: Studio, sources: [s2], countReposYouDontOwn: true }
private:
  default: totals
  showCount: true
  anonymousRows: [{ id: ${REPO_ID}, number: 3 }]
named:
  repos: [${LEGACY_REPO_ID}]
  owners: [octo-cat]
firstReviewTimes: true
schedule: { hour: 22 }
countReposYouDontOwn: false
coAuthoredLines: split
exclude: ["docs/**", "*.snap"]
languages: { top: 8, minShare: 0.02, hide: [] }
cards: { layout: ledger, preset: deep-sea, mode: dark, languageColors: preset, languageMarks: square, languageLogos: recolor, languageColorOverrides: { TypeScript: "#ABCDEF", Other: "#123456" }, trophies: [night-owl, full-tally], scoped: [{ card: rhythm, group: Studio }, { card: languages, repo: octo-cat/hello }] }
`);
    expect(result).toEqual({
      ok: true,
      value: {
        schemaVersion: "0.12.0",
        timezone: "Europe/Berlin",
        scheduleHour: 22,
        sources: [
          { label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" },
          { label: "s2", kind: "github", secret: "TALLIED_SOURCE_2" },
        ],
        groups: [
          {
            label: "Personal",
            sources: ["s1"],
            repos: ["octo-cat/hello.world"],
            countReposYouDontOwn: false,
          },
          { label: "Studio", sources: ["s2"], repos: [], countReposYouDontOwn: true },
        ],
        private: {
          default: "totals",
          anonymousRows: [{ id: REPO_ID, number: 3, show: "everything" }],
          retiredNumbers: [],
          showCount: true,
        },
        named: { repos: [LEGACY_REPO_ID], owners: ["octo-cat"] },
        firstReviewTimes: true,
        splitCard: true,
        contributionsElsewhere: true,
        countReposYouDontOwn: false,
        coAuthoredLines: "split",
        exclude: ["docs/**", "*.snap"],
        languages: { top: 8, minShare: 0.02, hide: [] },
        cards: {
          layout: "ledger",
          preset: "deep-sea",
          mode: "dark",
          languageColors: "preset",
          languageMarks: "square",
          languageLogos: "recolor",
          languageColorOverrides: { TypeScript: "#abcdef", Other: "#123456" },
          trophies: ["night-owl", "full-tally"],
          scoped: [
            { card: "rhythm", group: "Studio" },
            { card: "languages", repo: "octo-cat/hello" },
          ],
        },
      },
    });
  });

  test("a cards block that sets some of the look, the rest left at its defaults", () => {
    const cards = (extra: string) => {
      const result = readConfig(withSource(extra));
      if (!result.ok) throw new Error("expected the config to be read");
      return result.value.cards;
    };
    expect(cards("cards: { layout: instrument }\n")).toEqual({
      layout: "instrument",
      preset: "signal",
      mode: "auto",
      languageColors: undefined,
      languageMarks: "logo",
      languageLogos: "respect",
      languageColorOverrides: {},
      trophies: [],
      scoped: [],
    });
    expect(cards("cards: { trophies: [steady] }\n")).toEqual({
      layout: "signal",
      preset: "signal",
      mode: "auto",
      languageColors: undefined,
      languageMarks: "logo",
      languageLogos: "respect",
      languageColorOverrides: {},
      trophies: ["steady"],
      scoped: [],
    });
  });

  test("a config exactly at the size limit", () => {
    const padding = MAX_CONFIG_BYTES - new TextEncoder().encode(`${MINIMAL}#\n`).length;
    expect(readConfig(`${MINIMAL}#${"x".repeat(padding)}\n`).ok).toBe(true);
  });
});

describe("readConfig refuses what would put private things in a public file", () => {
  test.each([
    ["an org's node ID", "O_kgDOAbCdEf"],
    ["a user's node ID", "U_kgDOAbCdEf"],
    ["a legacy org node ID", "MDEyOk9yZ2FuaXphdGlvbjk5MTk="],
    ["a repo name instead of an ID", "octo-cat/secret-project"],
  ])("%s in private.anonymousRows", (_, id) => {
    expect(pathsOf(withSource(`private:\n  anonymousRows: [{ id: ${id}, number: 1 }]\n`))).toContain(
      "/private/anonymousRows/0/id",
    );
  });

  test("an org node ID in named.repos", () => {
    expect(pathsOf(withSource("named:\n  repos: [O_kgDOAbCdEf]\n"))).toContain("/named/repos/0");
  });

  test("an org node ID in a group's repos, reported once for that entry", () => {
    expect(issuesOf(readConfig(withSource("groups:\n  - { label: A, repos: [O_kgDOAbCdEf] }\n")))).toEqual([
      { path: "/groups/0/repos/0", message: "matches none of the allowed forms" },
    ]);
  });

  test("a source label that isn't neutral", () => {
    expect(pathsOf(MINIMAL.replace("label: s1", "label: acme-corp"))).toContain("/sources/0/label");
  });

  test.each([
    ["a token-like value", "ghp_not_a_real_token"],
    ["an owner-named secret", "TALLIED_ACME_TOKEN"],
  ])("%s as a source's secret", (_, secret) => {
    expect(pathsOf(MINIMAL.replace("TALLIED_SOURCE_1", secret))).toContain("/sources/0/secret");
  });

  test("a field the schema doesn't know, reported without its name", () => {
    expect(issuesOf(readConfig(withSource("secretclient: [me@example.com]\n")))).toEqual([
      { path: "", message: "must not have additional properties" },
    ]);
  });

  test.each([
    ["only spaces", '"   "'],
    ["a line break", '"a\\nb"'],
    ["a direction-override mark", '"Studio\\u202e"'],
    ["a zero-width space", '"Stu\\u200bdio"'],
    ["a C1 line break", '"Stu\\x85dio"'],
    ["a line separator", '"Stu\\u2028dio"'],
    ["an Arabic letter mark", '"Stu\\u061cdio"'],
    ["a soft hyphen", '"Stu\\xaddio"'],
    ["a tag character", '"Studio\\U000E0041"'],
    ["more than 40 characters", `"${"a".repeat(41)}"`],
  ])("a group label with %s", (_, label) => {
    expect(pathsOf(withSource(`groups:\n  - { label: ${label}, sources: [s1] }\n`))).toContain("/groups/0/label");
  });

  test.each(["octo-cat/.", "octo-cat/..", "-octo/repo", "octo--cat/repo", "octo-cat/"])(
    "the public repo name %p",
    (name) => {
      expect(pathsOf(withSource(`groups:\n  - { label: A, repos: ["${name}"] }\n`))).toContain("/groups/0/repos/0");
    },
  );
});

describe("readConfig refuses a config whose parts don't fit together", () => {
  test("a group that names a source not in sources", () => {
    expect(issuesOf(readConfig(withSource("groups:\n  - { label: Work, sources: [s2] }\n")))).toEqual([
      { path: "/groups/0/sources/0", message: "names no source in sources" },
    ]);
  });

  test("a trophy that isn't one, and a trophy named twice", () => {
    expect(issuesOf(readConfig(withSource("cards: { trophies: [night-owl, centurion, night-owl] }\n")))).toEqual([
      { path: "/cards/trophies/2", message: "repeats another trophy" },
      { path: "/cards/trophies/1", message: "isn't a trophy" },
    ]);
  });

  test("a color for a language Linguist puts in a group, which names the group to set instead", () => {
    const text = 'cards: { languageColorOverrides: { TSX: "#123456", TypeScript: "#abcdef", Other: "#654321" } }\n';
    expect(issuesOf(readConfig(withSource(text)))).toEqual([
      {
        path: "/cards/languageColorOverrides/TSX",
        message: "counts as TypeScript, its Linguist group; set the color there",
      },
    ]);
  });

  test("up to 20 scoped cards", () => {
    const twenty = Array.from({ length: 20 }, (_, i) => `    - { card: rhythm, repo: octo/r${i} }\n`).join("");
    expect(readConfig(withSource(`cards:\n  scoped:\n${twenty}`)).ok).toBe(true);
  });

  test("a scoped card for a group tallied.yml doesn't list, and the same scoped card twice", () => {
    const text = withSource(
      "cards:\n  scoped:\n    - { card: rhythm, group: Work }\n    - { card: rhythm, repo: Octo-Cat/Hello }\n    - { card: rhythm, repo: octo-cat/hello }\n",
    );
    expect(issuesOf(readConfig(text))).toEqual([
      { path: "/cards/scoped/0/group", message: "names no group in groups" },
      { path: "/cards/scoped/2", message: "repeats another scoped card" },
    ]);
    // The same group on two cards is two cards; the same card for the same group twice is a repeat.
    expect(
      issuesOf(
        readConfig(
          withSource(
            "cards:\n  scoped:\n    - { card: rhythm, group: All }\n    - { card: activity, group: All }\n    - { card: rhythm, group: All }\n",
          ),
        ),
      ),
    ).toEqual([{ path: "/cards/scoped/2", message: "repeats another scoped card" }]);
    // A node ID is read without knowing whether the repo is public or named: the run's resolution refuses one that
    // isn't (cards/scope.ts), and the collector reports a hidden public repo's (source-github's collect.ts).
    expect(readConfig(withSource(`cards:\n  scoped:\n    - { card: rhythm, repo: ${REPO_ID} }\n`)).ok).toBe(true);
    // With no groups listed, the one group there is takes the default label.
    expect(readConfig(withSource("cards:\n  scoped:\n    - { card: activity, group: All }\n")).ok).toBe(true);
  });

  test("a group with no sources and no repos", () => {
    expect(issuesOf(readConfig(withSource("groups:\n  - { label: Empty }\n")))).toEqual([
      { path: "/groups/0", message: "has no sources and no repos" },
    ]);
  });

  test("repeated source labels, secret names and group labels, and a source listed twice in a group", () => {
    const text = `schemaVersion: 0.12.0
sources:
  - { label: s1, kind: github, secret: TALLIED_SOURCE_1 }
  - { label: s1, kind: github, secret: TALLIED_SOURCE_1 }
groups:
  - { label: Work, sources: [s1, s1] }
  - { label: Work, sources: [s1] }
`;
    expect(pathsOf(text)).toEqual(
      expect.arrayContaining(["/sources/1/label", "/sources/1/secret", "/groups/1/label", "/groups/0/sources/1"]),
    );
  });

  test.each([
    ["a group's repos", `groups:\n  - { label: A, repos: [${REPO_ID}, ${REPO_ID}] }\n`, "/groups/0/repos/1"],
    [
      "a group's repos, by name in different case",
      "groups:\n  - { label: A, repos: [octo-cat/Hello, Octo-Cat/hello] }\n",
      "/groups/0/repos/1",
    ],
    [
      "private.anonymousRows",
      `private:\n  anonymousRows: [{ id: ${REPO_ID}, number: 1 }, { id: ${REPO_ID}, number: 2 }]\n`,
      "/private/anonymousRows/1/id",
    ],
    [
      "private.anonymousRows' numbers",
      `private:\n  anonymousRows: [{ id: ${REPO_ID}, number: 4 }, { id: ${OTHER_REPO_ID}, number: 4 }]\n`,
      "/private/anonymousRows/1/number",
    ],
    ["private.retiredNumbers", "private:\n  retiredNumbers: [2, 2]\n", "/private/retiredNumbers/1"],
    ["named.repos", `named:\n  repos: [${REPO_ID}, ${REPO_ID}]\n`, "/named/repos/1"],
    ["named.owners, in different case", "named:\n  owners: [Octo-Cat, octo-cat]\n", "/named/owners/1"],
  ])("the same entry twice in %s", (_, extra, path) => {
    expect(pathsOf(withSource(extra))).toContain(path);
  });

  test("a row on a retired number, which a removed row's figures could be read as", () => {
    const text = withSource(`private:\n  anonymousRows: [{ id: ${REPO_ID}, number: 3 }]\n  retiredNumbers: [1, 3]\n`);
    expect(issuesOf(readConfig(text))).toEqual([
      {
        path: "/private/anonymousRows/0/number",
        message: "is a retired number; a removed row's number is never used again",
      },
    ]);
    const kept = readConfig(
      withSource(`private:\n  anonymousRows: [{ id: ${REPO_ID}, number: 4 }]\n  retiredNumbers: [1, 3]\n`),
    );
    expect(kept.ok && kept.value.private.retiredNumbers).toEqual([1, 3]);
  });

  test("node IDs that differ only in case are different repos", () => {
    const upper = "R_kgDOABCDEF";
    const lower = "R_kgDOabcdef";
    expect(readConfig(withSource(`groups:\n  - { label: A, repos: [${upper}, ${lower}] }\n`)).ok).toBe(true);
  });

  test("a repo that is both named and anonymous", () => {
    const text = withSource(
      `private:\n  anonymousRows: [{ id: ${OTHER_REPO_ID}, number: 1 }, { id: ${REPO_ID}, number: 2 }]\nnamed:\n  repos: [${REPO_ID}]\n`,
    );
    expect(issuesOf(readConfig(text))).toEqual([
      { path: "/private/anonymousRows/1/id", message: "is also a named repo; a repo is either named or anonymous" },
    ]);
  });

  test("a time zone that matches the pattern but doesn't exist", () => {
    expect(issuesOf(readConfig(withSource("timezone: Mars/Olympus_Mons\n")))).toEqual([
      { path: "/timezone", message: "is not a time zone this runtime knows" },
    ]);
  });

  test.each([
    ["languages.top below 3", "languages: { top: 2 }\n", "/languages/top"],
    ["languages.top above 8", "languages: { top: 9 }\n", "/languages/top"],
    ["languages.top not a whole number", "languages: { top: 4.5 }\n", "/languages/top"],
    ["languages.minShare above 0.2", "languages: { minShare: 0.5 }\n", "/languages/minShare"],
    ["more than three trophies", "cards: { trophies: [night-owl, steady, shipped, committed] }\n", "/cards/trophies"],
    ["a trophy id that isn't kebab case", "cards: { trophies: [Night Owl] }\n", "/cards/trophies/0"],
    ["a layout that isn't one of the three", "cards: { layout: grid }\n", "/cards/layout"],
    ["a layout name in capitals", "cards: { layout: Signal }\n", "/cards/layout"],
    ["a preset that isn't one of the twelve", "cards: { preset: neon }\n", "/cards/preset"],
    ["a mode that isn't auto, light or dark", "cards: { mode: dim }\n", "/cards/mode"],
    [
      "more scoped cards than the limit",
      `cards:\n  scoped:\n${Array.from({ length: 21 }, (_, i) => `    - { card: rhythm, repo: octo/r${i} }\n`).join("")}`,
      "/cards/scoped",
    ],
    ["a scoped card that isn't a card", "cards: { scoped: [{ card: split, group: All }] }\n", "/cards/scoped/0/card"],
    [
      "a scoped card with both a group and a repo",
      "cards: { scoped: [{ card: rhythm, group: All, repo: a/b }] }\n",
      "/cards/scoped/0",
    ],
    ["a scoped card with neither a group nor a repo", "cards: { scoped: [{ card: rhythm }] }\n", "/cards/scoped/0"],
    [
      "a scoped repo that's neither owner/name nor a node ID",
      "cards: { scoped: [{ card: rhythm, repo: hello }] }\n",
      "/cards/scoped/0",
    ],
    ["a layout that isn't a name", "cards: { layout: 1 }\n", "/cards/layout"],
    [
      "a language color source that isn't language or preset",
      "cards: { languageColors: logo }\n",
      "/cards/languageColors",
    ],
    ["a language mark that isn't logo or square", "cards: { languageMarks: dot }\n", "/cards/languageMarks"],
    ["a logo rule that isn't respect or recolor", "cards: { languageLogos: tint }\n", "/cards/languageLogos"],
    [
      "a picked language color that isn't #rrggbb",
      'cards: { languageColorOverrides: { Go: "#fff" } }\n',
      "/cards/languageColorOverrides/Go",
    ],
    [
      "a picked color for __proto__, not a language",
      'cards: { languageColorOverrides: { __proto__: "#000000" } }\n',
      "/cards/languageColorOverrides/__proto__",
    ],
    [
      "a picked color for constructor, not a language",
      'cards: { languageColorOverrides: { constructor: "#000000" } }\n',
      "/cards/languageColorOverrides/constructor",
    ],
    [
      "a picked color for a name longer than any language",
      `cards: { languageColorOverrides: { ${"a".repeat(101)}: "#000000" } }\n`,
      `/cards/languageColorOverrides/${"a".repeat(101)}`,
    ],
    [
      "more picked colors than the limit",
      `cards: { languageColorOverrides: { ${linguist.names
        .slice(0, 101)
        .map((n) => `${JSON.stringify(n)}: "#000000"`)
        .join(", ")} } }\n`,
      "/cards/languageColorOverrides",
    ],
    [
      "a picked color for a name that isn't a language",
      'cards: { languageColorOverrides: { typescript: "#3178c6" } }\n',
      "/cards/languageColorOverrides/typescript",
    ],
    ["the dropped private-detail setting", "private: { detail: daily }\n", "/private"],
    [
      "the dropped per-group private-detail setting",
      "groups:\n  - { label: A, sources: [s1], privateDetail: daily }\n",
      "/groups/0",
    ],
    ["an unknown private default", "private: { default: names }\n", "/private/default"],
    ["an exclude glob with a control character", 'exclude: ["docs/\\u0000"]\n', "/exclude/0"],
  ])("%s", (_, extra, path) => {
    expect(pathsOf(withSource(extra))).toContain(path);
  });

  test("no sources at all", () => {
    expect(pathsOf("schemaVersion: 0.12.0\nsources: []\n")).toContain("/sources");
  });
});

describe("readConfig messages never contain a value read from the file", () => {
  test.each([
    ["an unknown source label", withSource("groups:\n  - { label: Work, sources: [s42] }\n"), "s42"],
    [
      "a repeated secret name",
      `${MINIMAL}  - { label: s2, kind: github, secret: TALLIED_SOURCE_1 }\n`,
      "TALLIED_SOURCE_1",
    ],
    ["a repeated source label", `${MINIMAL}  - { label: s1, kind: github, secret: TALLIED_SOURCE_7 }\n`, "s1"],
    [
      "a repo name in the wrong field",
      withSource("private:\n  anonymousRows: [{ id: octo-cat/secret-project, number: 1 }]\n"),
      "secret-project",
    ],
    ["a newer version", "schemaVersion: 0.42.0\nsources: []\n", "0.42"],
    ["a YAML syntax error", "schemaVersion: 0.12.0\nsources: [secret-project\n", "secret-project"],
  ])("%s", (_, text, value) => {
    const issues = issuesOf(readConfig(text));
    expect(issues.length).toBeGreaterThan(0);
    for (const issue of issues) expect(issue.message).not.toContain(value);
  });
});

describe("readConfig refuses unsafe or unreadable YAML", () => {
  test("a syntax error, reported by code and position", () => {
    const issues = issuesOf(readConfig("schemaVersion: 0.12.0\nsources: [secret-project\n"));
    expect(issues[0]?.message).toMatch(/^YAML [A-Z_]+ at line \d+, column \d+$/);
  });

  test("a duplicate key", () => {
    expect(issuesOf(readConfig(`${MINIMAL}schemaVersion: 0.12.0\n`))[0]?.message).toStartWith("YAML DUPLICATE_KEY");
  });

  test("aliases, which could expand a small file into a huge one", () => {
    const text = `schemaVersion: 0.12.0
sources:
  - &a { label: s1, kind: github, secret: TALLIED_SOURCE_1 }
groups:
  - { label: A, sources: [s1] }
exclude: [*a]
`;
    expect(issuesOf(readConfig(text))).toEqual([
      { path: "", message: "uses YAML aliases (&anchor and *alias), which tallied.yml doesn't allow" },
    ]);
  });

  test("a custom tag, which the parser would otherwise turn into a plain string", () => {
    expect(issuesOf(readConfig(`${MINIMAL}exclude: [!!js/function "x"]\n`))[0]?.message).toStartWith(
      "YAML TAG_RESOLVE_FAILED",
    );
  });

  test("nesting deep enough to exhaust the parser, as a problem rather than a crash", () => {
    const issues = issuesOf(readConfig(`exclude: ${"[".repeat(50_000)}${"]".repeat(50_000)}\n`));
    expect(issues[0]?.message).toStartWith("YAML ");
  });

  test("a file over the size limit, counted in bytes, before parsing it", () => {
    expect(issuesOf(readConfig(`${MINIMAL}#${"x".repeat(MAX_CONFIG_BYTES)}\n`))).toEqual([
      { path: "", message: `is larger than ${MAX_CONFIG_BYTES} bytes` },
    ]);
    // Under the limit in characters, over it in bytes: each é is two bytes in UTF-8.
    const multiByte = `${MINIMAL}#${"é".repeat(MAX_CONFIG_BYTES / 2)}\n`;
    expect(multiByte.length).toBeLessThan(MAX_CONFIG_BYTES);
    expect(issuesOf(readConfig(multiByte))[0]?.message).toStartWith("is larger than");
  });

  test.each([
    ["missing", "sources: []\n", "is missing or not a version such as 0.12.0"],
    ["not a version", "schemaVersion: one\n", "is missing or not a version such as 0.12.0"],
    ["newer", "schemaVersion: 0.13.0\n", "is newer than this version of Tallied reads (0.12.0)"],
    ["older", "schemaVersion: 0.0.1\n", "is older than this version of Tallied reads (0.12.0)"],
  ])("a schemaVersion that's %s", (_, text, message) => {
    expect(issuesOf(readConfig(text))).toEqual([{ path: "/schemaVersion", message }]);
  });

  test.each([
    ["an empty file", ""],
    ["a list", "- just\n- a list\n"],
    ["a plain value", "hello\n"],
  ])("%s, which isn't a config", (_, text) => {
    expect(issuesOf(readConfig(text))).toEqual([
      { path: "/schemaVersion", message: "is missing or not a version such as 0.12.0" },
    ]);
  });
});

describe("readConfig and what anonymous rows show", () => {
  const ANON = "R_kgDOAnon01";
  const OTHER = "R_kgDOAnon02";

  test("a row without its own level takes the default, everything, unless anonymousShow sets another", () => {
    const plain = readConfig(withSource(`private:\n  anonymousRows: [{ id: ${ANON}, number: 1 }]\n`));
    expect(plain.ok && plain.value.private.anonymousRows).toEqual([{ id: ANON, number: 1, show: "everything" }]);
    const lowered = readConfig(
      withSource(`private:\n  anonymousShow: lines\n  anonymousRows: [{ id: ${ANON}, number: 1 }]\n`),
    );
    expect(lowered.ok && lowered.value.private.anonymousRows).toEqual([{ id: ANON, number: 1, show: "lines" }]);
  });

  test("999 is the highest number", () => {
    const result = readConfig(withSource(`private:\n  anonymousRows: [{ id: ${ANON}, number: 999 }]\n`));
    expect(result.ok && result.value.private.anonymousRows[0]?.number).toBe(999);
  });

  test("a row can set its own level, which wins over the default, and keeps its own number", () => {
    const text = `private:\n  anonymousShow: counts\n  anonymousRows:\n    - { id: ${ANON}, number: 2 }\n    - { id: ${OTHER}, number: 5, show: everything }\n`;
    const result = readConfig(withSource(text));
    expect(result.ok && result.value.private.anonymousRows).toEqual([
      { id: ANON, number: 2, show: "counts" },
      { id: OTHER, number: 5, show: "everything" },
    ]);
  });

  test.each([
    [
      "an unknown level for one row",
      `private:\n  anonymousRows: [{ id: ${ANON}, number: 1, show: all }]\n`,
      "/private/anonymousRows/0/show",
    ],
    ["an unknown default level", "private:\n  anonymousShow: all\n", "/private/anonymousShow"],
    ["a row with no number", `private:\n  anonymousRows: [{ id: ${ANON} }]\n`, "/private/anonymousRows/0"],
    ["a plain ID, which has no number", `private:\n  anonymousRows: [${ANON}]\n`, "/private/anonymousRows/0"],
    ["a number of 0", `private:\n  anonymousRows: [{ id: ${ANON}, number: 0 }]\n`, "/private/anonymousRows/0/number"],
    [
      "a number that isn't whole",
      `private:\n  anonymousRows: [{ id: ${ANON}, number: 1.5 }]\n`,
      "/private/anonymousRows/0/number",
    ],
    [
      "a number above 999",
      `private:\n  anonymousRows: [{ id: ${ANON}, number: 1000 }]\n`,
      "/private/anonymousRows/0/number",
    ],
    ["a retired number of 0", "private:\n  retiredNumbers: [0]\n", "/private/retiredNumbers/0"],
    ["a retired number that isn't whole", "private:\n  retiredNumbers: [1.5]\n", "/private/retiredNumbers/0"],
    ["a retired number above 999", "private:\n  retiredNumbers: [1000]\n", "/private/retiredNumbers/0"],
    ["a retired number given as text", 'private:\n  retiredNumbers: ["3"]\n', "/private/retiredNumbers/0"],
    ["retired numbers that aren't a list", "private:\n  retiredNumbers: 3\n", "/private/retiredNumbers"],
    [
      "a row with an extra key",
      `private:\n  anonymousRows: [{ id: ${ANON}, number: 1, name: x }]\n`,
      "/private/anonymousRows/0",
    ],
  ])("refuses %s", (_, extra, path) => {
    expect(pathsOf(withSource(extra))).toContain(path);
  });
});

describe("readConfig and the schedule", () => {
  test.each([
    ["an hour of 24", "schedule: { hour: 24 }\n", "/schedule/hour"],
    ["a negative hour", "schedule: { hour: -1 }\n", "/schedule/hour"],
    ["an hour that isn't whole", "schedule: { hour: 6.5 }\n", "/schedule/hour"],
    ["an hour as text", 'schedule: { hour: "06:00" }\n', "/schedule/hour"],
    ["an extra key", "schedule: { hour: 6, minute: 30 }\n", "/schedule"],
  ])("refuses %s", (_, extra, path) => {
    expect(pathsOf(withSource(extra))).toContain(path);
  });

  test("takes 0 and 23, and an empty schedule falls back to the default hour", () => {
    for (const hour of [0, 23]) {
      const read = readConfig(withSource(`schedule: { hour: ${hour} }\n`));
      expect(read.ok && read.value.scheduleHour).toBe(hour);
    }
    const empty = readConfig(withSource("schedule: {}\n"));
    expect(empty.ok && empty.value.scheduleHour).toBe(6);
  });
});

describe("readConfig and languages.hide", () => {
  test("takes Linguist names counted as themselves, which waits for no approval, and defaults to none", () => {
    const read = readConfig(withSource("languages: { hide: [Markdown, Python] }\n"));
    expect(read.ok && read.value.languages.hide).toEqual(["Markdown", "Python"]);
    const none = readConfig(MINIMAL);
    expect(none.ok && none.value.languages.hide).toEqual([]);
    if (!read.ok || !none.ok) throw new Error("Both configs should read");
    // Against settings that approved everything in the config without it, hiding adds no widening change.
    const approved = publish(collected([], []), none.value).settings;
    expect(wideningChanges(read.value, approved)).toEqual(wideningChanges(none.value, approved));
  });

  test("refuses a name Linguist doesn't give, Other, one in a Linguist group, and one listed twice, never quoting it", () => {
    const text = withSource("languages: { hide: [my-secret-repo, Other, TSX, Python, Python] }\n");
    expect(issuesOf(readConfig(text))).toEqual([
      { path: "/languages/hide/4", message: "lists this language twice" },
      { path: "/languages/hide/0", message: "isn't a language name Linguist gives" },
      { path: "/languages/hide/1", message: "is Other, which already holds what no name shows" },
      { path: "/languages/hide/2", message: "counts as TypeScript, its Linguist group; hide that instead" },
    ]);
  });
});
