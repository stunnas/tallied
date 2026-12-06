// The trophies part of the examples gallery: examples/trophies/ holds an index of every trophy (README.md), and for each
// trophy its tile (<id>.svg, trophy-tile.tsx, drawn at its top level) and a page saying how it's earned (<id>.md). What
// each trophy is and how it's earned comes from core's TROPHY_GUIDE, the one place the rules are written, so the pages
// can't drift from them; gallery.ts draws and writes these with the rest of the gallery.

import { TROPHY_CARDS, TROPHY_GUIDE, type TrophyCard, type TrophyGuide } from "@tallied/core";
import type { CardLook, CardSpec } from "../card/render.tsx";
import { trophyTile } from "../cards/trophy-tile.tsx";
import { escapeAttribute } from "../escape.ts";

/** The folder under examples/ the trophies go in. */
export const TROPHIES_DIR = "trophies";

/** Each card's title, as the gallery and the cards write it. */
const CARD_TITLES: Record<TrophyCard, string> = {
  activity: "Activity",
  rhythm: "Rhythm",
  "pull-requests": "Pull requests",
  languages: "Languages",
  "commit-style": "Commit style",
  projects: "Projects",
};

const LOOK: Omit<CardLook, "width"> = { layout: "signal", preset: "signal", mode: "auto" };

/** A level as written: "25", "90%", or "every week" for Full Tally's top. */
function levelText(level: number | "all", unit: "%" | undefined): string {
  if (level === "all") return "every week";
  return `${level.toLocaleString("en-US")}${unit ?? ""}`;
}

/** A trophy's levels on one line: "5 · 10 · 25 · 50 · 100", the unit once at the end ("50 · 60 · 70 · 80 · 90%"). */
export function levelsLine(guide: TrophyGuide): string | undefined {
  if (guide.levels === undefined) return undefined;
  const numbers = guide.levels.map((level) => levelText(level, undefined));
  return `${numbers.join(" · ")}${guide.unit ?? ""}`;
}

/** Each trophy's tile, by its path under examples/, drawn at its top level. */
export function trophyFiles(): readonly { readonly path: string; readonly spec: CardSpec }[] {
  return TROPHY_GUIDE.map((guide) => {
    const levels = levelsLine(guide);
    return {
      path: `${TROPHIES_DIR}/${guide.id}.svg`,
      spec: trophyTile(
        {
          id: guide.id,
          name: guide.name,
          card: CARD_TITLES[guide.card],
          about: guide.about,
          ...(guide.from === undefined ? {} : { from: guide.from }),
          ...(levels === undefined ? {} : { levels }),
          level: guide.levels === undefined ? 1 : 5,
          maxLevel: guide.levels === undefined ? 1 : 5,
        },
        { ...LOOK, width: "narrow" },
      ),
    };
  });
}

function img(path: string, alt: string): string {
  return `<img src="${path}" alt="${escapeAttribute(alt)}" dir="auto">`;
}

/** What a setting a trophy reads asks of tallied.yml. */
const NEEDS: Record<TrophyGuide["needs"][number], string> = {
  timezone:
    "It counts only once `timezone` is set in `tallied.yml`, since days and hours count in UTC until then and a " +
    "trophy read by hour or day would be wrong.",
  firstReviewTimes:
    "It counts only with `firstReviewTimes: true` in `tallied.yml`, since it reads how long others took to first " +
    "review your pull requests.",
};

/** One trophy's page, under examples/trophies/. `alt` is its tile's alt text. */
function trophyPage(guide: TrophyGuide, alt: string): string {
  const lines = [
    `# ${guide.name}`,
    "",
    img(`${guide.id}.svg`, alt),
    "",
    `**How it's earned:** ${guide.about}.`,
    "",
    `It's one of the ${CARD_TITLES[guide.card]} card's trophies, and reads ${guide.span ?? "the past year"}.`,
    "",
  ];
  if (guide.from !== undefined) lines.push(`It reads nothing from less than ${guide.from}.`, "");
  if (guide.levels === undefined) {
    lines.push("It has one level: earned or not.", "");
  } else {
    lines.push("| Level | At least |", "| --- | --- |");
    guide.levels.forEach((level, i) => {
      const needs = level === "all" ? "Every week the year touches (52 or 53)" : levelText(level, guide.unit);
      lines.push(`| ${i + 1} | ${needs} |`);
    });
    lines.push("", "Each level is a stroke in its tally; the fifth strikes through the four before it.", "");
  }
  for (const setting of guide.needs) lines.push(NEEDS[setting], "");
  lines.push(
    "To show it on your profile card once you've earned it, name it in `tallied.yml` (up to three, in order):",
    "",
    "```yaml",
    "cards:",
    `  trophies: [${guide.id}]`,
    "```",
    "",
    "[All trophies](README.md)",
    "",
  );
  return lines.join("\n");
}

/** The trophies' index, examples/trophies/README.md: every trophy by card, its tile linking to its page. */
function trophyIndex(alts: ReadonlyMap<string, string>): string {
  const lines = [
    "# Trophies",
    "",
    `Tallied has ${TROPHY_GUIDE.length} trophies, each earned from figures a card already shows, over the past year.`,
    "Some have five levels, drawn as a tally whose fifth stroke strikes through the four before it; the rest have one.",
    "The profile card shows up to three you've earned: the highest by default, or the ones you name under",
    "`cards.trophies` in `tallied.yml`. Each tile here is drawn at its top level; select one for how it's earned.",
    "",
    ...TROPHY_CARDS.map((card) => `- [${CARD_TITLES[card]}](#${CARD_TITLES[card].toLowerCase().replaceAll(" ", "-")})`),
    "",
  ];
  for (const card of TROPHY_CARDS) {
    lines.push(`## ${CARD_TITLES[card]}`, "");
    for (const guide of TROPHY_GUIDE.filter((g) => g.card === card)) {
      const path = `${TROPHIES_DIR}/${guide.id}.svg`;
      const alt = alts.get(path);
      if (alt === undefined) throw new Error(`No alt text for ${path}`);
      lines.push(`[${img(`${guide.id}.svg`, alt)}](${guide.id}.md)`, "");
    }
  }
  return lines.join("\n");
}

/** The trophies' Markdown files, by path under examples/: the index and each trophy's page. */
export function trophyPages(alts: ReadonlyMap<string, string>): Map<string, string> {
  const pages = new Map<string, string>([[`${TROPHIES_DIR}/README.md`, trophyIndex(alts)]]);
  for (const guide of TROPHY_GUIDE) {
    const alt = alts.get(`${TROPHIES_DIR}/${guide.id}.svg`);
    if (alt === undefined) throw new Error(`No alt text for ${guide.id}`);
    pages.set(`${TROPHIES_DIR}/${guide.id}.md`, trophyPage(guide, alt));
  }
  return pages;
}
