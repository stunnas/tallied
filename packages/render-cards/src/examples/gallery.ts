// The examples gallery: every card in every layout, every preset, and the language and color options, each at both
// widths, drawn from made-up figures so it shows no one's real activity. scripts/examples.ts writes the cards and the
// gallery's README into the repo's examples/ folder; gallery.test.ts fails when the folder differs from what the
// renderer draws now, so a change to how cards look updates the gallery in the same PR (bun run examples).

import {
  CARD_LAYOUTS,
  CARD_WIDTHS,
  type CardLayout,
  type CardLook,
  type CardSpec,
  type CardWidth,
} from "../card/render.tsx";
import { type CardMode, PRESETS, type Preset } from "../card/theme.ts";
import { type ActivityFigures, activityCard } from "../cards/activity.tsx";
import { type CommitStyleFigures, commitStyleCard } from "../cards/commit-style.tsx";
import { type LanguagesFigures, languagesCard } from "../cards/languages.tsx";
import { type ProfileFigures, profileCard } from "../cards/profile.tsx";
import { type ProjectsFigures, projectsCard } from "../cards/projects.tsx";
import { type PullRequestsFigures, pullRequestsCard } from "../cards/pull-requests.tsx";
import { type RhythmFigures, rhythmCard } from "../cards/rhythm.tsx";
import { type SplitFigures, splitCard } from "../cards/split.tsx";

const LOGIN = "example";
const TIMEZONE = "America/New_York";

const PROFILE: ProfileFigures = {
  login: LOGIN,
  commits: 1284,
  prsMerged: 96,
  reviews: 141,
  streak: 23,
  languages: [
    { name: "TypeScript", share: 0.46 },
    { name: "Rust", share: 0.21 },
    { name: "Go", share: 0.12 },
    { name: "Python", share: 0.09 },
    { name: "Other", share: 0.12 },
  ],
  trophies: [
    { id: "night-owl", name: "Night Owl" },
    { id: "every-day-of-the-week", name: "Every Day of the Week" },
    { id: "full-tally", name: "Full Tally" },
  ],
  repos: { public: 9, private: 3 },
};

const LANGUAGES: LanguagesFigures = {
  languages: [
    { name: "TypeScript", share: 0.46, lines: 84_200 },
    { name: "Rust", share: 0.21, lines: 38_500 },
    { name: "Go", share: 0.12, lines: 22_000 },
    { name: "Python", share: 0.09, lines: 16_500 },
    { name: "Other", share: 0.12, lines: 22_000 },
  ],
  count: 7,
  lines: 183_200,
};

/** A steady year with a quieter stretch in the summer, from Monday 1 December 2025. */
const WEEKS: ActivityFigures["weeks"] = Array.from({ length: 53 }, (_, i) => ({
  monday: new Date(Date.UTC(2025, 11, 1 + i * 7)).toISOString().slice(0, 10),
  activeDays: i >= 30 && i < 36 ? i % 3 : ([5, 4, 6, 3, 5, 7, 4][i % 7] ?? 0),
  elsewhereDays: 0,
}));

const ACTIVITY: ActivityFigures = {
  streak: 23,
  longest: 41,
  activeDays: WEEKS.reduce((sum, week) => sum + week.activeDays, 0),
  weeks: WEEKS,
  timezone: TIMEZONE,
};

const RHYTHM: RhythmFigures = {
  byHour: [2, 1, 0, 0, 0, 0, 0, 1, 4, 8, 10, 9, 6, 8, 10, 9, 7, 6, 6, 9, 12, 14, 9, 4],
  byWeekday: [40, 52, 46, 44, 30, 8, 7],
  busiestHour: 21,
  busiestWeekday: 1,
  sessions: 312,
  averageMinutes: 100,
  sessionGapMinutes: 120,
  timezone: TIMEZONE,
};

const PULL_REQUESTS: PullRequestsFigures = {
  opened: 96,
  merged: 88,
  closed: 5,
  mergeTime: { fromHours: 4, toHours: 24 },
  reviews: 141,
  commentsPerReview: 2.4,
  waitTime: { kind: "response", range: { fromHours: 0, toHours: 1 } },
  repos: { public: 6, private: 3 },
};

const COMMIT_STYLE: CommitStyleFigures = {
  commits: 1284,
  typicalSize: { from: 10, to: 49 },
  types: [
    { type: "feat", share: 0.34 },
    { type: "fix", share: 0.27 },
    { type: "refactor", share: 0.14 },
    { type: "ci", share: 0.11 },
  ],
  other: 0.14,
  conventionalShare: 0.84,
  subjectLength: { from: 30, to: 49 },
  smallShare: 0.61,
  smallLines: 50,
};

const PROJECTS: ProjectsFigures = {
  reposActive: 12,
  active: 9,
  quiet: 3,
  quietAfterDays: 180,
  stars: 1210,
  followers: 214,
  releases: 14,
  testShare: 0.31,
  top: [
    { name: "example/tally-marks", stars: 934, releases: 6 },
    { name: "example/ferrule", stars: 264, releases: 1 },
    { name: "example/dotfiles", stars: 12, releases: 0 },
  ],
  repos: { public: 9, private: 3 },
};

const SPLIT: SplitFigures = {
  public: {
    commits: 796,
    lines: 64_100,
    prsMerged: 71,
    reviews: 98,
    topLanguage: "TypeScript",
    byHour: [1, 0, 0, 0, 0, 0, 0, 1, 2, 5, 6, 6, 4, 5, 6, 5, 4, 3, 4, 7, 9, 10, 6, 3],
    busiestHours: [21],
  },
  private: {
    commits: 488,
    lines: 52_300,
    prsMerged: 17,
    reviews: 43,
    topLanguage: "Go",
    byHour: [1, 1, 0, 0, 0, 0, 0, 0, 2, 3, 5, 3, 2, 3, 4, 4, 3, 3, 2, 2, 3, 4, 3, 1],
    busiestHours: [10],
  },
  timezone: TIMEZONE,
  repos: { public: 9, private: 3 },
};

/** Each card, by the file name a run publishes it under, with its title and how to draw it in a look. */
export const GALLERY_CARDS = [
  { file: "profile", title: "Profile", draw: (look: CardLook) => profileCard(PROFILE, look) },
  { file: "languages", title: "Languages", draw: (look: CardLook) => languagesCard(LANGUAGES, look) },
  { file: "activity", title: "Activity", draw: (look: CardLook) => activityCard(ACTIVITY, look) },
  { file: "rhythm", title: "Rhythm", draw: (look: CardLook) => rhythmCard(RHYTHM, look) },
  { file: "pull-requests", title: "Pull requests", draw: (look: CardLook) => pullRequestsCard(PULL_REQUESTS, look) },
  { file: "commit-style", title: "Commit style", draw: (look: CardLook) => commitStyleCard(COMMIT_STYLE, look) },
  { file: "projects", title: "Projects", draw: (look: CardLook) => projectsCard(PROJECTS, look) },
  { file: "split", title: "Public and private", draw: (look: CardLook) => splitCard(SPLIT, look) },
] as const;

/** One example: where it goes in examples/ (both widths share it, the narrow one with -narrow) and how to draw it. */
export interface Example {
  /** The path under examples/, without the width suffix or .svg, such as "layouts/signal/profile". */
  readonly path: string;
  readonly draw: (width: CardWidth) => CardSpec;
}

/** A gallery section: its heading, what it shows, the `tallied.yml` that gives that look, and its examples. */
export interface Section {
  readonly heading: string;
  readonly intro: string;
  readonly yaml?: string;
  readonly examples: readonly { readonly caption: string; readonly example: Example }[];
}

/** What each layout does, for its section's intro. */
const LAYOUT_SHAPES: Record<CardLayout, string> = {
  signal: "One big number up front",
  instrument: "The figures as a grid",
  ledger: "Ruled rows of labels and figures",
};

/** The presets' display names, as tallied.yml's values are kebab-case. */
function presetTitle(preset: Preset): string {
  return preset
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function lookOf(
  layout: CardLayout,
  preset: Preset,
  width: CardWidth,
  extra: Partial<CardLook> = {},
  mode: CardMode = "auto",
): CardLook {
  return { layout, preset, mode, width, ...extra };
}

/** Every section of the gallery, in order. */
export function gallerySections(): readonly Section[] {
  const layouts: Section[] = CARD_LAYOUTS.map((layout) => ({
    heading: `${presetTitle(layout)} layout`,
    intro: `${LAYOUT_SHAPES[layout]}. All eight cards, with the ${presetTitle(layout)} preset.`,
    yaml: `cards:\n  layout: ${layout}\n  preset: ${layout}`,
    examples: GALLERY_CARDS.map((card) => ({
      caption: card.title,
      example: {
        path: `layouts/${layout}/${card.file}`,
        draw: (width: CardWidth) => card.draw(lookOf(layout, layout, width)),
      },
    })),
  }));
  const profile = GALLERY_CARDS[0];
  const languages = GALLERY_CARDS[1];
  const presets: Section = {
    heading: "Presets",
    intro: "The profile card in each of the twelve presets, in the Signal layout. Any preset works with any layout.",
    yaml: "cards:\n  preset: synthwave",
    examples: PRESETS.map((preset) => ({
      caption: presetTitle(preset),
      example: { path: `presets/${preset}`, draw: (width) => profile.draw(lookOf("signal", preset, width)) },
    })),
  };
  const modes: Section = {
    heading: "Light and dark",
    intro:
      "By default a card follows the reader's light or dark setting (`auto`, as every other example here does). " +
      "Set `mode` to keep one.",
    yaml: "cards:\n  mode: light",
    examples: (["light", "dark"] as const).map((mode) => ({
      caption: mode === "light" ? "Light" : "Dark",
      example: {
        path: `modes/${mode}`,
        draw: (width) => profile.draw(lookOf("instrument", "instrument", width, {}, mode)),
      },
    })),
  };
  const languageOptions: Section = {
    heading: "Language colors and marks",
    intro:
      "The Languages card with each language in its own color and logo (the default), with colored squares " +
      "instead of logos, and with the preset's own chart colors.",
    yaml: "cards:\n  languageMarks: square\n  languageColors: preset",
    examples: [
      {
        caption: "Own colors and logos",
        example: { path: "languages/logos", draw: (width) => languages.draw(lookOf("signal", "deep-sea", width)) },
      },
      {
        caption: "Squares (`languageMarks: square`)",
        example: {
          path: "languages/squares",
          draw: (width) => languages.draw(lookOf("signal", "deep-sea", width, { languageMarks: "square" })),
        },
      },
      {
        caption: "Preset colors (`languageColors: preset`)",
        example: {
          path: "languages/preset-colors",
          draw: (width) => languages.draw(lookOf("signal", "synthwave", width, { languageColors: "preset" })),
        },
      },
    ],
  };
  return [...layouts, presets, modes, languageOptions];
}

/** Each file the gallery draws: its path under examples/ and the spec at its width. */
export function galleryFiles(): readonly {
  readonly path: string;
  readonly spec: CardSpec;
  readonly width: CardWidth;
}[] {
  return gallerySections().flatMap((section) =>
    section.examples.flatMap(({ example }) =>
      CARD_WIDTHS.map((width) => ({
        path: `${example.path}${width === "wide" ? "" : "-narrow"}.svg`,
        spec: example.draw(width),
        width,
      })),
    ),
  );
}

/** GitHub's anchor for a heading: lower case, spaces as hyphens, punctuation other than hyphens dropped. */
function anchor(heading: string): string {
  return heading
    .toLowerCase()
    .replaceAll(" ", "-")
    .replaceAll(/[^a-z0-9-]/g, "");
}

/** Escapes text for an HTML attribute in the README: alt text is the card's own, which may hold quotes. */
function attribute(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/**
 * The gallery's README: each section's heading, intro and settings, then each example wide and, under it, narrow.
 * `alts` gives each file's alt text, by its path under examples/.
 */
export function galleryReadme(alts: ReadonlyMap<string, string>): string {
  const img = (path: string) => {
    const alt = alts.get(path);
    if (alt === undefined) throw new Error(`No alt text for ${path}`);
    return `<img src="${path}" alt="${attribute(alt)}">`;
  };
  const lines = [
    "# Examples",
    "",
    "Every Tallied card in each layout, preset and option, each at both widths: wide (830 px) above narrow (410 px).",
    "The figures are made up, so they show no one's real activity. Each section shows the `tallied.yml` settings for",
    'its look; the Tallied README\'s ["Make it yours"](../README.md#make-it-yours) explains each one.',
    "",
    "These files are generated: run `bun run examples` from the repo root after changing how cards look. A test",
    "fails when they're out of date.",
    "",
    ...gallerySections().map((section) => `- [${section.heading}](#${anchor(section.heading)})`),
    "",
  ];
  for (const section of gallerySections()) {
    lines.push(`## ${section.heading}`, "", section.intro, "");
    if (section.yaml !== undefined) lines.push("```yaml", section.yaml, "```", "");
    for (const { caption, example } of section.examples) {
      lines.push(`### ${caption}`, "", img(`${example.path}.svg`), "", img(`${example.path}-narrow.svg`), "");
    }
  }
  return lines.join("\n");
}
