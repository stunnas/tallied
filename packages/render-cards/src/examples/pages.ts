// The examples gallery's pages and its drawing, in the repo's examples/ folder: a short overview (README.md), a few
// examples from each part side by side, linking to each part's own folder and page: layouts/, presets/, same-layout/
// and languages/ (gallery.ts's cards, every one wide then narrow with its settings), and trophies/ (trophies.ts:
// an index, and a folder for each trophy). renderGallery() draws it all; scripts/examples.ts writes it, and
// gallery.test.ts fails when examples/ differs from it, so a change to how cards look updates the gallery in the same PR (bun run examples).

import { join } from "node:path";
import { CARD_LAYOUTS, renderCard } from "../card/render.tsx";
import { CARD } from "../card/theme.ts";
import { CARD_FOLDERS, type CardFolder, displayName, type Example, galleryFiles, gallerySections } from "./gallery.ts";
import { altOf, anchor, img, relativeTo } from "./shared.ts";
import { TROPHIES_DIR, trophyFiles, trophyLink, trophyPages } from "./trophies.ts";

/** Where the gallery lives (the repo's examples/ folder) and the fonts it's drawn with, found from this file. */
export const EXAMPLES_DIR = join(import.meta.dir, "..", "..", "..", "..", "examples");
export const FONTS_DIR = new URL("../../fonts/", import.meta.url);

const WIDE = CARD.widths.wide;
const NARROW = CARD.widths.narrow;

/** Each card folder's page title, and what it shows, for its page and the overview. */
const FOLDER_PAGES: Record<CardFolder, { readonly title: string; readonly summary: string }> = {
  layouts: {
    title: "Layouts",
    summary: `Every card in the ${CARD_LAYOUTS.map(displayName)
      .join(", ")
      .replace(/, ([^,]*)$/, " and $1")} layouts`,
  },
  presets: {
    title: "Presets",
    summary: "The profile card in every preset, in light and in dark, the layouts taking turns",
  },
  "same-layout": {
    title: "Presets in one layout",
    summary: "The same profile card in every preset, all in one layout, to compare presets like for like",
  },
  languages: { title: "Language colors and marks", summary: "The Languages card with each color and logo option" },
};

/** What the overview's link to each part says, so each names where it goes. */
const SEE_ALL: Record<CardFolder | "trophies", string> = {
  layouts: "See all layouts",
  presets: "See all presets",
  "same-layout": "See all presets in one layout",
  languages: "See all language options",
  trophies: "See all trophies",
};

/** An example's wide image and, under it, its narrow one, as a page in `folder` shows them. */
function examplePair(folder: string, example: Example, alts: ReadonlyMap<string, string>): string[] {
  const own = altOf(alts, `${example.path}.svg`);
  return [
    img(relativeTo(folder, `${example.path}.svg`), `${example.label}, wide (${WIDE} px). ${own}`),
    "",
    img(
      relativeTo(folder, `${example.path}-narrow.svg`),
      `${example.label}, narrow (${NARROW} px), with the same figures.`,
    ),
    "",
  ];
}

/**
 * A card folder's page (examples/<folder>/README.md): a contents list, then each example under its heading with its
 * settings, wide and then narrow. The layouts' page has a heading for each layout and each card under it; the presets'
 * and same-layout pages a heading for each preset, with light and dark under it; the languages' page a heading for each
 * option. `alts` gives each wide file's own alt text, by its path under examples/.
 */
function folderPage(folder: CardFolder, alts: ReadonlyMap<string, string>): string {
  const sections = gallerySections().filter((section) => section.folder === folder);
  const several = sections.length > 1;
  const groups = [...new Set(sections.flatMap((section) => section.examples.map((e) => e.group ?? "")))].filter(
    (group) => group !== "",
  );
  const headingOf = (section: (typeof sections)[number]) => {
    if (section.heading === undefined)
      throw new Error(`A section of ${folder}/ has no heading, and its page has several`);
    return section.heading;
  };
  const contents = several ? sections.map(headingOf) : groups;
  const lines = [`# ${FOLDER_PAGES[folder].title}`, ""];
  for (const section of sections) {
    if (several) {
      if (section === sections[0]) lines.push(...contents.map((h) => `- [${h}](#${anchor(h)})`), "");
      lines.push(`## ${headingOf(section)}`, "");
    }
    lines.push(section.intro, "");
    if (!several && contents.length > 0) lines.push(...contents.map((h) => `- [${h}](#${anchor(h)})`), "");
    if (section.yaml !== undefined) lines.push("```yaml", section.yaml, "```", "");
    let group: string | undefined;
    for (const example of section.examples) {
      if (example.group !== undefined && example.group !== group) {
        group = example.group;
        lines.push(`## ${group}`, "");
      }
      lines.push(`${several || example.group !== undefined ? "###" : "##"} ${example.caption}`, "");
      if (example.note !== undefined) lines.push(example.note, "");
      if (example.yaml !== undefined) lines.push("```yaml", example.yaml, "```", "");
      lines.push(...examplePair(folder, example, alts));
    }
  }
  lines.push("[All examples](../README.md)", "");
  return lines.join("\n");
}

/**
 * The examples the overview shows from each folder, by path under examples/: a few, narrow only, chosen so the ones
 * side by side are close in height (the Rhythm card's three layouts; four presets in the same layout, then three more).
 */
const OVERVIEW: Record<CardFolder, readonly string[]> = {
  layouts: ["layouts/signal/rhythm", "layouts/instrument/rhythm", "layouts/ledger/rhythm"],
  presets: ["presets/synthwave/dark", "presets/forest/light", "presets/monochrome/dark", "presets/signal/light"],
  "same-layout": ["same-layout/deep-sea/dark", "same-layout/bubblegum/light", "same-layout/ember/dark"],
  languages: ["languages/logos", "languages/squares"],
};

/** What the overview says under each folder's examples, built from the examples it shows, so the two agree. */
function overviewNote(folder: CardFolder, shown: readonly Example[]): string {
  if (folder === "layouts") {
    const cards = [...new Set(shown.map((e) => e.card.title))].join(" and ");
    return `The ${cards} card, in order: ${shown.map((e) => displayName(e.look.layout)).join(", ")}.`;
  }
  if (folder === "presets" || folder === "same-layout") {
    const looks = shown.map((e) => `${displayName(e.look.preset)} ${e.look.mode}`).join(", ");
    const layouts = [...new Set(shown.map((e) => displayName(e.look.layout)))];
    return `In order: ${looks}${layouts.length === 1 ? `, all in the ${layouts[0]} layout` : ""}.`;
  }
  return `In order: ${shown.map((e) => e.caption).join(", ")}.`;
}

/**
 * The trophies the overview shows, by id: two with five levels and two with one, so it shows both kinds, in that order
 * so each row of two holds one kind. The first three are the ones the sample profile card shows.
 */
export const OVERVIEW_TROPHIES = ["night-owl", "full-tally", "every-day-of-the-week", "bilingual"];

/**
 * The gallery's front page, examples/README.md: what the examples are, then a few from each folder, narrow and side by
 * side where there's room, each part linking to its folder's page for the rest.
 */
function overviewPage(alts: ReadonlyMap<string, string>): string {
  const examples = new Map(gallerySections().flatMap((section) => section.examples.map((e) => [e.path, e])));
  const lines = [
    "# Examples",
    "",
    "What Tallied's cards and trophies look like, in every layout, preset and option. The figures are made up, so",
    "they show no one's real activity: one invented year, the same on every card. Commit totals skip merge commits,",
    "while the charts of commits by hour and weekday include them, as on real cards.",
    "",
    "The pages for layouts, presets and languages show every example, wide and narrow, with the `tallied.yml` lines",
    'that give each look; the Tallied README\'s ["Make it yours"](../README.md#make-it-yours) explains each setting.',
    "",
  ];
  for (const folder of CARD_FOLDERS) {
    const page = FOLDER_PAGES[folder];
    lines.push(`## ${page.title}`, "", `${page.summary}. [${SEE_ALL[folder]}](${folder}/README.md).`, "");
    const shown = OVERVIEW[folder].map((path) => {
      const example = examples.get(path);
      if (example === undefined) throw new Error(`No example ${path}`);
      return example;
    });
    const images = shown.map((e) =>
      img(`${e.path}-narrow.svg`, `${e.label}, narrow (${NARROW} px). ${altOf(alts, `${e.path}.svg`)}`, true),
    );
    lines.push(images.join(" "), "", overviewNote(folder, shown), "");
  }
  lines.push(
    "## Trophies",
    "",
    `Every trophy, how it's earned and its levels, each with its own page. [${SEE_ALL.trophies}](${TROPHIES_DIR}/README.md).`,
    "",
    // The overview sits in examples/ itself.
    OVERVIEW_TROPHIES.map((id) => trophyLink(id, alts, "")).join(" "),
    "",
    "Two with five levels, then two with one.",
    "",
    "These files are generated: run `bun run examples` from the repo root after changing how cards look. A test fails",
    "when they're out of date.",
    "",
  );
  return lines.join("\n");
}

/** The gallery's pages, by path under examples/: the overview and each card folder's page. */
export function galleryPages(alts: ReadonlyMap<string, string>): Map<string, string> {
  return new Map([
    ["README.md", overviewPage(alts)],
    ...CARD_FOLDERS.map((folder) => [`${folder}/README.md`, folderPage(folder, alts)] as const),
  ]);
}

/** Draws the whole gallery: every file by its path under examples/, the cards, the trophies and their pages. */
export async function renderGallery(fontsDir: URL): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  const alts = new Map<string, string>();
  for (const file of [...galleryFiles(), ...trophyFiles()]) {
    // No remote fonts: the made-up figures need only the fonts the repo keeps.
    const drawn = await renderCard(file.spec, fontsDir);
    files.set(file.path, drawn.svg);
    alts.set(file.path, drawn.alt);
  }
  for (const [path, text] of galleryPages(alts)) files.set(path, text);
  for (const [path, text] of trophyPages(alts)) files.set(path, text);
  return files;
}
