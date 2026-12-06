// The examples gallery, in the repo's examples/ folder: a short overview (README.md) linking to a folder for each part,
// each with its own page: layouts/ (every card in each layout), presets/ (every preset in light and dark, one folder
// each), languages/ (the color and logo options), and trophies/ (trophies.ts: an index, and a folder for each trophy).
// The cards are drawn from the made-up figures in figures.ts, at both widths. renderGallery() draws it all;
// scripts/examples.ts writes the result, and gallery.test.ts fails when the folder differs from it, so a change to how
// cards look updates the gallery in the same PR (bun run examples).

import { join } from "node:path";
import {
  CARD_LAYOUTS,
  CARD_WIDTHS,
  type CardLayout,
  type CardLook,
  type CardSpec,
  renderCard,
} from "../card/render.tsx";
import { CARD, CARD_MODES, PRESETS, type Preset } from "../card/theme.ts";
import { activityCard } from "../cards/activity.tsx";
import { commitStyleCard } from "../cards/commit-style.tsx";
import { languagesCard } from "../cards/languages.tsx";
import { profileCard } from "../cards/profile.tsx";
import { projectsCard } from "../cards/projects.tsx";
import { pullRequestsCard } from "../cards/pull-requests.tsx";
import { rhythmCard } from "../cards/rhythm.tsx";
import { PRESET_COLORED } from "../cards/shared/language-colors.ts";
import { splitCard } from "../cards/split.tsx";
import { ACTIVITY, COMMIT_STYLE, LANGUAGES, PROFILE, PROJECTS, PULL_REQUESTS, RHYTHM, SPLIT } from "./figures.ts";
import { anchor, CARD_TITLES, img } from "./shared.ts";
import { TROPHIES_DIR, trophyFiles, trophyPages } from "./trophies.ts";

/** Each card: the file name a run publishes it under, its title, its renderer, and how to draw it in a look. */
export const GALLERY_CARDS = [
  {
    file: "profile",
    title: CARD_TITLES.profile,
    renderer: profileCard,
    draw: (l: CardLook) => profileCard(PROFILE, l),
  },
  {
    file: "languages",
    title: CARD_TITLES.languages,
    renderer: languagesCard,
    draw: (l: CardLook) => languagesCard(LANGUAGES, l),
  },
  {
    file: "activity",
    title: CARD_TITLES.activity,
    renderer: activityCard,
    draw: (l: CardLook) => activityCard(ACTIVITY, l),
  },
  { file: "rhythm", title: CARD_TITLES.rhythm, renderer: rhythmCard, draw: (l: CardLook) => rhythmCard(RHYTHM, l) },
  {
    file: "pull-requests",
    title: CARD_TITLES["pull-requests"],
    renderer: pullRequestsCard,
    draw: (l: CardLook) => pullRequestsCard(PULL_REQUESTS, l),
  },
  {
    file: "commit-style",
    title: CARD_TITLES["commit-style"],
    renderer: commitStyleCard,
    draw: (l: CardLook) => commitStyleCard(COMMIT_STYLE, l),
  },
  {
    file: "projects",
    title: CARD_TITLES.projects,
    renderer: projectsCard,
    draw: (l: CardLook) => projectsCard(PROJECTS, l),
  },
  { file: "split", title: CARD_TITLES.split, renderer: splitCard, draw: (l: CardLook) => splitCard(SPLIT, l) },
] as const;

type GalleryCard = (typeof GALLERY_CARDS)[number];

function card(file: GalleryCard["file"]): GalleryCard {
  const found = GALLERY_CARDS.find((c) => c.file === file);
  if (found === undefined) throw new Error(`No gallery card ${file}`);
  return found;
}

/** One example: its heading, its exact settings, what it shows (for alt text), its path, and its look. */
interface Example {
  readonly caption: string;
  /** A sentence under the caption, when the look needs one. */
  readonly note?: string;
  /** The `tallied.yml` lines that give this look, when they differ from the section's. */
  readonly yaml?: string;
  /** What the image shows, such as "Profile card, Matrix preset, Ledger layout, dark": the start of its alt text. */
  readonly label: string;
  /** The path under examples/, without the width suffix or .svg. */
  readonly path: string;
  readonly card: GalleryCard;
  readonly look: Omit<CardLook, "width">;
}

/** The folders under examples/ the cards go in, each with its own page (README.md). */
export const CARD_FOLDERS = ["layouts", "presets", "languages"] as const;
type CardFolder = (typeof CARD_FOLDERS)[number];

/** Each folder's page title and what it shows, for its page and the overview. */
const FOLDER_PAGES: Record<CardFolder, { readonly title: string; readonly summary: string }> = {
  layouts: { title: "Layouts", summary: "Every card in the Signal, Instrument and Ledger layouts" },
  presets: { title: "Presets", summary: "The profile card in every preset, in light and in dark" },
  languages: { title: "Language colors and marks", summary: "The Languages card with each color and logo option" },
};

interface Section {
  readonly folder: CardFolder;
  readonly heading: string;
  readonly intro: string;
  /** The `tallied.yml` lines every example in the section shares. */
  readonly yaml?: string;
  readonly examples: readonly Example[];
}

const LAYOUT_SHAPES: Record<CardLayout, string> = {
  signal: "One big number up front",
  instrument: "The figures as a grid",
  ledger: "Ruled rows of labels and figures",
};

/** A layout's or preset's display name: tallied.yml's kebab-case value in title case. */
function displayName(value: string): string {
  return value
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** Where the gallery lives (the repo's examples/ folder) and the fonts it's drawn with, found from this file. */
export const EXAMPLES_DIR = join(import.meta.dir, "..", "..", "..", "..", "examples");
export const FONTS_DIR = new URL("../../fonts/", import.meta.url);

const WIDE = CARD.widths.wide;
const NARROW = CARD.widths.narrow;

/** The look keys tallied.yml sets under `cards`, in the order the settings show them. */
const LOOK_KEY_ORDER: Record<Exclude<keyof CardLook, "width">, number> = {
  layout: 0,
  preset: 1,
  mode: 2,
  languageColors: 3,
  languageMarks: 4,
  languageLogos: 5,
};
/** Every look key but width, in order; a key CardLook gains fails the type check above until it's listed. */
const LOOK_KEYS = (Object.keys(LOOK_KEY_ORDER) as (keyof typeof LOOK_KEY_ORDER)[]).sort(
  (a, b) => LOOK_KEY_ORDER[a] - LOOK_KEY_ORDER[b],
);

/**
 * The `tallied.yml` lines that give a look, built from the look itself so the two can't disagree: its layout and
 * preset always, its mode unless it's the default (`auto`), and each language option it sets.
 */
export function settingsOf(look: Omit<CardLook, "width">): string {
  const lines = ["cards:"];
  for (const key of LOOK_KEYS) {
    const value = look[key];
    if (value === undefined || (key === "mode" && value === "auto")) continue;
    lines.push(`  ${key}: ${value}`);
  }
  return lines.join("\n");
}

/** The modes a card can be fixed in: every mode but `auto`, which follows the reader. */
const FIXED_MODES = CARD_MODES.filter((mode) => mode !== "auto");

/** Every section of the gallery, in order. */
export function gallerySections(): readonly Section[] {
  const layouts: Section[] = CARD_LAYOUTS.map((layout) => {
    const look = { layout, preset: layout, mode: "auto" } as const;
    return {
      folder: "layouts",
      heading: `${displayName(layout)} layout`,
      intro: `${LAYOUT_SHAPES[layout]}. All ${GALLERY_CARDS.length} cards, with the ${displayName(layout)} preset.`,
      yaml: settingsOf(look),
      examples: GALLERY_CARDS.map((c) => ({
        caption: c.title,
        label: `${c.title} card, ${displayName(layout)} layout and preset`,
        path: `layouts/${layout}/${c.file}`,
        card: c,
        look,
      })),
    };
  });

  const profile = card("profile");
  const presets: Section = {
    folder: "presets",
    heading: "Presets in light and dark",
    intro:
      `The profile card in each of the ${PRESETS.length} presets, in light and in dark. Any preset works with any ` +
      "layout, so the layouts take turns here. Left to its default, `mode: auto`, a card follows the reader's " +
      "light or dark setting, as every other example on this page does.",
    examples: PRESETS.flatMap((preset: Preset, i) => {
      const layout = CARD_LAYOUTS[i % CARD_LAYOUTS.length] ?? "signal";
      return FIXED_MODES.map((mode) => {
        const look = { layout, preset, mode };
        return {
          caption: `${displayName(preset)}, ${mode}`,
          yaml: settingsOf(look),
          label: `Profile card, ${displayName(preset)} preset, ${displayName(layout)} layout, ${mode}`,
          path: `presets/${preset}/${mode}`,
          card: profile,
          look,
        };
      });
    }),
  };

  const languages = card("languages");
  const option = (caption: string, what: string, path: string, extra: Partial<CardLook>, note = ""): Example => {
    const look = { layout: "signal", preset: "signal", mode: "auto", ...extra } as const;
    return {
      caption,
      ...(note === "" ? {} : { note }),
      yaml: settingsOf(look),
      label: `Languages card, Signal preset, ${what}`,
      path: `languages/${path}`,
      card: languages,
      look,
    };
  };
  const presetColored = PRESET_COLORED.map(displayName).join(" and ");
  const languageOptions: Section = {
    folder: "languages",
    heading: "Language colors and marks",
    intro:
      "The Languages card in the Signal preset, one option at a time. Each language in its own color with its " +
      `logo is the default for every preset except ${presetColored}, which take the preset's colors.`,
    examples: [
      option("Own colors and logos", "own colors and logos", "logos", {
        languageColors: "language",
        languageMarks: "logo",
      }),
      option(
        "Colored squares",
        "colored squares instead of logos",
        "squares",
        { languageMarks: "square" },
        "Without a logo, a language whose color came from its logo takes GitHub's color for it, or a chart color " +
          "where that's too close to another language's.",
      ),
      option("The preset's colors", "the preset's chart colors", "preset-colors", { languageColors: "preset" }),
      option("Every logo tinted", "every logo tinted in its language's color", "recolored-logos", {
        languageLogos: "recolor",
      }),
    ],
  };

  return [...layouts, presets, languageOptions];
}

/** Each file the gallery draws, by its path under examples/, with its spec. */
export function galleryFiles(): readonly { readonly path: string; readonly spec: CardSpec }[] {
  return gallerySections().flatMap((section) =>
    section.examples.flatMap((example) =>
      CARD_WIDTHS.map((width) => ({
        path: `${example.path}${width === "wide" ? "" : "-narrow"}.svg`,
        spec: example.card.draw({ ...example.look, width }),
      })),
    ),
  );
}

/** A path under examples/ as written from a page in `folder`: the folder's own part dropped. */
function from(folder: string, path: string): string {
  return path.startsWith(`${folder}/`) ? path.slice(folder.length + 1) : path;
}

/** An example's wide image and, under it, its narrow one, as a page in `folder` shows them. */
function examplePair(folder: string, example: Example, alts: ReadonlyMap<string, string>): string[] {
  const wide = `${example.path}.svg`;
  const own = alts.get(wide);
  if (own === undefined) throw new Error(`No alt text for ${wide}`);
  return [
    img(from(folder, wide), `${example.label}, wide (${WIDE} px). ${own}`),
    "",
    img(from(folder, `${example.path}-narrow.svg`), `${example.label}, narrow (${NARROW} px), with the same figures.`),
    "",
  ];
}

/**
 * A folder's page (examples/<folder>/README.md): its sections, each example under its heading with its settings, wide
 * and then narrow. A folder of several sections (the layouts) has a contents list and a heading for each. Each wide
 * image's alt text names its look and width, then the card's own description of its figures; the narrow one names its
 * look and width only. `alts` gives each wide file's own alt text, by its path under examples/.
 */
function folderPage(folder: CardFolder, alts: ReadonlyMap<string, string>): string {
  const sections = gallerySections().filter((section) => section.folder === folder);
  const several = sections.length > 1;
  const lines = [`# ${FOLDER_PAGES[folder].title}`, ""];
  if (several) {
    lines.push(...sections.map((section) => `- [${section.heading}](#${anchor(section.heading)})`), "");
  }
  for (const section of sections) {
    if (several) lines.push(`## ${section.heading}`, "");
    lines.push(section.intro, "");
    if (section.yaml !== undefined) lines.push("```yaml", section.yaml, "```", "");
    for (const example of section.examples) {
      lines.push(`${several ? "###" : "##"} ${example.caption}`, "");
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
 * side by side are close in height (the Rhythm card's three layouts; four presets in the same layout).
 */
const OVERVIEW: Record<CardFolder, readonly string[]> = {
  layouts: ["layouts/signal/rhythm", "layouts/instrument/rhythm", "layouts/ledger/rhythm"],
  presets: ["presets/synthwave/dark", "presets/forest/light", "presets/monochrome/dark", "presets/signal/light"],
  languages: ["languages/logos", "languages/squares"],
};

/** The trophies the overview shows, by id. */
const OVERVIEW_TROPHIES = ["night-owl", "polyglot", "merge-train", "shipper"];

/**
 * The gallery's front page, examples/README.md: what the examples are, then a few from each folder, narrow and side by
 * side where there's room, each section linking to its folder's page for the rest.
 */
function overviewPage(alts: ReadonlyMap<string, string>): string {
  const examples = new Map(gallerySections().flatMap((section) => section.examples.map((e) => [e.path, e])));
  const lines = [
    "# Examples",
    "",
    "What Tallied's cards and trophies look like, in every layout, preset and option. The figures are made up, so",
    "they show no one's real activity: one invented year, the same on every card.",
    "",
    "Each folder's page shows all of its examples, wide and narrow, with the `tallied.yml` lines that give each look;",
    'the Tallied README\'s ["Make it yours"](../README.md#make-it-yours) explains each setting.',
    "",
  ];
  for (const folder of CARD_FOLDERS) {
    const page = FOLDER_PAGES[folder];
    lines.push(`## ${page.title}`, "", `${page.summary}. [See them all](${folder}/README.md).`, "");
    const shown = OVERVIEW[folder].map((path) => {
      const example = examples.get(path);
      if (example === undefined) throw new Error(`No example ${path}`);
      const own = alts.get(`${path}.svg`);
      if (own === undefined) throw new Error(`No alt text for ${path}.svg`);
      return img(`${path}-narrow.svg`, `${example.label}, narrow (${NARROW} px). ${own}`, true);
    });
    lines.push(shown.join(" "), "");
  }
  lines.push(
    "## Trophies",
    "",
    `Every trophy, how it's earned and its levels, each with its own page. [See them all](${TROPHIES_DIR}/README.md).`,
    "",
    OVERVIEW_TROPHIES.map((id) => {
      const path = `${TROPHIES_DIR}/${id}/${id}.svg`;
      const alt = alts.get(path);
      if (alt === undefined) throw new Error(`No alt text for ${path}`);
      return `[${img(path, alt, true)}](${TROPHIES_DIR}/${id}/${id}.md)`;
    }).join(" "),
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
