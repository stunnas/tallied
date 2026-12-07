/** @jsxImportSource @tallied/render-cards */
// One trophy on its own, after the approved trophy set: its icon in a `play` outline with its level tally under it (one
// stroke per level, the fifth striking the four before it; earned strokes in `play`, the rest in the subtle border; a
// trophy not yet earned has its badge in the subtle border too), then its lines (LINES says which, and why every tile
// draws the same ones). In the levels line, the level reached is drawn in the full text color with a `play` mark under
// it, as the earned strokes are; nothing is marked before the first level or on a line cut to fit. A header names the card it belongs to. It's drawn the same in every layout but for the
// header's wordmark, and at the narrow width.
//
// It takes figures, not the data file: what each trophy is and how it's earned is core's job (core's TROPHY_GUIDE), and
// the caller writes the levels line.

import { baseline, Line, type LinePart } from "../card/components.tsx";
import type { CardLook, CardSpec, Layout, LayoutContext } from "../card/render.tsx";
import { CARD, RADIUS, SPACE, STYLES } from "../card/theme.ts";
import type { Child } from "../jsx/render.ts";
import type { Fitted } from "../text/measure.ts";
import { header, headerTexts, lineHeight, stack, WORDMARKS } from "./shared/blocks.tsx";
import { trophyBadge } from "./shared/trophy-badge.tsx";
import { LEVELS_SEPARATOR, spokenLevel, trophyAbout } from "./shared/trophy-figures.ts";
import { ICON_GRID } from "./trophy-icons.ts";

export interface TrophyTileFigures {
  readonly id: string;
  readonly name: string;
  /** The card it belongs to, as its title says it: "Rhythm". */
  readonly card: string;
  /** How it's earned, in a short line: drawn on the tile, so it must fit one line. */
  readonly about: string;
  /** How it's earned in full, for its alt text, when `about` shortens it; `about` is used without it. */
  readonly detail?: string;
  /** The least it reads from, such as "10 commits or more", said in its alt text; undefined for any amount. */
  readonly from?: string;
  /**
   * Its levels as written, such as "5 · 10 · 25 · 50 · 100": numbers separated by " · ", so the level reached is marked
   * by its place; undefined for a trophy without levels.
   */
  readonly levels?: string;
  /** The unit its levels are in, written once at the end of `levels` ("50 · 60 · 70 · 80 · 90%"); said with each in its alt. */
  readonly unit?: "%";
  /** How many levels are drawn as earned, 0 to `maxLevel`. */
  readonly level: number;
  /** 5 for a trophy with levels, 1 for one without (no tally). */
  readonly maxLevel: 1 | 5;
}

/** The badge is 44 px, as the approved trophy set draws it, its icon at the icons' own grid; the rest is the scale. */
const TILE = { box: 44, icon: ICON_GRID, gap: SPACE[4], tallyGap: SPACE[2], tally: { w: 22, h: 14 }, lines: SPACE[1] };

/** The five-level tally, `level` strokes earned: four uprights, then the fifth across them, drawn under them unearned. */
function tally(level: number): Child {
  const stroke = (earned: boolean) => (earned ? "stroke-play" : "stroke-border-subtle");
  const upright = (x: number, i: number) => (
    <line class={stroke(level > i)} x1={x} y1={2} x2={x} y2={12} stroke-width={2} stroke-linecap="round" />
  );
  const gate = (
    <line class={stroke(level >= 5)} x1={1} y1={10} x2={20} y2={4} stroke-width={2} stroke-linecap="round" />
  );
  const uprights = [3, 8, 13, 18].map(upright);
  return level >= 5 ? [...uprights, gate] : [gate, ...uprights];
}

/** What starts a trophy's levels line, before its levels. */
const LEVELS_PREFIX = "Levels ";

/** The tile's third line: its levels, or "One level" for a trophy without them. */
function levelsText(f: TrophyTileFigures): string {
  return f.levels === undefined ? "One level" : `${LEVELS_PREFIX}${f.levels}`;
}

/**
 * The levels line in three pieces, before the level reached, the level reached, and after it; undefined for a trophy
 * without levels or not yet earned. Fitted at the tile's layout, and declared with its texts so its fonts hold them.
 */
function reachedPieces(f: TrophyTileFigures): readonly [string, string, string] | undefined {
  if (f.levels === undefined || f.level === 0) return undefined;
  const numbers = f.levels.split(LEVELS_SEPARATOR);
  const i = Math.min(f.level, numbers.length) - 1;
  const before = `${LEVELS_PREFIX}${numbers.slice(0, i).join(LEVELS_SEPARATOR)}${i > 0 ? LEVELS_SEPARATOR : ""}`;
  const after = `${i < numbers.length - 1 ? LEVELS_SEPARATOR : ""}${numbers.slice(i + 1).join(LEVELS_SEPARATOR)}`;
  return [before, numbers[i] ?? "", after];
}

/** The pieces fitted, the reached one in the full text color, and where it starts and how wide it is in px. */
function reachedLevel(
  ctx: LayoutContext,
  f: TrophyTileFigures,
  maxWidth: number,
): { readonly parts: LinePart[]; readonly x: number; readonly width: number } | undefined {
  const pieces = reachedPieces(f);
  if (pieces === undefined) return undefined;
  // An empty piece (after the top level) is drawn as nothing, so it needs no fitting.
  const fit = (piece: string): Fitted =>
    piece === "" ? { text: "", cut: false, width: 0 } : ctx.fit("label-mono", piece, maxWidth);
  const [before, at, after] = pieces;
  const head = fit(before);
  const reached = fit(at);
  // A fitted width includes the spacing after its last character: the mark ends at the last digit.
  const spacing = STYLES["label-mono"].letterSpacing;
  return {
    parts: [{ fitted: head }, { fitted: reached, color: "text.default" }, { fitted: fit(after) }],
    x: head.width,
    width: reached.width - spacing,
  };
}

function description(f: TrophyTileFigures): string {
  // The level reached is named with its number, as the levels line marks it.
  const piece = reachedPieces(f)?.[1];
  const reached = piece === undefined ? undefined : spokenLevel(piece, f.unit);
  const earned =
    f.maxLevel === 1
      ? f.level >= 1
        ? "Earned."
        : "Not yet earned."
      : `Drawn at level ${f.level} of ${f.maxLevel}${reached === undefined ? "" : `: ${reached}`}.`;
  return `${trophyAbout(f)}. ${earned}`;
}

function title(f: TrophyTileFigures) {
  return [{ text: `${f.card} trophy` }];
}

export function trophyTile(figures: TrophyTileFigures, look: CardLook): CardSpec {
  if (!Object.hasOwn(WORDMARKS, look.layout)) throw new Error(`"${look.layout}" isn't a card layout`);
  if (!Number.isInteger(figures.level) || figures.level < 0 || figures.level > figures.maxLevel) {
    throw new Error("a trophy's level is a whole number from 0 to its levels");
  }
  const wordmark = WORDMARKS[look.layout];
  return {
    look,
    title: `Tallied trophy: ${figures.name}`,
    description: description(figures),
    texts: [
      ...headerTexts(title(figures), wordmark),
      { style: "title", text: figures.name },
      { style: "body", text: figures.about },
      { style: "label-mono", text: levelsText(figures) },
      ...(reachedPieces(figures) ?? [])
        .filter((text) => text !== "")
        .map((text) => ({ style: "label-mono" as const, text })),
    ],
    layout: (ctx) => stack([header(ctx, title(figures), ctx.width, wordmark), body(ctx, figures)], SPACE[5]),
  };
}

/**
 * Every tile draws the same three lines, so every tile is the same height and tiles side by side line up: its name,
 * how it's earned on one line (core keeps `about` short enough for the widest face; the tile test fails on a cut line),
 * and its levels, or "One level". The approved board drew no third line on a one-level trophy; it's added so every
 * tile matches. Its minimum and the full wording are in its alt text and on its page, not drawn.
 */
const LINES = ["title", "body", "label-mono"] as const;

/** The body's height: the three lines, or the badge with its tally, whichever is taller. */
const TILE_BODY_HEIGHT = Math.max(
  LINES.reduce((h, style) => h + lineHeight(style), 0) + TILE.lines * (LINES.length - 1),
  TILE.box + TILE.tallyGap + TILE.tally.h,
);

/** Where the tile's text column starts, in px from the safe area's left: past the badge and its gap. */
export const TILE_TEXT_X = TILE.box + TILE.gap;

function body(ctx: LayoutContext, f: TrophyTileFigures): Layout {
  const textX = TILE_TEXT_X;
  const w = ctx.width - textX;
  const texts: Record<(typeof LINES)[number], string> = { title: f.name, body: f.about, "label-mono": levelsText(f) };
  const lines = LINES.map((style) => ({ style, fitted: ctx.fit(style, texts[style], w), muted: style !== "title" }));
  let y = 0;
  const drawn = lines.map((line) => {
    const top = y;
    y += lineHeight(line.style) + TILE.lines;
    const at = baseline(line.style, top);
    const reached = line.style === "label-mono" && !line.fitted.cut ? reachedLevel(ctx, f, w) : undefined;
    if (reached === undefined) {
      return (
        <Line
          style={line.style}
          fitted={line.fitted}
          x={textX}
          y={at}
          {...(line.muted ? { color: "text.muted" as const } : {})}
        />
      );
    }
    // The level reached: its number in the full text color, with a play-colored mark under it, as the tally's
    // earned strokes are. The mark is a graphic, so the play color's 3:1 is enough in every preset; the number keeps
    // the text color's contrast.
    const markY = at + SPACE[1] + CARD.ruleHeavy / 2;
    return (
      <>
        <Line style={line.style} fitted={reached.parts} x={textX} y={at} color="text.muted" />
        <line
          class="stroke-play"
          x1={textX + reached.x}
          y1={markY}
          x2={textX + reached.x + reached.width}
          y2={markY}
          stroke-width={CARD.ruleHeavy}
          stroke-linecap="round"
        />
      </>
    );
  });
  const badge = (
    <>
      {trophyBadge({ id: f.id, box: TILE.box, icon: TILE.icon, radius: RADIUS.lg, earned: f.level > 0 })}
      {f.maxLevel === 5 ? (
        <g fill="none" transform={`translate(${(TILE.box - TILE.tally.w) / 2} ${TILE.box + TILE.tallyGap})`}>
          {tally(f.level)}
        </g>
      ) : null}
    </>
  );
  // A one-level trophy has no tally, so its badge is shorter than the body: the body keeps every tile's height.
  return { height: TILE_BODY_HEIGHT, tree: [badge, ...drawn] };
}
