// The schema of tallied.yml, the user's config, which sits in a public repo. It decides which repos and owners appear
// by name or as anonymous rows (publish/exposure.ts has the rule for private work). What the schema enforces:
// source labels are neutral (s1, s2), secrets are given by name and never by value, private.anonymousRows and
// named.repos take repo node IDs only, each anonymous row stores its own number, and owner IDs are refused wherever a
// repo is expected. What it can't check offline: a group's
// repos and a scoped card's repo may be given as owner/name, which is meant for public repos only; confirming a repo is public needs the
// sources' live data, so that check belongs to the run. Free-text fields such as group labels could still hold a
// name or an email, which no check can rule out, so they are left to the user.
import Type from "typebox";
import {
  ANONYMOUS_SHOW_LEVELS,
  AnonymousNumber,
  AnonymousShow,
  GroupLabel,
  OwnerLogin,
  PlainText,
  PublicRepoName,
  RepoNodeId,
  RetiredNumber,
  SchemaVersion,
  SourceLabel,
  SourceSecret,
  TimeZone,
} from "./fields.ts";

/** The most trophies a profile card shows, and so the most cards.trophies may name. */
export const SHOWN_TROPHIES = 3;

/** The layouts render-cards draws (its CARD_LAYOUTS; the Action's profile-card test keeps the two lists equal). */
export const CARD_LAYOUTS = ["signal", "instrument", "ledger"] as const;
/** The token file's presets, any with any layout (render-cards' PRESETS; the same test keeps them equal). */
export const CARD_PRESETS = [
  "signal",
  "instrument",
  "ledger",
  "monochrome",
  "high-contrast",
  "matrix",
  "synthwave",
  "sunrise",
  "deep-sea",
  "forest",
  "bubblegum",
  "ember",
] as const;
/** Light, dark, or following the reader's color scheme. */
export const CARD_MODES = ["auto", "light", "dark"] as const;
/**
 * Where a card's language colors come from: each language's own (GitHub's, or its logo's), or the preset's chart
 * colors (render-cards' LANGUAGE_COLOR_SOURCES; the Action's profile-card test keeps the two lists equal).
 */
export const CARD_LANGUAGE_COLORS = ["language", "preset"] as const;
/**
 * The presets that take their own colors for languages unless tallied.yml sets languageColors (render-cards'
 * PRESET_COLORED; the Action's profile-card test keeps the two equal).
 */
export const CARD_PRESET_COLORED = ["monochrome", "high-contrast"] as const;
/**
 * What marks each language on a card: its logo, or a square in its color (render-cards' LANGUAGE_MARKS; the Action's
 * profile-card test keeps the two lists equal).
 */
export const CARD_LANGUAGE_MARKS = ["logo", "square"] as const;
/**
 * How a card draws the logos whose owners ask that they not be recolored: in their own colors (black or white on a
 * card that takes its preset's colors), or recolored like every other logo (render-cards' LANGUAGE_LOGO_RULES; the
 * Action's profile-card test keeps the two lists equal).
 */
export const CARD_LANGUAGE_LOGOS = ["respect", "recolor"] as const;
/** The cards Tallied draws, by the name cards.scoped uses for each. */
export const CARD_NAMES = [
  "profile",
  "languages",
  "activity",
  "rhythm",
  "pull-requests",
  "commit-style",
  "projects",
] as const;

/** The most extra cards cards.scoped may list. */
export const MAX_SCOPED_CARDS = 20;

/** The most languages cards.languageColorOverrides may name. */
export const MAX_LANGUAGE_COLOR_OVERRIDES = 100;

export const DEFAULTS = {
  countReposYouDontOwn: true,
  /** The time zone days are counted in until the config sets one. */
  timezone: "UTC",
  /** The hour of the day, in the config's time zone, a scheduled run publishes at or after: 06:00. */
  scheduleHour: 6,
  coAuthoredLines: "none",
  languagesTop: 5,
  languagesMinShare: 0.01,
  /** Off: no output says how many private repos there are. */
  showCount: false,
  /** Off: how long the user's PRs wait for someone else's first review, a collaborator's timing, isn't published. */
  firstReviewTimes: false,
  /** An anonymous row's own figures show everything (see AnonymousShow) unless the user says otherwise. */
  anonymousShow: "everything",
  /** With no groups listed, one group holds every source. */
  groupLabel: "All",
  cardLayout: "signal",
  cardPreset: "signal",
  cardMode: "auto",
  cardLanguageMarks: "logo",
  cardLanguageLogos: "respect",
} as const;

const Source = Type.Object(
  {
    label: SourceLabel,
    kind: Type.Literal("github", { description: "Where the activity comes from. Only GitHub for now." }),
    secret: SourceSecret,
  },
  { additionalProperties: false },
);

const RepoRef = Type.Union([RepoNodeId, PublicRepoName], {
  description: "A repo by node ID (required for private repos) or, for a public repo, as owner/name.",
});

const CardName = Type.Enum(CARD_NAMES, { description: `A card: ${CARD_NAMES.join(", ")}.` });

/** The schemas of the card and language settings, shared by tallied.yml and the look file (look-file.ts). */
export const CardLayout = Type.Enum(CARD_LAYOUTS, {
  description: `How the cards arrange their figures: ${CARD_LAYOUTS.join(", ")}. Default ${DEFAULTS.cardLayout}.`,
});
export const CardPreset = Type.Enum(CARD_PRESETS, {
  description: `The cards' colors and faces, any of the ${CARD_PRESETS.length} presets. Default ${DEFAULTS.cardPreset}.`,
});
export const CardMode = Type.Enum(CARD_MODES, {
  description: `light, dark, or auto to follow the reader's color scheme. Default ${DEFAULTS.cardMode}.`,
});
export const CardLanguageColors = Type.Enum(CARD_LANGUAGE_COLORS, {
  description: `language to draw each language in its own color (GitHub's, or its logo's), fitted to the card; preset for the preset's chart colors. Left out, ${CARD_PRESET_COLORED.join(" and ")} take preset, and every other preset takes language.`,
});
export const CardLanguageMarks = Type.Enum(CARD_LANGUAGE_MARKS, {
  description: `logo to mark each language with its logo where it has one; square for a square in its color. Default ${DEFAULTS.cardLanguageMarks}.`,
});
export const CardLanguageLogos = Type.Enum(CARD_LANGUAGE_LOGOS, {
  description: `respect to draw a logo whose owner asks that it not be recolored in its own colors, except on a card that takes the preset's colors, which draws it in black or white, against some owners' rules; recolor to tint every logo in its language's color, against some owners' rules. Either way, a logo whose licence forbids recoloring draws the three-dot mark wherever it would be recolored. Default ${DEFAULTS.cardLanguageLogos}.`,
});
export const ScheduleHour = Type.Integer({
  minimum: 0,
  maximum: 23,
  description: `The hour of the day, 0 to 23 in your timezone, from which a scheduled run publishes, once a day; a workflow that wakes every hour publishes at the first wake after it, within three hours of it. Default ${DEFAULTS.scheduleHour}.`,
});
/** The numbers languages.top and languages.minShare take, for the schema and for Settings' fields. */
export const LANGUAGES_TOP_RANGE = { min: 3, max: 8 } as const;
export const LANGUAGES_MIN_SHARE_RANGE = { min: 0, max: 0.2 } as const;
export const LanguagesTop = Type.Integer({
  minimum: LANGUAGES_TOP_RANGE.min,
  maximum: LANGUAGES_TOP_RANGE.max,
  description: `Languages shown before Other. Default ${DEFAULTS.languagesTop}.`,
});
export const LanguagesMinShare = Type.Number({
  minimum: LANGUAGES_MIN_SHARE_RANGE.min,
  maximum: LANGUAGES_MIN_SHARE_RANGE.max,
  description: `Languages below this share go to Other. Default ${DEFAULTS.languagesMinShare}.`,
});
/** The most groups tallied.yml may list, and Settings' Groups section adds. */
export const MAX_GROUPS = 20;
/** The most languages languages.hide may list. */
export const MAX_HIDDEN_LANGUAGES = 50;
export const LanguagesHide = Type.Array(Type.String({ minLength: 1, maxLength: 100 }), {
  maxItems: MAX_HIDDEN_LANGUAGES,
  description:
    "Languages the cards and the dashboard don't show by name, each by its Linguist name (a language in a Linguist group is named by its group, such as TypeScript for TSX). A hidden language's place among the top goes to the next, and its lines still count in every total and in Other; tallied.json keeps every language. Hiding or showing one waits for no approval.",
});
/** A trophy's id, as tallied.yml and the look file name it; core's list of ids is checked after the schema. */
export const TrophyId = Type.String({ pattern: "^[a-z]+(-[a-z]+)*$", maxLength: 40 });
/** A color as tallied.yml gives it, #rrggbb in either case. */
export const HexColor = Type.String({ pattern: "^#[0-9a-fA-F]{6}$" });
/** A color as the resolved config holds it, and the look file writes it: #rrggbb in lowercase. */
export const LowercaseHexColor = Type.String({ pattern: "^#[0-9a-f]{6}$" });

const ScopedCardSchema = Type.Union([
  Type.Object({ card: CardName, group: GroupLabel }, { additionalProperties: false }),
  Type.Object({ card: CardName, repo: RepoRef }, { additionalProperties: false }),
]);

const Group = Type.Object(
  {
    label: GroupLabel,
    sources: Type.Optional(
      Type.Array(SourceLabel, { maxItems: 99, description: "Sources whose repos, except forks, count here." }),
    ),
    repos: Type.Optional(
      Type.Array(RepoRef, {
        maxItems: 2000,
        description:
          "Single repos that count here, with your commits, PRs, reviews and issues in them (for a private repo outside every source owner that only a source after the first can see, only its commits and lines). Not forks.",
      }),
    ),
    countReposYouDontOwn: Type.Optional(
      Type.Boolean({ description: "This group's own countReposYouDontOwn; it needs at least one source." }),
    ),
  },
  { additionalProperties: false },
);

export const ConfigSchema = Type.Object(
  {
    schemaVersion: SchemaVersion,
    timezone: Type.Optional(TimeZone),
    schedule: Type.Optional(
      Type.Object(
        { hour: Type.Optional(ScheduleHour) },
        { additionalProperties: false, description: "When a scheduled run publishes." },
      ),
    ),
    sources: Type.Array(Source, { minItems: 1, maxItems: 99 }),
    groups: Type.Optional(Type.Array(Group, { minItems: 1, maxItems: MAX_GROUPS })),
    private: Type.Optional(
      Type.Object(
        {
          default: Type.Optional(Type.Enum(["totals"], { description: "Private repos appear only in totals." })),
          anonymousRows: Type.Optional(
            Type.Array(
              Type.Object(
                { id: RepoNodeId, number: AnonymousNumber, show: Type.Optional(AnonymousShow) },
                { additionalProperties: false },
              ),
              {
                maxItems: 500,
                description:
                  'Private repos shown as "Private project N": each by node ID, with its number N and, optionally, what its own row shows.',
              },
            ),
          ),
          retiredNumbers: Type.Optional(
            Type.Array(RetiredNumber, {
              maxItems: 500,
              description:
                "Numbers of anonymous rows that were removed. A number here is never used again, so a later row's figures can't be read as an earlier one's; a run that reads the last publish refuses a list that leaves out a number it retired.",
            }),
          ),
          anonymousShow: Type.Optional(
            Type.Enum(ANONYMOUS_SHOW_LEVELS, {
              description: `What anonymous rows show unless a row sets its own: counts, lines or everything. Default ${DEFAULTS.anonymousShow}.`,
            }),
          ),
          showCount: Type.Optional(
            Type.Boolean({
              description: `Publish how many private repos were counted. A count of 1 or 2 points at specific projects. Default ${DEFAULTS.showCount}.`,
            }),
          ),
        },
        { additionalProperties: false },
      ),
    ),
    named: Type.Optional(
      Type.Object(
        {
          repos: Type.Optional(Type.Array(RepoNodeId, { maxItems: 500, description: "Private repos shown by name." })),
          owners: Type.Optional(Type.Array(OwnerLogin, { maxItems: 100, description: "Owners shown by name." })),
        },
        { additionalProperties: false },
      ),
    ),
    firstReviewTimes: Type.Optional(
      Type.Boolean({
        description: `Publish how long your PRs wait for someone else's first review. That's a collaborator's timing, so it's off by default, and on it appears only in group rows and public repos' own rows, never in a private repo's own row. A group whose only active repo is private shows that repo's, so such a group waits for approval, even with a named or everything-level repo (unless it's your only active repo). Default ${DEFAULTS.firstReviewTimes}.`,
      }),
    ),
    countReposYouDontOwn: Type.Optional(
      Type.Boolean({
        description: `Count your work in repos no source owns: your PRs, reviews and issues there, and your commits where you have a merged PR (only merged work is in their history). Each group can set its own. Default ${DEFAULTS.countReposYouDontOwn}.`,
      }),
    ),
    coAuthoredLines: Type.Optional(
      Type.Enum(["none", "split", "full"], {
        description: `Lines from a commit someone else is also on (another author, or a Co-authored-by trailer that isn't a bot or empty): none, split equally between them, or full. Such commits still count as commits. Default ${DEFAULTS.coAuthoredLines}.`,
      }),
    ),
    exclude: Type.Optional(
      Type.Array(
        PlainText(
          200,
          "A glob of paths whose lines don't count. With a slash it matches from the repo's root (docs/**, or docs/ for a folder); without one it matches a file name anywhere (*.snap). A ** segment spans any number of folders, * and ? stay within one; case matters, and !, {} and [] have no special meaning.",
        ),
        { maxItems: 100 },
      ),
    ),
    languages: Type.Optional(
      Type.Object(
        {
          top: Type.Optional(LanguagesTop),
          minShare: Type.Optional(LanguagesMinShare),
          hide: Type.Optional(LanguagesHide),
        },
        { additionalProperties: false },
      ),
    ),
    cards: Type.Optional(
      Type.Object(
        {
          layout: Type.Optional(CardLayout),
          preset: Type.Optional(CardPreset),
          mode: Type.Optional(CardMode),
          languageColors: Type.Optional(CardLanguageColors),
          languageMarks: Type.Optional(CardLanguageMarks),
          languageLogos: Type.Optional(CardLanguageLogos),
          languageColorOverrides: Type.Optional(
            // Each name is checked against Linguist's names, and Other, by read-config's rules.
            Type.Record(Type.String(), HexColor, {
              maxProperties: MAX_LANGUAGE_COLOR_OVERRIDES,
              description:
                "A color (#rrggbb) for each language named, by its Linguist name or Other (a language in a Linguist group is named by its group, such as TypeScript for TSX), used in place of the one the card would pick, and its logo tinted in it (against some owners' rules; a logo whose licence forbids recoloring draws the three-dot mark instead); still fitted to reach 3:1 on the card. Leave a language out for its default color.",
            }),
          ),
          scoped: Type.Optional(
            Type.Array(ScopedCardSchema, {
              maxItems: MAX_SCOPED_CARDS,
              description:
                "Extra cards, each counting one group (by its label) or one repo: a public repo as owner/name, or a private one listed in named.repos by its node ID. A private repo with no name never gets a card. The usual cards stay as they are.",
            }),
          ),
          trophies: Type.Optional(
            Type.Array(TrophyId, {
              maxItems: SHOWN_TROPHIES,
              description: `Up to ${SHOWN_TROPHIES} trophies the profile card shows, by id (night-owl, full-tally and so on), in order, when earned. Left out, it shows the earned ones with the highest levels.`,
            }),
          ),
        },
        { additionalProperties: false },
      ),
    ),
  },
  {
    additionalProperties: false,
    title: "Tallied config",
    description: "tallied.yml: what Tallied collects, and which repos and owners it shows by name.",
  },
);

export type Config = Type.Static<typeof ConfigSchema>;
export type ConfigGroup = Type.Static<typeof Group>;
export type AnonymousShowLevel = Type.Static<typeof AnonymousShow>;
export interface AnonymousRow {
  readonly id: string;
  /** The N in "Private project N". */
  readonly number: number;
  readonly show: AnonymousShowLevel;
}

/** A config with every default filled in, so callers never guess them. */
export interface ResolvedConfig {
  readonly schemaVersion: string;
  /** Undefined means UTC. */
  readonly timezone: string | undefined;
  /** The hour, in the time zone, a scheduled run publishes at or after. */
  readonly scheduleHour: number;
  readonly sources: Config["sources"];
  readonly groups: readonly {
    readonly label: string;
    readonly sources: readonly string[];
    readonly repos: readonly string[];
    readonly countReposYouDontOwn: boolean;
  }[];
  readonly private: {
    readonly default: "totals";
    readonly anonymousRows: readonly AnonymousRow[];
    /** Removed rows' numbers, never used again. */
    readonly retiredNumbers: readonly number[];
    readonly showCount: boolean;
  };
  readonly named: { readonly repos: readonly string[]; readonly owners: readonly string[] };
  readonly firstReviewTimes: boolean;
  /**
   * Whether the run publishes the Split card, public against private. tallied.yml has no setting for it: it's always
   * on, and false only in a config narrowed until the Tallied repo's owner approves its first publish (widening.ts).
   */
  readonly splitCard: boolean;
  /**
   * Whether contributions elsewhere are on: the user's daily contributions in private repos no source reads, from
   * GitHub's contribution calendar. No setting, like splitCard: on, and false only in a config narrowed until the
   * Tallied repo's owner approves them. On or not, a run where a source reads a private repo leaves them out
   * (source-github's collect.ts).
   */
  readonly contributionsElsewhere: boolean;
  readonly countReposYouDontOwn: boolean;
  readonly coAuthoredLines: NonNullable<Config["coAuthoredLines"]>;
  readonly exclude: readonly string[];
  readonly languages: { readonly top: number; readonly minShare: number; readonly hide: readonly string[] };
  readonly cards: {
    readonly layout: (typeof CARD_LAYOUTS)[number];
    readonly preset: (typeof CARD_PRESETS)[number];
    readonly mode: (typeof CARD_MODES)[number];
    /** Undefined when tallied.yml leaves it out: render-cards then picks by preset. */
    readonly languageColors: (typeof CARD_LANGUAGE_COLORS)[number] | undefined;
    readonly languageMarks: (typeof CARD_LANGUAGE_MARKS)[number];
    readonly languageLogos: (typeof CARD_LANGUAGE_LOGOS)[number];
    /** The colors tallied.yml picks, by language name, each color in lowercase hex; empty when it picks none. */
    readonly languageColorOverrides: Readonly<Record<string, string>>;
    readonly trophies: readonly string[];
    /** The extra cards tallied.yml lists, each for one group or one repo; empty when it lists none. */
    readonly scoped: readonly ScopedCard[];
  };
}

/** An extra card for one group, by its label, or one repo, as tallied.yml names it (owner/name or a node ID). */
export type ScopedCard = Type.Static<typeof ScopedCardSchema>;

/** The groups tallied.yml lists, or, when it lists none, one group holding every source. */
function groupsOf(config: Pick<Config, "groups" | "sources">): NonNullable<Config["groups"]> {
  return config.groups ?? [{ label: DEFAULTS.groupLabel, sources: config.sources.map((s) => s.label) }];
}

/** The groups' labels, as groupsOf gives the groups. */
export function groupLabels(config: Pick<Config, "groups" | "sources">): string[] {
  return groupsOf(config).map((group) => group.label);
}

export function resolveConfig(config: Config): ResolvedConfig {
  const countReposYouDontOwn = config.countReposYouDontOwn ?? DEFAULTS.countReposYouDontOwn;
  const groups = groupsOf(config);
  return {
    schemaVersion: config.schemaVersion,
    timezone: config.timezone,
    scheduleHour: config.schedule?.hour ?? DEFAULTS.scheduleHour,
    sources: config.sources,
    groups: groups.map((group) => ({
      label: group.label,
      sources: group.sources ?? [],
      repos: group.repos ?? [],
      countReposYouDontOwn: group.countReposYouDontOwn ?? countReposYouDontOwn,
    })),
    private: {
      default: "totals",
      anonymousRows: (config.private?.anonymousRows ?? []).map((row) => ({
        id: row.id,
        number: row.number,
        show: row.show ?? config.private?.anonymousShow ?? DEFAULTS.anonymousShow,
      })),
      retiredNumbers: config.private?.retiredNumbers ?? [],
      showCount: config.private?.showCount ?? DEFAULTS.showCount,
    },
    named: { repos: config.named?.repos ?? [], owners: config.named?.owners ?? [] },
    firstReviewTimes: config.firstReviewTimes ?? DEFAULTS.firstReviewTimes,
    splitCard: true,
    contributionsElsewhere: true,
    countReposYouDontOwn,
    coAuthoredLines: config.coAuthoredLines ?? DEFAULTS.coAuthoredLines,
    exclude: config.exclude ?? [],
    languages: {
      top: config.languages?.top ?? DEFAULTS.languagesTop,
      minShare: config.languages?.minShare ?? DEFAULTS.languagesMinShare,
      hide: config.languages?.hide ?? [],
    },
    cards: {
      layout: config.cards?.layout ?? DEFAULTS.cardLayout,
      preset: config.cards?.preset ?? DEFAULTS.cardPreset,
      mode: config.cards?.mode ?? DEFAULTS.cardMode,
      languageColors: config.cards?.languageColors,
      languageMarks: config.cards?.languageMarks ?? DEFAULTS.cardLanguageMarks,
      languageLogos: config.cards?.languageLogos ?? DEFAULTS.cardLanguageLogos,
      languageColorOverrides: Object.fromEntries(
        Object.entries(config.cards?.languageColorOverrides ?? {}).map(([name, color]) => [name, color.toLowerCase()]),
      ),
      trophies: config.cards?.trophies ?? [],
      scoped: config.cards?.scoped ?? [],
    },
  };
}
