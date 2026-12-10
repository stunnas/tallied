import { describe, expect, setDefaultTimeout, test } from "bun:test";
import type { CollectedDay } from "@tallied/core";
import {
  type DataFile,
  LOOK_FILE_PATH,
  type ResolvedConfig,
  readDataFile,
  readLookFile,
  SCHEMA_VERSION,
  TROPHY_IDS,
  trophies,
} from "@tallied/core";
import { readConfig } from "@tallied/core/read-config";
import { day } from "@tallied/core/test-data";
import { checkCard, type RemoteSource } from "@tallied/render-cards";
import { CARDS_DIR, drawCards, SNIPPET_PATH, TROPHIES_DIR } from "./draw-cards.ts";
import { readRun } from "./read-run.ts";

// Most tests draw every card, at both widths.
setDefaultTimeout(30_000);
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
async function published(
  extra = "",
  days: readonly CollectedDay[] = [],
): Promise<{ dataFile: DataFile; config: ResolvedConfig }> {
  const text = configText(extra);
  const run = await readRun({
    configText: text,
    configName: "tallied.yml",
    now: NOW,
    talliedOwner: "octo-cat",
    approved: undefined,
    approveWidening: true,
    activity: { repos: [PUBLIC, NAMED], days },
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
  test("the seven cards and the Split card at both widths, every trophy tile, the snippet and the look, the cards passing the card check", async () => {
    const drawn = await draw();
    expect(drawn.problems).toEqual([]);
    const names = ["profile", "languages", "activity", "rhythm", "pull-requests", "commit-style", "projects", "split"];
    expect(drawn.files.map((f) => f.path)).toEqual([
      ...names.flatMap((n) => [`${CARDS_DIR}/${n}.svg`, `${CARDS_DIR}/${n}-narrow.svg`]),
      ...TROPHY_IDS.map((id) => `${TROPHIES_DIR}/${id}.svg`),
      SNIPPET_PATH,
      LOOK_FILE_PATH,
    ]);
    for (const file of drawn.files.filter((f) => f.path.endsWith(".svg"))) {
      expect([file.path, checkCard(file.text, { embeddedFonts: drawn.fonts.get(file.path) ?? [] }).ok]).toEqual([
        file.path,
        true,
      ]);
    }
    expect(drawn.files.find((f) => f.path === "cards/profile-narrow.svg")?.text).toContain('width="410"');
  });

  test("each trophy tile is drawn at the level the data file earns, narrow, and stays out of the snippet", async () => {
    // Commits on a week of days: enough to earn some trophies and not others.
    const days = Array.from({ length: 7 }, (_, i) => day(`2026-11-${String(20 + i).padStart(2, "0")}`, PUBLIC.id, 4));
    const { dataFile, config } = await published("", days);
    const drawn = await drawCards({
      dataFile,
      config,
      configName: "tallied.yml",
      login: "octo-cat",
      keyOfId: () => undefined,
      site: SITE,
      fontsDir: FONTS,
    });
    expect(drawn.problems).toEqual([]);
    for (const trophy of trophies(dataFile)) {
      const tile = drawn.files.find((f) => f.path === `${TROPHIES_DIR}/${trophy.id}.svg`)?.text ?? "";
      const said =
        trophy.maxLevel === 1
          ? trophy.level === 1
            ? "Earned."
            : "Not yet earned."
          : `Drawn at level ${trophy.level} of ${trophy.maxLevel}`;
      expect([trophy.id, tile.includes(said), tile.includes('width="410"')]).toEqual([trophy.id, true, true]);
    }
    expect(trophies(dataFile).some((t) => t.level > 0)).toBe(true);
    expect(trophies(dataFile).some((t) => t.level === 0)).toBe(true);
    // The fixture sets no time zone, so some trophies are held back and drawn at level 0.
    expect(trophies(dataFile).some((t) => t.withheld.length > 0)).toBe(true);
    expect(drawn.snippet).not.toContain("trophies/");
  });

  test("without the Split card's approval, it isn't drawn or in the snippet", async () => {
    const { dataFile, config } = await published();
    const drawn = await drawCards({
      dataFile,
      config: { ...config, splitCard: false },
      configName: "tallied.yml",
      login: "octo-cat",
      keyOfId: () => undefined,
      site: SITE,
      fontsDir: FONTS,
    });
    expect(drawn.problems).toEqual([]);
    expect(drawn.files.some((f) => f.path.startsWith("cards/split"))).toBe(false);
    expect(drawn.snippet.split("\n").filter((l) => l.startsWith("<img"))).toHaveLength(7);
  });

  test("the look is tallied.yml's: layout, preset and mode", async () => {
    const profileOf = (d: Awaited<ReturnType<typeof draw>>) =>
      d.files.find((f) => f.path === "cards/profile.svg")?.text ?? "";
    const plain = profileOf(await draw());
    const drawn = await draw("cards:\n  layout: ledger\n  preset: matrix\n  mode: dark");
    const profile = profileOf(drawn);
    expect(drawn.problems).toEqual([]);
    expect(profile).toContain('width="830"');
    // Dark only: the default (auto) follows the reader's scheme, this doesn't.
    expect(plain).toContain("prefers-color-scheme");
    expect(profile).not.toContain("prefers-color-scheme");
    // Ledger draws the card's frame square, where Signal rounds it.
    const radius = (svg: string) => svg.match(/<rect[^>]*\brx="([\d.]+)"/)?.[1];
    expect(radius(profile)).not.toBe(radius(plain));
    // Matrix's colors, not Signal's: the same card in Signal's preset and dark mode has other color values.
    const colors = (svg: string) =>
      [...svg.matchAll(/#[0-9a-f]{6}\b/gi)]
        .map((m) => m[0].toLowerCase())
        .sort()
        .join();
    const signalDark = profileOf(await draw("cards:\n  layout: ledger\n  mode: dark"));
    expect(colors(profile)).not.toBe(colors(signalDark));
  });

  test("the snippet shows every wide card from the site, with its alt text escaped for HTML", async () => {
    const drawn = await draw();
    const images = drawn.snippet.split("\n").filter((line) => line.startsWith("<img"));
    expect(images).toHaveLength(8);
    expect(images[0]).toStartWith(`<img src="${SITE}cards/profile.svg" alt="@octo-cat, past year: 0 commits`);
    expect(drawn.snippet).not.toContain('-narrow.svg"');
    expect(drawn.files.find((f) => f.path === SNIPPET_PATH)).toEqual({ path: SNIPPET_PATH, text: drawn.snippet });
  });

  test("the alt text of a card naming outside text is escaped in the snippet, and each image reads its direction", async () => {
    const drawn = await draw(
      'groups:\n  - label: R&D "core" <team>\n    sources: [s1]\ncards:\n  scoped:\n    - { card: rhythm, group: R&D "core" <team> }',
    );
    expect(drawn.problems).toEqual([]);
    const line = drawn.snippet.split("\n").find((l) => l.includes("cards/rhythm-1.svg")) ?? "";
    expect(line).toContain("R&amp;D &quot;core&quot; &lt;team&gt;");
    expect(line).not.toContain('"core"');
    expect(line).toEndWith(' dir="auto">');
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

  test("the same repo given once by name and once by node ID is drawn once, under its first place", async () => {
    const keys = await published();
    const open = keys.dataFile.repos.find((r) => r.name === PUBLIC.name);
    const drawn = await draw(
      `cards:\n  scoped:\n    - { card: rhythm, repo: ${PUBLIC.name} }\n    - { card: rhythm, repo: ${PUBLIC.id} }\n    - { card: activity, repo: ${PUBLIC.id} }`,
      { keyOfId: (id) => (id === PUBLIC.id ? open?.key : undefined) },
    );
    expect(drawn.problems).toEqual([]);
    expect(drawn.files.map((f) => f.path).filter((p) => /-\d/.test(p))).toEqual([
      "cards/rhythm-1.svg",
      "cards/rhythm-1-narrow.svg",
      "cards/activity-3.svg",
      "cards/activity-3-narrow.svg",
    ]);
    expect(drawn.repeats).toEqual(["/cards/scoped/1"]);
    expect(drawn.snippet).not.toContain("rhythm-2");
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

describe("the look file", () => {
  test("holds the look the cards were drawn in and the profile card's login, and reads back", async () => {
    const drawn = await draw(
      ["cards:", "  layout: ledger", "  preset: synthwave", "  mode: dark", "  trophies: [night-owl]"].join("\n"),
    );
    const read = readLookFile(drawn.files.find((f) => f.path === LOOK_FILE_PATH)?.text ?? "");
    expect(read.ok && read.value.login).toBe("octo-cat");
    expect(read.ok && read.value.cards).toMatchObject({
      layout: "ledger",
      preset: "synthwave",
      mode: "dark",
      trophies: ["night-owl"],
    });
  });

  test("never holds the scoped cards, or the repos they name, by node ID or by name", async () => {
    const keys = await published();
    const named = keys.dataFile.repos.find((r) => r.kind === "named");
    const drawn = await draw(`cards:\n  scoped:\n    - { card: activity, repo: ${NAMED.id} }`, {
      keyOfId: (id) => (id === NAMED.id ? named?.key : undefined),
    });
    expect(drawn.problems).toEqual([]);
    const text = drawn.files.find((f) => f.path === LOOK_FILE_PATH)?.text ?? "";
    expect(text).not.toContain("scoped");
    expect(text).not.toContain(NAMED.id);
    expect(text).not.toContain(NAMED.name);
  });
});
