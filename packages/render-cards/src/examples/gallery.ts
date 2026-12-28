// The examples gallery's cards: every card in each layout, every preset in light and dark, the presets again in one
// layout, and the language options, drawn from the made-up figures in figures.ts at both widths, in the folders
// pages.ts gives each a page. The trophies are in trophies.ts. pages.ts's renderGallery() draws it all;
// scripts/examples.ts writes it into the repo's examples/ folder, and gallery.test.ts fails when that folder differs, so
// a change to how cards look updates the gallery in the same PR (bun run examples).

import { CARD_LAYOUTS, CARD_WIDTHS, type CardLayout, type CardLook, type CardSpec } from "../card/render.tsx";
import { CARD_MODES, PRESETS, type Preset } from "../card/theme.ts";
import { activityCard } from "../cards/activity.tsx";
import { commitStyleCard } from "../cards/commit-style.tsx";
import { languagesCard } from "../cards/languages.tsx";
import { profileCard } from "../cards/profile.tsx";
import { projectsCard } from "../cards/projects.tsx";
import { pullRequestsCard } from "../cards/pull-requests.tsx";
import { rhythmCard } from "../cards/rhythm.tsx";
import { PRESET_COLORED } from "../cards/shared/language-colors.ts";
import { CARD_TITLES } from "../cards/shared/titles.ts";
import { splitCard } from "../cards/split.tsx";
import { ACTIVITY, COMMIT_STYLE, LANGUAGES, PROFILE, PROJECTS, PULL_REQUESTS, RHYTHM, SPLIT } from "./figures.ts";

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
export interface Example {
  readonly caption: string;
  /** The heading it's grouped under on its page, such as its preset: its caption then goes under it. */
  readonly group?: string;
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

/** The folders under examples/ the cards go in, each with its own page (README.md, pages.ts). */
export const CARD_FOLDERS = ["layouts", "presets", "same-layout", "languages"] as const;
export type CardFolder = (typeof CARD_FOLDERS)[number];

export interface Section {
  readonly folder: CardFolder;
  /** The section's heading, for a page of several sections (the layouts); a page of one takes its folder's title. */
  readonly heading?: string;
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
export function displayName(value: string): string {
  return value
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * The look keys tallied.yml sets under `cards`, in the order the settings show them; width and the logo table (which
 * the studio passes) aren't settings.
 */
const LOOK_KEY_ORDER: Record<Exclude<keyof CardLook, "width" | "logos">, number> = {
  layout: 0,
  preset: 1,
  mode: 2,
  languageColors: 3,
  languageMarks: 4,
  languageLogos: 5,
};
/** Every look key but width and logos, in order; a key CardLook gains fails the type check above until it's listed. */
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

/**
 * The layout the same-layout examples share: `tallied.yml`'s default. A few presets are drawn in it in presets/ too;
 * they're drawn again so the folder is complete.
 */
const SAME_LAYOUT: CardLayout = "signal";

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
        path: `${"layouts" satisfies CardFolder}/${layout}/${c.file}`,
        card: c,
        look,
      })),
    };
  });

  const profile = card("profile");
  /** The profile card in one preset, in light and in dark. */
  const presetPair = (folder: CardFolder, preset: Preset, layout: CardLayout): Example[] =>
    FIXED_MODES.map((mode) => {
      const look = { layout, preset, mode };
      return {
        group: displayName(preset),
        caption: displayName(mode),
        yaml: settingsOf(look),
        label: `Profile card, ${displayName(preset)} preset, ${displayName(layout)} layout, ${mode}`,
        path: `${folder}/${preset}/${mode}`,
        card: profile,
        look,
      };
    });
  const presets: Section = {
    folder: "presets",
    intro:
      `The profile card in each of the ${PRESETS.length} presets, pinned to light and to dark. Any preset works with ` +
      "any layout, so the layouts take turns here; [Presets in one layout](../same-layout/README.md) compares them " +
      "like for like. Left to its default, `mode: auto`, a card follows the reader's " +
      "light or dark setting instead, as the examples on the layouts and languages pages do.",
    examples: PRESETS.flatMap((preset, i) =>
      presetPair("presets", preset, CARD_LAYOUTS[i % CARD_LAYOUTS.length] ?? "signal"),
    ),
  };
  const sameLayout: Section = {
    folder: "same-layout",
    intro:
      `The profile card in each of the ${PRESETS.length} presets again, pinned to light and to dark, all in the ` +
      `${displayName(SAME_LAYOUT)} layout, so they compare like for like. [Presets](../presets/README.md) shows ` +
      "them across the layouts.",
    examples: PRESETS.flatMap((preset) => presetPair("same-layout", preset, SAME_LAYOUT)),
  };

  const languages = card("languages");
  const option = (caption: string, what: string, path: string, extra: Partial<CardLook>, note = ""): Example => {
    const look = { layout: "signal", preset: "signal", mode: "auto", ...extra } as const;
    return {
      caption,
      ...(note === "" ? {} : { note }),
      yaml: settingsOf(look),
      label: `Languages card, Signal preset, ${what}`,
      path: `${"languages" satisfies CardFolder}/${path}`,
      card: languages,
      look,
    };
  };
  const presetColored = PRESET_COLORED.map(displayName).join(" and ");
  const languageOptions: Section = {
    folder: "languages",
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

  return [...layouts, presets, sameLayout, languageOptions];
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
