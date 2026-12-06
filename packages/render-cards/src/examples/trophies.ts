// The trophies part of the examples gallery: examples/trophies/ holds an index of every trophy (README.md), and for each
// trophy a folder of its own with its tile (<id>/<id>.svg, trophy-tile.tsx, drawn at its top level) and a page saying
// how it's earned (<id>/<id>.md). What each trophy is and how it's earned comes from core's TROPHY_GUIDE, the one place
// the rules are written, so the pages can't drift from them; pages.ts draws and writes these with the rest.

import { SHOWN_TROPHIES, TROPHY_CARDS, TROPHY_GUIDE, type TrophyGuide } from "@tallied/core";
import type { CardLook, CardSpec } from "../card/render.tsx";
import { type TrophyTileFigures, trophyTile } from "../cards/trophy-tile.tsx";
import { altOf, anchor, CARD_TITLES, img } from "./shared.ts";

/** The folder under examples/ the trophies go in. */
export const TROPHIES_DIR = "trophies";

const LOOK: Omit<CardLook, "width"> = { layout: "signal", preset: "signal", mode: "auto" };

/** A level as written: "25", "90%", or "every week" for Full Tally's top. */
function levelText(level: number | "all", unit: "%" | undefined): string {
  if (level === "all") return "every week";
  return `${level.toLocaleString("en-US")}${unit ?? ""}`;
}

/** A trophy's levels on one line: "5 · 10 · 25 · 50 · 100", the unit once at the end ("50 · 60 · 70 · 80 · 90%"). */
function levelsLine(guide: TrophyGuide): string | undefined {
  if (guide.levels === undefined) return undefined;
  const numbers = guide.levels.map((level) => levelText(level, undefined));
  return `${numbers.join(" · ")}${guide.unit ?? ""}`;
}

/** A trophy's tile figures, as the gallery draws it: at its top level, under its card's title. */
export function trophyFigures(guide: TrophyGuide): TrophyTileFigures {
  const levels = levelsLine(guide);
  return {
    id: guide.id,
    name: guide.name,
    card: CARD_TITLES[guide.card],
    about: guide.about,
    detail: guide.detail,
    ...(guide.from === undefined ? {} : { from: guide.from }),
    ...(levels === undefined ? {} : { levels }),
    level: guide.levels === undefined ? 1 : 5,
    maxLevel: guide.levels === undefined ? 1 : 5,
  };
}

/** Each trophy's own folder under examples/trophies/ holds its tile and its page, both named for it. */
const tilePath = (id: string) => `${TROPHIES_DIR}/${id}/${id}.svg`;
const pagePath = (id: string) => `${TROPHIES_DIR}/${id}/${id}.md`;

/** A path under examples/ as written from a page in `dir` (examples/ itself is ""). */
const fromDir = (dir: string, path: string) => (dir === "" ? path : path.slice(dir.length + 1));

/**
 * A trophy's tile, linking to its page, as a page in `dir` under examples/ writes it: "" for the overview, "trophies"
 * for the index. Tiles side by side line up at their tops. `alts` gives each tile's alt text, by its path.
 */
export function trophyLink(id: string, alts: ReadonlyMap<string, string>, dir: string): string {
  const tile = tilePath(id);
  return `[${img(fromDir(dir, tile), altOf(alts, tile), true)}](${fromDir(dir, pagePath(id))})`;
}

/** Each trophy's tile, by its path under examples/, drawn at its top level. */
export function trophyFiles(): readonly { readonly path: string; readonly spec: CardSpec }[] {
  return TROPHY_GUIDE.map((guide) => ({
    path: tilePath(guide.id),
    spec: trophyTile(trophyFigures(guide), { ...LOOK, width: "narrow" }),
  }));
}

/** What a setting a trophy reads asks of tallied.yml, in the page's facts. */
const NEEDS: Record<TrophyGuide["needs"][number], string> = {
  timezone: "`timezone` set in `tallied.yml` (days and hours count in UTC until then)",
  firstReviewTimes: "`firstReviewTimes: true` in `tallied.yml` (it reads others' first reviews of your pull requests)",
};

/** A sentence's start in capitals: "The past year". */
const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * One trophy's page, examples/trophies/<id>/<id>.md: its tile, then its facts in a table (how it's earned, its card,
 * what it reads, its minimum and the setting it needs, where it has them), its levels, and how to show it.
 */
function trophyPage(guide: TrophyGuide): string {
  // The facts follow in words, so the image's alt text only says what it is.
  const alt = `${guide.name} trophy tile, ${guide.levels === undefined ? "earned" : "drawn at its top level"}`;
  const facts: (readonly [string, string])[] = [
    ["How it's earned", guide.detail],
    ["Card", CARD_TITLES[guide.card]],
    ["Reads", capitalized(guide.span ?? "the past year")],
    ...(guide.from === undefined ? [] : [["Minimum", capitalized(guide.from)] as const]),
    ...guide.needs.map((setting) => ["Counts only with", NEEDS[setting]] as const),
    ["Levels", guide.levels === undefined ? "One: earned or not" : "Five, each a stroke in its tally"],
  ];
  const lines = [
    `# ${guide.name}`,
    "",
    img(`${guide.id}.svg`, alt),
    "",
    "| Fact | Detail |",
    "| --- | --- |",
    ...facts.map(([label, value]) => `| ${label} | ${value} |`),
    "",
  ];
  if (guide.levels !== undefined) {
    lines.push(
      "## Levels",
      "",
      "| Level | At least |",
      "| --- | --- |",
      ...guide.levels.map(
        (level, i) =>
          `| ${i + 1} | ${level === "all" ? "Every week the year touches (52 or 53)" : levelText(level, guide.unit)} |`,
      ),
      "",
    );
  }
  lines.push(
    "## Show it on your profile",
    "",
    `Once you've earned it, name it in \`tallied.yml\` (up to ${SHOWN_TROPHIES}, in order):`,
    "",
    "```yaml",
    "cards:",
    `  trophies: [${guide.id}]`,
    "```",
    "",
    "[All trophies](../README.md)",
    "",
  );
  return lines.join("\n");
}

/**
 * The trophies' index, examples/trophies/README.md: every trophy by card, its tile linking to its page, two to a line
 * (GitHub puts them side by side where there's room). `alts` gives each tile's alt text, by its path under examples/.
 */
function trophyIndex(alts: ReadonlyMap<string, string>): string {
  const lines = [
    "# Trophies",
    "",
    `Tallied has ${TROPHY_GUIDE.length} trophies, each earned from figures a card already shows, most over the past`,
    "year (each page says what it reads). Some have five levels, drawn as a tally whose fifth stroke strikes through the",
    `four before it; the rest have one. The profile card shows up to ${SHOWN_TROPHIES} you've earned: the highest by`,
    "default, or the ones you name under `cards.trophies` in `tallied.yml`. Each tile here is drawn at its top level;",
    "select one for how it's earned. Each trophy has its own folder, holding its tile and its page.",
    "",
    ...TROPHY_CARDS.map((card) => `- [${CARD_TITLES[card]}](#${anchor(CARD_TITLES[card])})`),
    "",
  ];
  for (const card of TROPHY_CARDS) {
    lines.push(`## ${CARD_TITLES[card]}`, "");
    const links = TROPHY_GUIDE.filter((g) => g.card === card).map((guide) => trophyLink(guide.id, alts, TROPHIES_DIR));
    for (let i = 0; i < links.length; i += 2) lines.push(links.slice(i, i + 2).join(" "), "");
  }
  lines.push("[All examples](../README.md)", "");
  return lines.join("\n");
}

/** The trophies' Markdown files, by path under examples/: the index and each trophy's page. */
export function trophyPages(alts: ReadonlyMap<string, string>): Map<string, string> {
  const pages = new Map<string, string>([[`${TROPHIES_DIR}/README.md`, trophyIndex(alts)]]);
  for (const guide of TROPHY_GUIDE) pages.set(pagePath(guide.id), trophyPage(guide));
  return pages;
}
