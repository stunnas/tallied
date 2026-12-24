import { describe, expect, test } from "bun:test";
import type { AnonymousShowLevel, ResolvedConfig } from "../schema/config.ts";
import type { DataFile } from "../schema/data-file.ts";
import { readDataFile } from "../schema/read-data-file.ts";
import { checkShape, type ShapeRule } from "./leak-shape.ts";
import { leakTest } from "./leak-test.ts";
import type { TextRule } from "./leak-text.ts";
import { publish } from "./publish.ts";
import { ACME_OWNER_ID, collected, config, DATABASE_ID, day, EXPOSE, ID, REPOS, repo } from "./publish-test-data.ts";

const D = "2026-03-02";
const DAYS = [
  day(D, ID.pub, 1),
  day(D, ID.named, 2),
  day(D, ID.anon, 4),
  day(D, ID.p1, 10, "Rust"),
  day(D, ID.p2, 20, "AcmeScript"),
  day(D, ID.p3, 40),
  day(D, ID.listed, 100),
];
const c = collected(REPOS, DAYS);

function setup(show: AnonymousShowLevel = "everything", showCount = false) {
  const cfg = config({ ...EXPOSE, private: { anonymousRows: [{ id: ID.anon, number: 1, show }], showCount } });
  return { cfg, file: publish(c, cfg) };
}

describe("checkShape passes the real publisher", () => {
  test.each<[AnonymousShowLevel, boolean]>([
    ["counts", false],
    ["lines", false],
    ["everything", false],
    ["everything", true],
  ])("show %s, showCount %p", (show, showCount) => {
    const { cfg, file } = setup(show, showCount);
    expect(checkShape(c, cfg, file)).toEqual([]);
  });

  test("with firstReviewTimes on: first-review times in group rows and the public repo's own row", () => {
    const timed = DAYS.map((d) =>
      d.repo === ID.pub || d.repo === ID.named || d.repo === ID.anon ? { ...d, prFirstReviewHours: { "2": 1 } } : d,
    );
    const cfg = config({ ...EXPOSE, firstReviewTimes: true });
    const file = publish(collected(REPOS, timed), cfg);
    expect(file.repoDays.filter((r) => "prFirstReviewHours" in r).map((r) => r.repo)).toEqual(["r1"]);
    expect(checkShape(collected(REPOS, timed), cfg, file)).toEqual([]);
  });

  test("when a public repo is listed as an anonymous row", () => {
    const cfg = config({ private: { anonymousRows: [{ id: ID.pub, number: 1 }] } });
    expect(checkShape(c, cfg, publish(c, cfg))).toEqual([]);
  });

  test("with the highest number, 999, which the reader and the shape check both accept", () => {
    const cfg = config({ ...EXPOSE, private: { anonymousRows: [{ id: ID.anon, number: 999 }] } });
    const file = publish(c, cfg);
    expect(file.repos.map((r) => r.name)).toContain("Private project 999");
    expect(readDataFile(JSON.stringify(file)).ok).toBe(true);
    expect(checkShape(c, cfg, file)).toEqual([]);
  });

  test("when a listed row wasn't collected, leaving a gap in the numbers", () => {
    const cfg = config({
      ...EXPOSE,
      private: {
        anonymousRows: [
          { id: "R_kgDOgone00", number: 1 },
          { id: ID.anon, number: 2 },
        ],
      },
    });
    const file = publish(c, cfg);
    expect(file.repos.map((r) => r.name)).toContain("Private project 2");
    expect(checkShape(c, cfg, file)).toEqual([]);
  });
});

describe("checkShape catches a file with the wrong shape", () => {
  const { cfg, file } = setup("counts");
  // A config whose row number 2 names a repo that wasn't collected.
  const withGap = config({
    ...EXPOSE,
    private: {
      anonymousRows: [
        { id: ID.anon, number: 1, show: "counts" },
        { id: "R_kgDOgone00", number: 2 },
      ],
    },
  });
  // The same anonymous row at show level "lines", which may publish lines but not languages.
  const atLines = config({ ...EXPOSE, private: { anonymousRows: [{ id: ID.anon, number: 1, show: "lines" }] } });
  // The cases build files the schema would refuse (an anonymous row with a real name); checkShape must catch them
  // anyway, since it doesn't rely on the schema. A case may name the config it runs with.
  const cases: [string, (f: DataFile) => DataFile, ShapeRule, ResolvedConfig?][] = [
    [
      "a private repo with no row given one by name",
      (f) => ({ ...f, repos: [...f.repos, { key: "r9", kind: "named", name: "acme/alpha" }] }),
      "row-not-opted-in",
    ],
    [
      "an unnamed private repo published as public",
      (f) => ({ ...f, repos: [...f.repos, { key: "r9", kind: "public", name: "Acme/Beta" }] }),
      "row-not-opted-in",
    ],
    [
      "an anonymous label the config doesn't list",
      (f) => ({ ...f, repos: [...f.repos, { key: "r9", kind: "anonymous", name: "Private project 2" }] }),
      "row-not-opted-in",
    ],
    [
      "a label whose number belongs to a row that wasn't collected",
      (f) => ({ ...f, repos: [...f.repos, { key: "r9", kind: "anonymous", name: "Private project 2" }] }),
      "row-not-opted-in",
      withGap,
    ],
    [
      "Private project 0",
      (f) => ({ ...f, repos: [...f.repos, { key: "r9", kind: "anonymous", name: "Private project 0" }] }),
      "row-not-opted-in",
    ],
    [
      "an anonymous label with no number",
      (f) => ({ ...f, repos: [...f.repos, { key: "r9", kind: "anonymous", name: "Private project" }] }),
      "row-not-opted-in",
    ],
    [
      "an anonymous row carrying a real name",
      (f) => ({ ...f, repos: [...f.repos, { key: "r9", kind: "anonymous", name: "acme/alpha" }] }),
      "row-not-opted-in",
    ],
    [
      "a per-repo series under a key with no row",
      (f) => ({
        ...f,
        repoDays: [
          ...f.repoDays,
          {
            date: D,
            repo: "r9",
            commits: 1,
            prsOpened: 0,
            prsMerged: 0,
            reviews: 0,
            issuesOpened: 0,
            commitHours: {},
            commitTypes: {},
            subjectLengths: [0, 0, 0, 0, 0],
            sessions: 0,
            sessionMinutes: 0,
            sessionLengths: [0, 0, 0, 0],
          },
        ],
      }),
      "row-not-opted-in",
    ],
    [
      "an anonymous label used twice",
      (f) => ({ ...f, repos: [...f.repos, { key: "r9", kind: "anonymous", name: "Private project 1" }] }),
      "row-not-opted-in",
    ],
    ["a private-repo count while showCount is off", (f) => ({ ...f, privateRepos: 6 }), "private-count"],
    [
      "contributions elsewhere before they're turned on (approved)",
      (f) => ({ ...f, elsewhere: [{ date: "2026-11-30", contributions: 2 }] }),
      "contributions-elsewhere",
      { ...cfg, contributionsElsewhere: false },
    ],
    [
      "first-review times in a group row while firstReviewTimes is off",
      (f) => ({ ...f, days: f.days.map((r, i) => (i === 0 ? { ...r, prFirstReviewHours: { "1": 1 } } : r)) }),
      "first-review-times",
    ],
    [
      "first-review times in a public repo's own row while firstReviewTimes is off",
      (f) => ({
        ...f,
        repoDays: f.repoDays.map((r) => (r.repo === "r1" ? { ...r, prFirstReviewHours: { "1": 1 } } : r)),
      }),
      "first-review-times",
    ],
    [
      "first-review times in an anonymous row, even with firstReviewTimes on",
      (f) => ({
        ...f,
        repoDays: f.repoDays.map((r) => (r.repo === "r3" ? { ...r, prFirstReviewHours: { "1": 1 } } : r)),
      }),
      "first-review-times",
      config({
        ...EXPOSE,
        firstReviewTimes: true,
        private: { anonymousRows: [{ id: ID.anon, number: 1, show: "counts" }] },
      }),
    ],
    [
      "first-review times in a named private repo's row, even with firstReviewTimes on",
      (f) => ({
        ...f,
        repoDays: f.repoDays.map((r) => (r.repo === "r2" ? { ...r, prFirstReviewHours: { "1": 1 } } : r)),
      }),
      "first-review-times",
      config({
        ...EXPOSE,
        firstReviewTimes: true,
        private: { anonymousRows: [{ id: ID.anon, number: 1, show: "counts" }] },
      }),
    ],
    [
      "first-review times in a private repo's row relabelled as public",
      (f) => ({
        ...f,
        repos: f.repos.map((r) => (r.key === "r2" ? { ...r, kind: "public" as const } : r)),
        repoDays: f.repoDays.map((r) => (r.repo === "r2" ? { ...r, prFirstReviewHours: { "1": 1 } } : r)),
      }),
      "first-review-times",
      config({
        ...EXPOSE,
        firstReviewTimes: true,
        private: { anonymousRows: [{ id: ID.anon, number: 1, show: "counts" }] },
      }),
    ],
    [
      "lines on a counts-only anonymous row",
      (f) => ({ ...f, repoDays: f.repoDays.map((r) => (r.repo === "r3" ? { ...r, linesAdded: 0 } : r)) }),
      "anonymous-row-shows-more",
    ],
    [
      "lines removed only, on a counts-only anonymous row",
      (f) => ({ ...f, repoDays: f.repoDays.map((r) => (r.repo === "r3" ? { ...r, linesRemoved: 2 } : r)) }),
      "anonymous-row-shows-more",
    ],
    [
      "imported lines on a counts-only anonymous row",
      (f) => ({ ...f, repoDays: f.repoDays.map((r) => (r.repo === "r3" ? { ...r, importedAdded: 0 } : r)) }),
      "anonymous-row-shows-more",
    ],
    [
      "imported lines removed only, on a counts-only anonymous row",
      (f) => ({ ...f, repoDays: f.repoDays.map((r) => (r.repo === "r3" ? { ...r, importedRemoved: 1 } : r)) }),
      "anonymous-row-shows-more",
    ],
    [
      "languages on an anonymous row at show level lines",
      (f) => ({
        ...f,
        repoDays: f.repoDays.map((r) =>
          r.repo === "r3" ? { ...r, languages: [{ name: "Go", added: 1, removed: 0 }] } : r,
        ),
      }),
      "anonymous-row-shows-more",
      atLines,
    ],
    [
      "test lines on a counts-only anonymous row",
      (f) => ({ ...f, repoDays: f.repoDays.map((r) => (r.repo === "r3" ? { ...r, testLines: 1 } : r)) }),
      "anonymous-row-shows-more",
    ],
    ...(["stars", "forks", "created"] as const).map((field): [string, (f: DataFile) => DataFile, ShapeRule] => [
      `an anonymous row carrying a repo's ${field}`,
      (f) => ({
        ...f,
        repos: f.repos.map((r) =>
          r.kind === "anonymous"
            ? ({ ...r, [field]: field === "created" ? "2025-01-01" : 4 } as DataFile["repos"][number])
            : r,
        ),
      }),
      "anonymous-row-shows-more",
    ]),
    [
      "PR sizes on a counts-only anonymous row",
      (f) => ({
        ...f,
        repoDays: f.repoDays.map((r) => (r.repo === "r3" ? { ...r, prSizes: [0, 1, 0, 0, 0, 0] } : r)),
      }),
      "anonymous-row-shows-more",
    ],
    [
      "commit sizes on a counts-only anonymous row",
      (f) => ({
        ...f,
        repoDays: f.repoDays.map((r) => (r.repo === "r3" ? { ...r, commitSizes: [0, 1, 0, 0, 0, 0] } : r)),
      }),
      "anonymous-row-shows-more",
    ],
    [
      "languages on a counts-only anonymous row",
      (f) => ({ ...f, repoDays: f.repoDays.map((r) => (r.repo === "r3" ? { ...r, languages: [] } : r)) }),
      "anonymous-row-shows-more",
    ],
    [
      "a language off Linguist's list in a shown repo's row",
      (f) => ({
        ...f,
        repoDays: f.repoDays.map((r) =>
          r.repo === "r3" ? r : { ...r, languages: [{ name: "AcmeScript", added: 1, removed: 0 }] },
        ),
      }),
      "language-not-known",
    ],
    [
      "a language off Linguist's list",
      (f) => ({
        ...f,
        days: f.days.map((r) => ({ ...r, languages: [...r.languages, { name: "AcmeScript", added: 1, removed: 0 }] })),
      }),
      "language-not-known",
    ],
    [
      "a private repo named as made public",
      (f) => ({ ...f, visibility: { madePublic: [{ number: 5, name: "acme/alpha" }], madePrivate: 0 } }),
      "visibility-not-public",
    ],
    [
      "a named private repo named as made public, though it has its own row",
      (f) => ({ ...f, visibility: { madePublic: [{ number: 5, name: "octo-cat/named-app" }], madePrivate: 0 } }),
      "visibility-not-public",
    ],
    [
      "a repo named as made public under a number an anonymous row still uses",
      (f) => ({ ...f, visibility: { madePublic: [{ number: 1, name: "octo-cat/site" }], madePrivate: 0 } }),
      "visibility-not-public",
    ],
  ];

  test.each(cases)("%s", (_, change, rule, cfgFor = cfg) => {
    expect(checkShape(c, cfgFor, change(file as DataFile)).map((v) => v.rule)).toEqual([rule]);
  });

  test.each<[string, (f: DataFile) => DataFile]>([
    [
      "a public repo's entry given another repo's ID",
      (f) => ({ ...f, repos: f.repos.map((r) => (r.kind === "public" ? { ...r, id: ID.anon } : r)) }),
    ],
    [
      "a named private repo's entry given its ID",
      (f) => ({ ...f, repos: f.repos.map((r) => (r.kind === "named" ? { ...r, id: ID.named } : r)) }),
    ],
  ])("%s breaks the ID rule", (_, change) => {
    expect(checkShape(c, cfg, change(file)).map((v) => v.rule)).toEqual(["id-not-public"]);
  });

  test("the publisher's own public entry carries its repo's ID, which the ID rule accepts", () => {
    expect(file.repos.find((r) => r.kind === "public")).toMatchObject({ id: ID.pub });
    expect(checkShape(c, cfg, file)).toEqual([]);
  });

  test("a private repo given a public row and named as made public breaks the visibility rule too", () => {
    const forged: DataFile = {
      ...file,
      repos: [...file.repos, { key: "r9", kind: "public", name: "acme/alpha" }],
      visibility: { madePublic: [{ number: 5, name: "acme/alpha" }], madePrivate: 0 },
    };
    expect(checkShape(c, cfg, forged).map((v) => v.rule)).toContain("visibility-not-public");
  });

  test("a public repo held back because its owner isn't shown, named as made public, breaks the rule", () => {
    const heldBack = collected(
      [...REPOS, { ...repo("R_kgDOheld01", "acme/open-tool", true, ["Client"]), privateOnGitHub: false }],
      DAYS,
    );
    const named: DataFile = {
      ...file,
      repos: [...file.repos, { key: "r9", kind: "public", name: "acme/open-tool" }],
      visibility: { madePublic: [{ number: 5, name: "acme/open-tool" }], madePrivate: 0 },
    };
    expect(checkShape(heldBack, cfg, named).map((v) => v.rule)).toContain("visibility-not-public");
  });

  test("the publisher's own counts-only rows really have no lines fields", () => {
    const row = file.repoDays.find((r) => r.repo === "r3");
    expect(row).toBeDefined();
    expect(row).not.toHaveProperty("linesAdded");
  });
});

describe("leakTest scans the published text", () => {
  const { cfg, file: dataFile } = setup();
  const terms = { unnamedOwners: [], emails: ["octo@work.example.com"], forbidden: ["TALLIED_ACME_TOKEN"] };
  const run = (text: string) =>
    leakTest({
      collected: c,
      config: cfg,
      dataFile,
      files: [{ path: "out.txt", text }],
      terms,
      talliedOwner: "octo-cat",
    }).map((v) => v.rule);

  test("the real data file's own text is clean", () => {
    expect(run(JSON.stringify(dataFile, null, 2))).toEqual([]);
  });

  test.each([
    ["a private repo's full name", "built from acme/alpha today"],
    ["a private repo's short name", "<text>gamma</text>"],
    ["a listed private repo's name, which the config lists only by ID", "octo-cat/delta"],
    ["a name at the end of a sentence", "worked on acme/alpha."],
    ["a name with .git after it", "https://github.com/acme/alpha.git"],
    ["a short name as a file name", "cards/gamma.svg"],
    ["an anonymous-row repo's real name", "octo-cat/anon-app"],
    ["a name in another case", "ACME/ALPHA"],
    ["a JSON-escaped name", '"acme\\/alpha"'],
    ["a unicode-escaped name", '"\\u0061cme/alpha"'],
    ["a URL-encoded name", "https://x.example/?r=acme%2Falpha"],
    ["a double URL-encoded name", "https://x.example/?r=acme%252Falpha"],
    ["a decimal HTML entity", "<title>acme&#47;alpha</title>"],
    ["a hex HTML entity", "<title>acme&#x2f;alpha</title>"],
    ["a named HTML entity", "<title>acme&sol;alpha</title>"],
    ["a name next to a bad URL byte", "%FFacme%2Falpha"],
  ])("finds %s", (_, text) => {
    expect(run(text)).toContain("private-repo-name");
  });

  test.each<[string, string, TextRule]>([
    ["the owner of a private repo, found without being passed in", "made by acme", "unnamed-owner"],
    ["a private repo's node ID", `id ${ID.p1}`, "private-repo-id"],
    ["a private repo's numeric ID", `"id": ${DATABASE_ID.p3},`, "private-repo-id"],
    ["a second private repo's numeric ID", `#${DATABASE_ID.p2}`, "private-repo-id"],
    ["a legacy node ID as written", `id ${ID.legacy}`, "private-repo-id"],
    ["a legacy node ID, URL-encoded", `?id=${encodeURIComponent(ID.legacy)}`, "private-repo-id"],
    ["an owner's node ID from the collected repos, not passed in", `owner ${ACME_OWNER_ID}`, "unnamed-owner"],
    ["one of the user's emails", "mail OCTO@work.example.com", "email"],
    ["a forbidden term", "uses tallied_acme_token", "forbidden-term"],
    ["a private repo's name cut to fit a card", "<text>acme/alp…</text>", "cut-name"],
    ["a private repo's short name cut to 4 characters", "<text>alph…</text>", "cut-name"],
    ["a cut name with a space before the …", "<text>Alph …</text>", "cut-name"],
    ["a cut name whose … is an entity", "<text>alph&#8230;</text>", "cut-name"],
    ["a cut name whose … is a named entity", "<p>alph&hellip;</p>", "cut-name"],
    ["a cut name followed by three dots", "alph...", "cut-name"],
    ["a cut name whose … is the &mldr; entity", "<p>alph&mldr;</p>", "cut-name"],
  ])("finds %s", (_, text, rule) => {
    expect(run(text)).toContain(rule);
  });

  test.each([
    ["a longer word containing a short name", "alphabet soup"],
    ["a name cut to 3 characters", "<text>alp…</text>"],
    ["a cut that starts inside a longer word", "<text>xalph…</text>"],
    ["a private repo's first letters not followed by …", "alph and more"],
    ["a shown repo's full name", "octo-cat/site"],
    ["Tallied's own anonymous label", "Private project 1"],
    ["an anonymous row's node ID, which the config already publishes", ID.anon],
    ["a listed repo's node ID, which the config already publishes", ID.listed],
    ["a listed repo's numeric ID", `${DATABASE_ID.listed}`],
    ["an anonymous-row repo's numeric ID", `${DATABASE_ID.anon}`],
    ["a number that merely contains a numeric ID", `${DATABASE_ID.p3}0 and 9${DATABASE_ID.p3}`],
    ["a private repo's node ID in another case", ID.p1.toLowerCase()],
    ["an entity outside Unicode's range", "&#x110000; and &#99999999;"],
    ["a malformed URL escape", "%E0%A4%A"],
  ])("ignores %s", (_, text) => {
    expect(run(text)).toEqual([]);
  });

  test.each(["public", "other", "private", "typescript", "site", "s1", "utc"])(
    "a private repo named like a word the clean file contains (%s) doesn't flag it, but its full name still does",
    (word) => {
      const repos = REPOS.map((r) => (r.id === ID.p3 ? { ...r, name: `acme/${word}` } : r));
      const col = collected(repos, DAYS);
      const file = publish(col, cfg);
      const text = JSON.stringify(file, null, 2);
      // The word really is in the clean file, so this case tests a collision rather than passing without one.
      expect(new RegExp(`(?<![a-z0-9_-])${word}(?![a-z0-9_-])`).test(text.toLowerCase())).toBe(true);
      const scan = (t: string) =>
        leakTest({ collected: col, config: cfg, dataFile: file, files: [{ path: "x", text: t }], terms })
          .filter((v) => v.rule === "private-repo-name")
          .map((v) => v.rule);
      expect(scan(text)).toEqual([]);
      expect(scan(`acme/${word}`)).toEqual(["private-repo-name"]);
    },
  );

  // The test data's groups, with the first one's label given.
  const labelledConfig = (label: string) =>
    config({ ...EXPOSE, groups: config().groups.map((g, i) => (i === 0 ? { ...g, label } : g)) });

  // A group label is free text the user writes, so it never makes a private repo's short name safe to publish.
  test.each([
    ["exactly the short name", "studio"],
    ["the short name in another case", "STUDIO"],
    ["the short name among other words", "studio work"],
  ])("a group label that is %s flags a private repo named that", (_, label) => {
    const repos = REPOS.map((r) => (r.id === ID.p3 ? { ...r, name: "acme/studio" } : r));
    const col = collected(repos, DAYS);
    const labelled = labelledConfig(label);
    const file = publish(col, labelled);
    const text = JSON.stringify(file, null, 2);
    const flagged = leakTest({
      collected: col,
      config: labelled,
      dataFile: file,
      files: [{ path: "x", text }],
      terms,
    }).filter((v) => v.rule === "private-repo-name");
    expect(flagged.length).toBeGreaterThan(0);
  });

  // The short name is matched as a whole word, so a label that only shares its letters doesn't name it.
  test.each(["Studios", "mystudio", "studio2"])(
    "a group label that only shares letters with a private repo's name (%s) doesn't flag it",
    (label) => {
      const repos = REPOS.map((r) => (r.id === ID.p3 ? { ...r, name: "acme/studio" } : r));
      const col = collected(repos, DAYS);
      const labelled = labelledConfig(label);
      const file = publish(col, labelled);
      const text = JSON.stringify(file, null, 2);
      expect(text).toContain(label);
      expect(
        leakTest({ collected: col, config: labelled, dataFile: file, files: [{ path: "x", text }], terms }).filter(
          (v) => v.rule === "private-repo-name",
        ),
      ).toEqual([]);
    },
  );

  test.each(["feat", "commits", "sessions", "date"])(
    "a private repo named like a data-file field (%s) passes where the word is a key in the data file, and fails anywhere else",
    (word) => {
      const repos = REPOS.map((r) => (r.id === ID.p3 ? { ...r, name: `acme/${word}` } : r));
      const col = collected(repos, DAYS);
      const file = publish(col, cfg);
      const scan = (t: string, path = "tallied.json") =>
        leakTest({ collected: col, config: cfg, dataFile: file, files: [{ path, text: t }], terms })
          .filter((v) => v.rule === "private-repo-name")
          .map((v) => v.rule);
      const text = JSON.stringify(file, null, 2);
      expect(text).toContain(`"${word}": `);
      expect(scan(text)).toEqual([]);
      expect(scan(JSON.stringify(file))).toEqual([]);
      // In the data file, the word anywhere but a key, and its full name anywhere, still fail.
      expect(scan(`{"name": "${word}"}`)).toEqual(["private-repo-name"]);
      expect(scan(`{"${word} x": 1}`)).toEqual(["private-repo-name"]);
      expect(scan(`{"name": "acme/${word}"}`)).toContain("private-repo-name");
      // In any other output, even as a key.
      expect(scan(`{"${word}": 1}`, "summary.md")).toEqual(["private-repo-name"]);
      expect(scan(`<text>${word}</text>`, "cards/a.svg")).toEqual(["private-repo-name"]);
      expect(scan(`Worked on ${word} today`, "summary.md")).toEqual(["private-repo-name"]);
    },
  );

  test("a private repo named like a language off Linguist's list is still found by its short name", () => {
    const repos = REPOS.map((r) => (r.id === ID.p3 ? { ...r, name: "acme/acmescript" } : r));
    const col = collected(repos, DAYS);
    const file = publish(col, cfg);
    const found = leakTest({
      collected: col,
      config: cfg,
      dataFile: file,
      files: [{ path: "x", text: "AcmeScript" }],
      terms,
    });
    expect(found.map((v) => v.rule)).toEqual(["private-repo-name"]);
  });

  test("a private repo named like a published word: a cut of that word isn't flagged, a cut of its full name is", () => {
    const repos = REPOS.map((r) => (r.id === ID.p3 ? { ...r, name: "acme/typescript" } : r));
    const col = collected(repos, DAYS);
    const file = publish(col, cfg);
    const scan = (t: string) =>
      leakTest({ collected: col, config: cfg, dataFile: file, files: [{ path: "x", text: t }], terms }).map(
        (v) => v.rule,
      );
    expect(scan("<text>TypeScri…</text>")).not.toContain("cut-name");
    expect(scan("<text>acme/types…</text>")).toContain("cut-name");
  });

  test("an unnamed owner's login cut to fit is found", () => {
    const scan = (text: string) =>
      leakTest({
        collected: c,
        config: cfg,
        dataFile,
        files: [{ path: "x", text }],
        terms: { ...terms, unnamedOwners: [{ login: "acme-corp" }] },
      }).map((v) => v.rule);
    expect(scan("<text>by acme-co…</text>")).toContain("cut-name");
  });

  test("an owner's node ID is found as written, and matched case-sensitively", () => {
    const owner = { login: "acme-corp", nodeId: "O_kgDOxyz123" };
    const scan = (text: string) =>
      leakTest({
        collected: c,
        config: cfg,
        dataFile,
        files: [{ path: "x", text }],
        terms: { ...terms, unnamedOwners: [owner] },
      }).map((v) => v.rule);
    expect(scan("id O_kgDOxyz123")).toContain("unnamed-owner");
    expect(scan("id o_kgdoxyz123")).toEqual([]);
  });

  test("an owner's node ID is found when only a later repo of theirs carries it", () => {
    const repos = [repo("R_kgDOnorow9", "acme/omega", true, ["Client"]), ...REPOS];
    const col = collected(repos, DAYS);
    const found = leakTest({
      collected: col,
      config: cfg,
      dataFile: publish(col, cfg),
      files: [{ path: "x", text: ACME_OWNER_ID }],
      terms,
    });
    expect(found.map((v) => v.rule)).toEqual(["unnamed-owner"]);
  });

  test("a shown owner's node ID isn't flagged", () => {
    const shownId = "O_kgDOocto01";
    const repos = REPOS.map((r) => (r.id === ID.p3 ? { ...r, ownerId: shownId } : r));
    const col = collected(repos, DAYS);
    const found = leakTest({
      collected: col,
      config: cfg,
      dataFile: publish(col, cfg),
      files: [{ path: "x", text: shownId }],
      terms,
    });
    expect(found).toEqual([]);
  });

  test("an owner listed in named.owners isn't an unnamed owner", () => {
    const named = config({ ...EXPOSE, named: { ...EXPOSE.named, owners: ["acme"] } });
    const rules = leakTest({
      collected: c,
      config: named,
      dataFile: publish(c, named),
      files: [{ path: "x", text: "by acme" }],
      terms,
    });
    expect(rules.map((v) => v.rule)).toEqual([]);
  });

  test("the owner of a shown repo isn't an unnamed owner, with no other exemption", () => {
    const rules = leakTest({ collected: c, config: cfg, dataFile, files: [{ path: "x", text: "by octo-cat" }], terms });
    expect(rules.map((v) => v.rule)).toEqual([]);
  });

  test("the Tallied repo's owner isn't an unnamed owner even when it owns no shown repo", () => {
    const rules = leakTest({
      collected: c,
      config: cfg,
      dataFile,
      files: [{ path: "x", text: "by acme" }],
      terms,
      talliedOwner: "acme",
    });
    expect(rules.map((v) => v.rule)).toEqual([]);
  });

  test("a shape violation in the data file is reported with the text ones", () => {
    const leaky = { ...dataFile, privateRepos: 6 };
    const rules = leakTest({ collected: c, config: cfg, dataFile: leaky, files: [], terms }).map((v) => v.rule);
    expect(rules).toEqual(["private-count"]);
  });

  test("reports the line, never the matched text", () => {
    const violations = leakTest({
      collected: c,
      config: cfg,
      dataFile,
      files: [{ path: "card.svg", text: "line one\nline two\nacme/alpha here" }],
      terms,
    });
    expect(violations).toContainEqual({ rule: "private-repo-name", path: "card.svg", line: 3 });
    expect(JSON.stringify(violations)).not.toContain("alpha");
  });
});
