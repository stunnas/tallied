import { describe, expect, test } from "bun:test";
import { type DataFile, type ResolvedConfig, readConfig, readDataFile, SCHEMA_VERSION } from "@tallied/core";
import { checkCard, type RemoteSource } from "@tallied/render-cards";
import { CARDS_DIR, drawCards, SNIPPET_PATH } from "./draw-cards.ts";
import { readRun } from "./read-run.ts";

const FONTS = new URL("../../render-cards/fonts/", import.meta.url);
const SITE = "https://octo-cat.github.io/stats/";
const NOW = new Date("2026-12-02T06:00:00Z");

const PUBLIC = { id: "R_kgDOpublic1", name: "octo-cat/open-tool", private: false, groups: ["All"] };
const NAMED = { id: "R_kgDOnamed01", name: "octo-cat/side-thing", private: true, groups: ["All"] };

function configText(extra = ""): string {
  return [
    `schemaVersion: ${SCHEMA_VERSION}`,
    "sources:",
    "  - label: s1",
    "    kind: github",
    "    secret: TALLIED_SOURCE_1",
    "named:",
    `  repos: [${NAMED.id}]`,
    extra,
  ].join("\n");
}

/** The data file and config a run publishes for `extra`, approved, with the public and the named repo collected. */
async function published(extra = ""): Promise<{ dataFile: DataFile; config: ResolvedConfig }> {
  const text = configText(extra);
  const run = await readRun({
    configText: text,
    configName: "tallied.yml",
    now: NOW,
    talliedOwner: "octo-cat",
    approved: undefined,
    approveWidening: true,
    activity: { repos: [PUBLIC, NAMED], days: [] },
  });
  if (!run.ok) throw new Error(run.problems.join("\n"));
  const read = readDataFile(run.files[0]?.text ?? "");
  const config = readConfig(text);
  if (!read.ok || !config.ok) throw new Error("the fixture doesn't read back");
  return { dataFile: read.value, config: config.value };
}

const draw = async (extra = "", more: { keyOfId?: (id: string) => string | undefined; remote?: RemoteSource } = {}) =>
  drawCards({
    ...(await published(extra)),
    configName: "tallied.yml",
    login: "octo-cat",
    keyOfId: more.keyOfId ?? (() => undefined),
    site: SITE,
    fontsDir: FONTS,
    remote: more.remote,
  });

describe("the cards a run draws", () => {
  test("the seven cards and the Split card, each at both widths, then the snippet, all passing the card check", async () => {
    const drawn = await draw();
    expect(drawn.problems).toEqual([]);
    const names = ["profile", "languages", "activity", "rhythm", "pull-requests", "commit-style", "projects", "split"];
    expect(drawn.files.map((f) => f.path)).toEqual([
      ...names.flatMap((n) => [`${CARDS_DIR}/${n}.svg`, `${CARDS_DIR}/${n}-narrow.svg`]),
      SNIPPET_PATH,
    ]);
    for (const file of drawn.files.filter((f) => f.path.endsWith(".svg"))) {
      expect([file.path, checkCard(file.text, { embeddedFonts: drawn.fonts.get(file.path) ?? [] }).ok]).toEqual([
        file.path,
        true,
      ]);
    }
    expect(drawn.files.find((f) => f.path === "cards/profile-narrow.svg")?.text).toContain('width="410"');
  });

  test("the look is tallied.yml's: layout, preset and mode", async () => {
    const drawn = await draw("cards:\n  layout: ledger\n  preset: matrix\n  mode: dark");
    const profile = drawn.files.find((f) => f.path === "cards/profile.svg")?.text ?? "";
    expect(drawn.problems).toEqual([]);
    expect(profile).toContain('width="830"');
    expect(profile).not.toContain("prefers-color-scheme");
  });

  test("the snippet shows every wide card from the site, with its alt text escaped for HTML", async () => {
    const drawn = await draw();
    const images = drawn.snippet.split("\n").filter((line) => line.startsWith("<img"));
    expect(images).toHaveLength(8);
    expect(images[0]).toStartWith(`<img src="${SITE}cards/profile.svg" alt="@octo-cat, past year: 0 commits`);
    expect(drawn.snippet).not.toContain('-narrow.svg"');
    expect(drawn.files.at(-1)).toEqual({ path: SNIPPET_PATH, text: drawn.snippet });
  });

  test("each cards.scoped entry is drawn under its place in the list, never its group or repo's name", async () => {
    const keys = await published();
    const named = keys.dataFile.repos.find((r) => r.kind === "named");
    const drawn = await draw(
      `cards:\n  scoped:\n    - { card: rhythm, group: All }\n    - { card: projects, repo: ${PUBLIC.name} }\n    - { card: activity, repo: ${NAMED.id} }`,
      { keyOfId: (id) => (id === NAMED.id ? named?.key : undefined) },
    );
    expect(drawn.problems).toEqual([]);
    const scoped = drawn.files.map((f) => f.path).filter((p) => /-\d/.test(p));
    expect(scoped).toEqual([
      "cards/rhythm-1.svg",
      "cards/rhythm-1-narrow.svg",
      "cards/projects-2.svg",
      "cards/projects-2-narrow.svg",
      "cards/activity-3.svg",
      "cards/activity-3-narrow.svg",
    ]);
    expect(drawn.files.find((f) => f.path === "cards/activity-3.svg")?.text).toContain(NAMED.name);
  });

  test("a scoped entry that names nothing in the data file stops the run, by its place in the config", async () => {
    const drawn = await draw("cards:\n  scoped:\n    - { card: profile, repo: R_kgDOunknown }");
    expect(drawn.problems).toEqual(["tallied.yml /cards/scoped/0: names no public or named repo in the data file"]);
    expect(drawn.files.some((f) => f.path.startsWith("cards/profile-1"))).toBe(false);
  });

  test("a card that can't be drawn is a problem naming its path and the error's class, never its message", async () => {
    const failing: RemoteSource = {
      get: () => Promise.reject(new TypeError("fetch failed for a secret-looking URL")),
    };
    // A group label in Japanese needs a font for other scripts, which this source can't give.
    const drawn = await draw(
      'groups:\n  - label: 仕事\n    sources: [s1]\ncards:\n  scoped:\n    - { card: activity, group: "仕事" }',
      { remote: failing },
    );
    expect(drawn.problems).toEqual([
      "Drawing cards/activity-1.svg failed (TypeError)",
      "Drawing cards/activity-1-narrow.svg failed (TypeError)",
    ]);
    expect(drawn.problems.join("\n")).not.toContain("secret-looking");
  });
});
