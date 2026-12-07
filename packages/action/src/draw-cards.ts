// The cards a run publishes, drawn from the data file it just made: the seven cards over all groups, each extra card
// cards.scoped lists, and the Split card, each at both widths, in the look tallied.yml sets (cards.layout, cards.preset,
// cards.mode and the language settings), the Split card only once the Tallied repo's owner has approved its first
// publish. They go to cards/ beside tallied.json:
//
// - cards/<card>.svg (wide, 830 px) and cards/<card>-narrow.svg (410 px), <card> as cards.scoped names it, and
//   cards/split.svg and cards/split-narrow.svg;
// - cards/<card>-<n>.svg and cards/<card>-<n>-narrow.svg for the nth entry in cards.scoped, counted from 1, so no
//   group label or repo name goes into a path; a repeat of an earlier entry, the same repo given another way, isn't
//   drawn again;
// - cards/trophies/<id>.svg: every trophy's tile, earned or not, drawn at the level the data file earns (a trophy a
//   setting withholds at level 0), at the narrow width tiles are drawn at, for the dashboard's Trophies tab; not in the
//   snippet;
// - cards/README.md: the snippet to paste into a README, every wide card as an <img> with its alt text, which the job
//   summary shows too. Each <img> has dir="auto", since its alt text may hold names in a right-to-left script;
// - cards/look.json: the card settings the cards were drawn with and the profile card's login (core's look-file.ts),
//   so the dashboard's Card studio can draw the same cards, and other looks, in the browser. Never cards.scoped.
//
// Nothing here checks what it draws: read-run.ts runs the leak test and the card check on every card, as on the data
// file. A card the renderer itself refuses, or a scoped card that names nothing in the data file, is a problem that
// stops the run, named by its path or its place in the config, never by a value.

import {
  activityFigures,
  CARD_NAMES,
  type CardScope,
  commitStyleFigures,
  type DataFile,
  LOOK_FILE_PATH,
  languagesFigures,
  lookFile,
  lookFileText,
  type OutputFile,
  profileFigures,
  projectsFigures,
  pullRequestsFigures,
  type ResolvedConfig,
  resolveCardScope,
  rhythmFigures,
  splitFigures,
  TROPHY_GUIDE,
  trophies,
} from "@tallied/core";
import {
  activityCard,
  type CardLook,
  CardRefusedError,
  type CardSpec,
  type CardViolation,
  type CardWidth,
  commitStyleCard,
  escapeAttribute,
  languagesCard,
  profileCard,
  projectsCard,
  pullRequestsCard,
  type RemoteSource,
  renderCard,
  rhythmCard,
  splitCard,
  trophyTile,
} from "@tallied/render-cards";
import { trophyTileFigures } from "@tallied/render-cards/trophy-figures";
import { errorKind } from "./error-kind.ts";

/** Where cards go, in out-dir and on the Pages site. */
export const CARDS_DIR = "cards";
/** The snippet's file, beside the cards. */
export const SNIPPET_PATH = `${CARDS_DIR}/README.md`;
/** Where the trophy tiles go: cards/trophies/<id>.svg. */
export const TROPHIES_DIR = `${CARDS_DIR}/trophies`;

type CardName = (typeof CARD_NAMES)[number];

export interface DrawInput {
  readonly dataFile: DataFile;
  /** The config the run published with. */
  readonly config: ResolvedConfig;
  /** The config's path as the workflow gave it, for problem messages. */
  readonly configName: string;
  /** The account that owns the Tallied repo: the profile card's login. */
  readonly login: string;
  /** The data-file key of a collected repo, by node ID, for a scoped card that names its repo that way. */
  readonly keyOfId: (id: string) => string | undefined;
  /** The Pages site's address, ending in "/": the snippet's images load from it. */
  readonly site: string;
  /** The folder of the fonts render-cards keeps. */
  readonly fontsDir: URL;
  /** Where fonts for other scripts come from; without one, a character no kept font covers is drawn in a fallback. */
  readonly remote?: RemoteSource | undefined;
}

export interface DrawnCards {
  /** Every card at both widths, then each trophy tile, then the snippet, then the look file. */
  readonly files: readonly OutputFile[];
  /** The snippet, as cards/README.md holds it. */
  readonly snippet: string;
  /** Each card's embedded fonts, by its path, for the card check the run makes again before upload. */
  readonly fonts: ReadonlyMap<string, readonly string[]>;
  /** The places in cards.scoped of entries not drawn because they repeat an earlier one, such as "/cards/scoped/2". */
  readonly repeats: readonly string[];
  readonly problems: readonly string[];
}

/** One card to draw: where it goes and how to make it at a width. */
interface Planned {
  readonly path: string;
  readonly spec: (width: CardWidth) => CardSpec;
}

export async function drawCards(input: DrawInput): Promise<DrawnCards> {
  const { config } = input;
  const look = (width: CardWidth): CardLook => ({
    layout: config.cards.layout,
    preset: config.cards.preset,
    mode: config.cards.mode,
    width,
    languageMarks: config.cards.languageMarks,
    languageLogos: config.cards.languageLogos,
    ...(config.cards.languageColors === undefined ? {} : { languageColors: config.cards.languageColors }),
  });
  const problems: string[] = [];
  const planned: Planned[] = CARD_NAMES.map((card) => ({
    path: `${CARDS_DIR}/${card}`,
    spec: (width) => cardSpec(card, input, undefined, look(width)),
  }));
  // The same card for the same group or repo is drawn once, under its first place in the list: a repo given once as
  // owner/name and once by node ID resolves to the same key, which the config's own check can't see.
  const seen = new Set<string>();
  const repeats: string[] = [];
  config.cards.scoped.forEach((entry, i) => {
    const resolved = resolveCardScope(input.dataFile, entry, input.keyOfId);
    if (!resolved.ok) {
      problems.push(`${input.configName} /cards/scoped/${i}: ${resolved.message}`);
      return;
    }
    const { scope } = resolved;
    const key = `${entry.card}\0${"group" in scope ? `group:${scope.group}` : `repo:${scope.repo}`}`;
    if (seen.has(key)) {
      repeats.push(`/cards/scoped/${i}`);
      return;
    }
    seen.add(key);
    planned.push({
      path: `${CARDS_DIR}/${entry.card}-${i + 1}`,
      spec: (width) => cardSpec(entry.card, input, scope, look(width)),
    });
  });
  // The Split card only once its first publish is approved (widening.ts): until then the published config has it off.
  if (config.splitCard) {
    planned.push({
      path: `${CARDS_DIR}/split`,
      spec: (width) => splitCard(splitFigures(input.dataFile), look(width)),
    });
  }

  const files: OutputFile[] = [];
  const fonts = new Map<string, readonly string[]>();
  const images: string[] = [];
  for (const card of planned) {
    for (const width of ["wide", "narrow"] as const) {
      const path = `${card.path}${width === "wide" ? "" : "-narrow"}.svg`;
      try {
        const drawn = await renderCard(card.spec(width), input.fontsDir, input.remote);
        files.push({ path, text: drawn.svg });
        fonts.set(path, drawn.embeddedFonts);
        if (width === "wide") {
          images.push(
            `<img src="${escapeAttribute(input.site + path)}" alt="${escapeAttribute(drawn.alt)}" dir="auto">`,
          );
        }
      } catch (error) {
        problems.push(...drawProblems(path, error));
      }
    }
  }
  for (const trophy of trophies(input.dataFile)) {
    const guide = TROPHY_GUIDE.find((g) => g.id === trophy.id);
    const path = `${TROPHIES_DIR}/${trophy.id}.svg`;
    if (guide === undefined) {
      problems.push(`${path}: core has no guide for this trophy.`);
      continue;
    }
    try {
      const drawn = await renderCard(
        trophyTile(trophyTileFigures(guide, trophy.level), look("narrow")),
        input.fontsDir,
        input.remote,
      );
      files.push({ path, text: drawn.svg });
      fonts.set(path, drawn.embeddedFonts);
    } catch (error) {
      problems.push(...drawProblems(path, error));
    }
  }
  const snippet = snippetOf(images);
  files.push({ path: SNIPPET_PATH, text: snippet });
  files.push({ path: LOOK_FILE_PATH, text: lookFileText(lookFile(config, input.login)) });
  return { files, snippet, fonts, repeats, problems };
}

function cardSpec(card: CardName, input: DrawInput, scope: CardScope | undefined, look: CardLook): CardSpec {
  const file = input.dataFile;
  switch (card) {
    case "profile":
      return profileCard(profileFigures(file, input.config, input.login, scope), look);
    case "languages":
      return languagesCard(languagesFigures(file, input.config, scope), look);
    case "activity":
      return activityCard(activityFigures(file, scope), look);
    case "rhythm":
      return rhythmCard(rhythmFigures(file, scope), look);
    case "pull-requests":
      return pullRequestsCard(pullRequestsFigures(file, scope), look);
    case "commit-style":
      return commitStyleCard(commitStyleFigures(file, scope), look);
    case "projects":
      return projectsCard(projectsFigures(file, scope), look);
  }
}

/** The README snippet: one <img> per wide card, each with its alt text, already escaped for HTML. */
function snippetOf(images: readonly string[]): string {
  return [
    "<!-- Tallied's cards: paste the ones you want into your README. Each is drawn on every run; the narrow version of",
    "     each is beside it, with -narrow before .svg. -->",
    ...images,
    "",
  ].join("\n");
}

/** How a run reports a card-check violation: the rule and where, never the text. */
export function cardViolationProblem(path: string, violation: CardViolation): string {
  return `Card check: ${violation.rule} in ${path}:${violation.line}`;
}

/**
 * Why a card wasn't drawn, by its path. A card the renderer refused names the card check's rules and lines; any other
 * failure names only the error's class, since its message, which this run didn't write, could hold anything.
 */
function drawProblems(path: string, error: unknown): string[] {
  if (error instanceof CardRefusedError) {
    return error.check.violations.map((v) => cardViolationProblem(path, v));
  }
  const kind = errorKind(error);
  return [`Drawing ${path} failed${kind}`];
}
