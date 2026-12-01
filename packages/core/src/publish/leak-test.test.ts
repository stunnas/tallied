import { describe, expect, test } from "bun:test";
import type { AnonymousShowLevel, ResolvedConfig } from "../schema/config.ts";
import type { Collected } from "./collected.ts";
import { planExposure } from "./exposure.ts";
import { checkFigures, type FigureRule, type Publisher } from "./leak-figures.ts";
import { leakTest } from "./leak-test.ts";
import type { TextRule } from "./leak-text.ts";
import { publish } from "./publish.ts";
import { collected, config, day, EXPOSE, ID, REPOS, repo } from "./publish-test-data.ts";

const D = "2026-03-02";
const DAYS = [
  day(D, ID.pub, 1),
  day(D, ID.named, 2),
  day(D, ID.anon, 4),
  day(D, ID.h1, 10, "Rust"),
  day(D, ID.h2, 20, "Rust"),
  day(D, ID.h3, 40),
  day(D, ID.h4, 100, "Haskell"),
  day(D, ID.h5, 200),
  day(D, ID.h6, 400),
  day("2026-03-03", ID.h2, 5),
];

const LEVELS = ["counts", "monthly", "daily"] as const;
const SHOWS = ["counts", "lines", "everything"] as const;

function setup(
  level: (typeof LEVELS)[number],
  showCount = false,
  show: AnonymousShowLevel = "everything",
): { c: Collected; cfg: ResolvedConfig } {
  const cfg = config({
    ...EXPOSE,
    private: { anonymousRows: [{ id: ID.anon, show }], detail: level, showCount },
  });
  return { c: collected(REPOS, DAYS), cfg };
}

/** A config whose groups each set their own level. */
function withGroupLevels(cfg: ResolvedConfig, levels: Record<string, (typeof LEVELS)[number]>): ResolvedConfig {
  return { ...cfg, groups: cfg.groups.map((g) => ({ ...g, privateDetail: levels[g.label] ?? g.privateDetail })) };
}

describe("checkFigures passes the real filter", () => {
  test("when a public repo is listed as an anonymous row", () => {
    const { c } = setup("counts");
    const cfg = config({
      ...EXPOSE,
      private: {
        anonymousRows: [
          { id: ID.pub, show: "counts" },
          { id: ID.anon, show: "lines" },
        ],
      },
    });
    expect(checkFigures(c, cfg, publish(c, cfg), publish)).toEqual([]);
  });

  test.each(LEVELS.flatMap((level) => SHOWS.map((show) => [level, show] as const)))(
    "at the %s level with anonymous rows showing %s",
    (level, show) => {
      const { c, cfg } = setup(level, false, show);
      expect(checkFigures(c, cfg, publish(c, cfg), publish)).toEqual([]);
    },
  );

  test("with showCount on", () => {
    const { c, cfg } = setup("daily", true);
    expect(checkFigures(c, cfg, publish(c, cfg), publish)).toEqual([]);
  });

  test("with a group more lenient than the global level, and one stricter", () => {
    const { c, cfg: base } = setup("monthly");
    const cfg = withGroupLevels(base, { Client: "daily", Studio: "counts" });
    expect(checkFigures(c, cfg, publish(c, cfg), publish)).toEqual([]);
  });

  test("a passing check publishes about MIN_HIDDEN times per hidden repo and once per anonymous row", () => {
    const { c, cfg } = setup("counts", false, "lines");
    let calls = 0;
    const counting: Publisher = (col, conf) => {
      calls += 1;
      return publish(col, conf);
    };
    checkFigures(c, cfg, publish(c, cfg), counting);
    // 1 base + at most 2 swaps for each of 6 hidden repos + 1 held-back check each for the 3 held back + 1 anonymous.
    expect(calls).toBeLessThanOrEqual(1 + 6 * 2 + 3 + 1);
  });
});

describe("checkFigures catches a broken filter", () => {
  // Each broken filter makes one mistake on top of the real one, and the check must report exactly that mistake.
  const withRow = (name: string, kind: "public" | "anonymous"): Publisher => {
    return (c, cfg) => {
      const file = publish(c, cfg);
      return {
        ...file,
        // The two branches are the same object; the ternary narrows `kind` so each fits one member of the row union.
        repos: [...file.repos, kind === "public" ? { key: "r9", kind, name } : { key: "r9", kind, name }],
      };
    };
  };
  const cases: [string, Publisher, FigureRule[]][] = [
    [
      "a group row that includes a held-back repo's commits",
      (c, cfg) => {
        const file = publish(c, cfg);
        const extra = c.days.filter((d) => d.repo === ID.h4).reduce((n, d) => n + d.commits, 0);
        return {
          ...file,
          days: file.days.map((r) => (r.group === "Studio" ? { ...r, commits: r.commits + extra } : r)),
        };
      },
      ["figure-isolates-repo"],
    ],
    ["a row for a hidden repo", withRow("acme/alpha", "public"), ["row-not-opted-in"]],
    ["an anonymous row the config didn't ask for", withRow("Private project 2", "anonymous"), ["row-not-opted-in"]],
    ["an anonymous row numbered 0", withRow("Private project 0", "anonymous"), ["row-not-opted-in"]],
    ["an anonymous row with no number", withRow("Private project", "anonymous"), ["row-not-opted-in"]],
    ["an anonymous row carrying a real name", withRow("acme/alpha", "anonymous"), ["row-not-opted-in"]],
    ["the same anonymous label twice", withRow("Private project 1", "anonymous"), ["row-not-opted-in"]],
    [
      "a private-repo count without showCount",
      (c, cfg) => ({ ...publish(c, cfg), privateRepos: 8 }),
      ["private-count"],
    ],
  ];

  test.each(cases)("%s", (_, broken, rules) => {
    const { c, cfg } = setup("counts");
    expect(checkFigures(c, cfg, broken(c, cfg), broken).map((v) => v.rule)).toEqual(rules);
  });

  test("a file that isn't what the filter makes from the same input", () => {
    const { c, cfg } = setup("counts");
    const file = publish(c, cfg);
    const edited = { ...file, days: file.days.slice(1) };
    expect(checkFigures(c, cfg, edited, publish).map((v) => v.rule)).toEqual(["not-from-filter"]);
  });

  test("a filter that keeps a block of 2 is caught for both of its repos", () => {
    const { c, cfg } = setup("counts");
    const keepsPersonal: Publisher = (col, conf) => {
      const file = publish(col, conf);
      const personal = col.days.filter((d) => d.repo === ID.h5 || d.repo === ID.h6);
      const extra = personal.map(({ repo: _repo, ...r }) => ({
        ...r,
        group: "Personal" as const,
        linesAdded: 0,
        linesRemoved: 0,
        languages: [],
      }));
      return { ...file, days: [...file.days, ...extra] };
    };
    const rules = checkFigures(c, cfg, keepsPersonal(c, cfg), keepsPersonal).map((v) => v.rule);
    expect(rules).toEqual(["figure-isolates-repo", "figure-isolates-repo"]);
  });

  test.each<[AnonymousShowLevel, string]>([
    ["counts", "its lines"],
    ["lines", "its language names"],
  ])("an anonymous row at %s that still shows %s", (show) => {
    const { c, cfg } = setup("counts", false, show);
    const ignoresShow: Publisher = (col, conf) =>
      publish(col, {
        ...conf,
        private: {
          ...conf.private,
          anonymousRows: conf.private.anonymousRows.map((r) => ({ ...r, show: "everything" })),
        },
      });
    expect(checkFigures(c, cfg, ignoresShow(c, cfg), ignoresShow).map((v) => v.rule)).toEqual([
      "anonymous-row-shows-more",
    ]);
  });

  test("identical activity in other blocks doesn't hide a repo the filter isolates", () => {
    // x, y and w each sit alone in a block (different groups), with the same activity, so swapping any two changes
    // nothing. A broken filter puts x's work into its group's row; only partners from x's own block may vouch for it.
    const repos = [
      repo("R_kgDOsoloX", "acme/x", true, ["Studio"]),
      repo("R_kgDOsoloY", "acme/y", true, ["Client"]),
      repo("R_kgDOsoloW", "acme/w", true, ["Personal"]),
    ];
    const c = collected(repos, [day(D, "R_kgDOsoloX", 3), day(D, "R_kgDOsoloY", 3), day(D, "R_kgDOsoloW", 3)]);
    const cfg = config();
    const includesX: Publisher = (col, conf) => {
      const file = publish(col, conf);
      const x = col.days.filter((d) => d.repo === "R_kgDOsoloX").reduce((n, d) => n + d.prsOpened, 0);
      const days = file.days.some((r) => r.group === "Studio")
        ? file.days.map((r) => (r.group === "Studio" ? { ...r, prsOpened: r.prsOpened + x } : r))
        : [...file.days, { ...file.days[0], group: "Studio", commits: 0, prsOpened: x } as (typeof file.days)[number]];
      return { ...file, days };
    };
    expect(checkFigures(c, cfg, includesX(c, cfg), includesX).map((v) => v.rule)).toEqual(["figure-isolates-repo"]);
  });

  test("leakTest passes a broken publisher through to the figure check", () => {
    const { c, cfg } = setup("counts");
    const broken: Publisher = (col, conf) => ({ ...publish(col, conf), privateRepos: 8 });
    const rules = leakTest({
      collected: c,
      config: cfg,
      dataFile: broken(c, cfg),
      files: [],
      terms: { unnamedOwners: [], emails: [] },
      publisher: broken,
    }).map((v) => v.rule);
    expect(rules).toEqual(["private-count"]);
  });
});

describe("leakTest scans the published text", () => {
  const { c, cfg } = setup("counts");
  const dataFile = publish(c, cfg);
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
    ["a hidden repo's full name", "built from acme/alpha today"],
    ["a hidden repo's short name", "<text>gamma</text>"],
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
    ["the owner of a hidden repo, found without being passed in", "made by acme", "unnamed-owner"],
    ["a hidden repo's node ID, found without being passed in", `id ${ID.h1}`, "forbidden-term"],
    ["one of the user's emails", "mail OCTO@work.example.com", "email"],
    ["a forbidden term", "uses tallied_acme_token", "forbidden-term"],
  ])("finds %s", (_, text, rule) => {
    expect(run(text)).toContain(rule);
  });

  test.each([
    ["a longer word containing a short name", "alphabet soup"],
    ["a shown repo's full name", "octo-cat/site"],
    ["Tallied's own anonymous label", "Private project 1"],
    ["an anonymous row's node ID, which the config already publishes", ID.anon],
    ["an entity outside Unicode's range", "&#x110000; and &#99999999;"],
    ["a malformed URL escape", "%E0%A4%A"],
  ])("ignores %s", (_, text) => {
    expect(run(text)).toEqual([]);
  });

  test.each(["public", "other", "private", "typescript", "studio", "site", "s1", "utc"])(
    "a hidden repo named like a word the clean file contains (%s) doesn't flag it, but its full name still does",
    (word) => {
      const repos = REPOS.map((r) => (r.id === ID.h3 ? { ...r, name: `acme/${word}` } : r));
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

  test("an owner listed in named.owners isn't an unnamed owner", () => {
    const named = config({ ...EXPOSE, named: { ...EXPOSE.named, owners: ["acme"] } });
    const file = publish(c, named);
    const rules = leakTest({
      collected: c,
      config: named,
      dataFile: file,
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

describe("checkFigures finds no leak in the real filter across varied setups", () => {
  /** mulberry32: a small seeded generator, so a failing setup can be rebuilt from its seed. */
  function random(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** One varied setup, rebuilt the same way from its seed. */
  function setupFor(seed: number) {
    const next = random(seed);
    const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)] as T;
    const groups = ["Studio", "Client", "Personal"];
    const repos = Array.from({ length: 6 + Math.floor(next() * 10) }, (_, i) =>
      repo(
        `R_kgDOseed${seed}r${i}`,
        `owner${i % 3}/repo${i}`,
        next() < 0.8,
        groups.filter(() => next() < 0.4),
      ),
    );
    const privateIds = repos.filter((r) => r.private).map((r) => r.id);
    const named = privateIds.filter(() => next() < 0.15);
    const anonymousRows = privateIds
      .filter((id) => !named.includes(id) && next() < 0.15)
      .map((id) => ({ id, show: pick(SHOWS) }));
    const days = repos.flatMap((r) =>
      ["2026-03-01", "2026-03-02", "2026-04-01"]
        .filter(() => next() < 0.7)
        .map((date) => day(date, r.id, 1 + Math.floor(next() * 9), pick(["TypeScript", "Rust", "Go", "Other"]))),
    );
    const base = config({
      named: { repos: named },
      private: { anonymousRows, detail: pick(LEVELS), showCount: next() < 0.5 },
    });
    const cfg = withGroupLevels(base, Object.fromEntries(groups.map((g) => [g, pick(LEVELS)])));
    return { c: collected(repos, days), cfg, named };
  }
  const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

  test.each(SEEDS)("setup %i", (seed) => {
    const { c, cfg } = setupFor(seed);
    expect(checkFigures(c, cfg, publish(c, cfg), publish)).toEqual([]);
  });

  test("the setups cover kept and held-back blocks, ungrouped repos, Other and mixed levels", () => {
    const coverage = { keptBlock: 0, heldBackBlock: 0, noGroups: 0, other: 0, mixedLevels: 0 };
    for (const seed of SEEDS) {
      const { c, cfg, named } = setupFor(seed);
      const plan = planExposure(c, { namedRepos: named, anonymousRows: cfg.private.anonymousRows });
      if (plan.kept.size > 0) coverage.keptBlock++;
      if (plan.heldBack.size > 0) coverage.heldBackBlock++;
      if (c.repos.some((r) => r.private && r.groups.length === 0)) coverage.noGroups++;
      if (c.days.some((d) => d.languages.some((l) => l.name === "Other"))) coverage.other++;
      if (new Set(cfg.groups.map((g) => g.privateDetail)).size > 1) coverage.mixedLevels++;
    }
    expect(Object.values(coverage).every((n) => n > 0)).toBe(true);
  });
});
