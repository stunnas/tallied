import { describe, expect, test } from "bun:test";
import type { ResolvedConfig } from "../schema/config.ts";
import type { Collected } from "./collected.ts";
import { checkFigures, type FigureRule, type Publisher } from "./leak-figures.ts";
import { leakTest } from "./leak-test.ts";
import type { TextRule } from "./leak-text.ts";
import { publish } from "./publish.ts";
import { collected, config, day, EXPOSE, ID, REPOS } from "./publish-test-data.ts";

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

function setup(level: (typeof LEVELS)[number], showCount = false): { c: Collected; cfg: ResolvedConfig } {
  return {
    c: collected(REPOS, DAYS),
    cfg: config({ ...EXPOSE, private: { ...EXPOSE.private, detail: level, showCount } }),
  };
}

describe("checkFigures passes the real filter", () => {
  test.each(LEVELS)("at the %s level", (level) => {
    const { c, cfg } = setup(level);
    expect(checkFigures(c, cfg, publish(c, cfg), publish)).toEqual([]);
  });

  test("with showCount on", () => {
    const { c, cfg } = setup("daily", true);
    expect(checkFigures(c, cfg, publish(c, cfg), publish)).toEqual([]);
  });
});

describe("checkFigures catches a broken filter", () => {
  // Each broken filter makes one mistake on top of the real one, so the check has to find exactly that mistake.
  const cases: [string, Publisher, FigureRule][] = [
    [
      "a group row that includes a held-back repo",
      (c, cfg) => {
        const file = publish(c, cfg);
        const extra = c.days.filter((d) => d.repo === ID.h4).reduce((n, d) => n + d.commits, 0);
        return {
          ...file,
          days: file.days.map((r) => (r.group === "Studio" ? { ...r, commits: r.commits + extra } : r)),
        };
      },
      "figure-isolates-repo",
    ],
    [
      "a row for a hidden repo",
      (c, cfg) => {
        const file = publish(c, cfg);
        return { ...file, repos: [...file.repos, { key: "r9", kind: "public", name: "acme/alpha" }] };
      },
      "row-not-opted-in",
    ],
    [
      "an anonymous row the config didn't ask for",
      (c, cfg) => {
        const file = publish(c, cfg);
        return { ...file, repos: [...file.repos, { key: "r9", kind: "anonymous", name: "Private project 2" }] };
      },
      "row-not-opted-in",
    ],
    ["a private-repo count without showCount", (c, cfg) => ({ ...publish(c, cfg), privateRepos: 8 }), "private-count"],
  ];

  test.each(cases)("%s", (_, broken, rule) => {
    const { c, cfg } = setup("counts");
    const rules = checkFigures(c, cfg, broken(c, cfg), broken).map((v) => v.rule);
    expect(rules).toContain(rule);
  });

  test("a file that isn't what the filter makes from the same input", () => {
    const { c, cfg } = setup("counts");
    const file = publish(c, cfg);
    const edited = { ...file, days: file.days.slice(1) };
    expect(checkFigures(c, cfg, edited, publish).map((v) => v.rule)).toContain("not-from-filter");
  });

  test("a filter that keeps a block of 2 is caught for both of its repos", () => {
    const { c, cfg } = setup("counts");
    const keepsPersonal: Publisher = (col, conf) => {
      const file = publish(col, conf);
      const personal = col.days.filter((d) => d.repo === ID.h5 || d.repo === ID.h6);
      const rows = personal.map((d) => ({ ...d, group: "Personal" as const }));
      const extra = rows.map(({ repo: _repo, ...r }) => ({ ...r, linesAdded: 0, linesRemoved: 0, languages: [] }));
      return { ...file, days: [...file.days, ...extra] };
    };
    const violations = checkFigures(c, cfg, keepsPersonal(c, cfg), keepsPersonal);
    expect(violations.filter((v) => v.rule === "figure-isolates-repo")).toHaveLength(2);
  });
});

describe("leakTest scans the published text", () => {
  const { c, cfg } = setup("counts");
  const dataFile = publish(c, cfg);
  const terms = {
    unnamedOwners: [{ login: "acme", nodeId: "O_kgDOacme01" }],
    emails: ["octo@work.example.com"],
    forbidden: ["TALLIED_ACME_TOKEN"],
  };
  const run = (text: string) =>
    leakTest({ collected: c, config: cfg, dataFile, files: [{ path: "out.txt", text }], terms }).map((v) => v.rule);

  test("the real data file's own text is clean", () => {
    const files = [{ path: "tallied.json", text: JSON.stringify(dataFile, null, 2) }];
    expect(leakTest({ collected: c, config: cfg, dataFile, files, terms })).toEqual([]);
  });

  test.each([
    ["a hidden repo's full name", "built from acme/alpha today"],
    ["a hidden repo's short name", "<text>gamma</text>"],
    ["an anonymous-row repo's real name", "octo-cat/anon-app"],
    ["a name in another case", "ACME/ALPHA"],
    ["a JSON-escaped name", '"acme\\/alpha"'],
    ["a unicode-escaped name", '"\\u0061cme/alpha"'],
    ["a URL-encoded name", "https://x.example/?r=acme%2Falpha"],
    ["an HTML-entity name", "<title>acme&#47;alpha</title>"],
  ])("%s", (_, text) => {
    expect(run(text)).toContain("private-repo-name");
  });

  test.each<[string, string, TextRule]>([
    ["an unnamed owner's login", "made by acme", "unnamed-owner"],
    ["an unnamed owner's node ID", "id O_kgDOacme01", "unnamed-owner"],
    ["one of the user's emails", "mail OCTO@work.example.com", "email"],
    ["a forbidden term", "uses tallied_acme_token", "forbidden-term"],
  ])("%s", (_, text, rule) => {
    expect(run(text)).toContain(rule);
  });

  test.each([
    ["a longer word containing a short name", "alphabet soup"],
    ["a shown repo's full name", "octo-cat/site"],
    ["Tallied's own anonymous label", "Private project 1"],
  ])("ignores %s", (_, text) => {
    expect(run(text)).toEqual([]);
  });

  test("a private repo sharing a short name with a published word is still caught by its full name", () => {
    const repos = REPOS.map((r) => (r.id === ID.h3 ? { ...r, name: "acme/site" } : r));
    const col = collected(repos, DAYS);
    const file = publish(col, cfg);
    const scan = (text: string) =>
      leakTest({ collected: col, config: cfg, dataFile: file, files: [{ path: "a", text }], terms }).map((v) => v.rule);
    expect(scan("octo-cat/site")).toEqual([]);
    expect(scan("acme/site")).toContain("private-repo-name");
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
  /** A small seeded generator, so a failing setup can be rebuilt from its seed. */
  function random(seed: number): () => number {
    let s = seed;
    return () => {
      s = (s * 1103515245 + 12345) % 2147483648;
      return s / 2147483648;
    };
  }

  test.each(Array.from({ length: 40 }, (_, i) => i + 1))("setup %i", (seed) => {
    const next = random(seed);
    const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)] as T;
    const groups = ["Studio", "Client", "Personal"];
    const repos = Array.from({ length: 4 + Math.floor(next() * 8) }, (_, i) => ({
      id: `R_kgDOseed${seed}r${i}`,
      name: `owner${i % 3}/repo${i}`,
      private: next() < 0.8,
      groups: groups.filter(() => next() < 0.5),
    }));
    const privateIds = repos.filter((r) => r.private).map((r) => r.id);
    const named = privateIds.filter(() => next() < 0.15);
    const anonymous = privateIds.filter((id) => !named.includes(id) && next() < 0.15);
    const days = repos.flatMap((r) =>
      ["2026-03-01", "2026-03-02", "2026-04-01"]
        .filter(() => next() < 0.7)
        .map((date) => day(date, r.id, 1 + Math.floor(next() * 9), pick(["TypeScript", "Rust", "Go", "Other"]))),
    );
    const c = collected(repos, days);
    const cfg = config({
      named: { repos: named },
      private: { anonymousRows: anonymous, detail: pick(LEVELS), showCount: next() < 0.5 },
    });
    expect(checkFigures(c, cfg, publish(c, cfg), publish)).toEqual([]);
  });
});
