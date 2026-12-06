/** @jsxImportSource @tallied/render-cards */
// One trophy on its own, after the approved trophy set: its icon in a `play` outline with its level tally under it (one
// stroke per level, the fifth striking the four before it; earned strokes in `play`, the rest in the subtle border; a
// trophy not yet earned has its badge in the subtle border too), then its lines (LINES says which, and why every tile
// draws the same ones). A header names the card it belongs to. It's drawn the same in every layout but for the
// header's wordmark, and at the narrow width.
//
// It takes figures, not the data file: what each trophy is and how it's earned is core's job (core's TROPHY_GUIDE), and
// the caller writes the levels line.

import { baseline, Line } from "../card/components.tsx";
import type { CardLook, CardSpec, Layout, LayoutContext } from "../card/render.tsx";
import { RADIUS, SPACE } from "../card/theme.ts";
import type { Child } from "../jsx/render.ts";
import { header, headerTexts, lineHeight, stack, WORDMARKS } from "./shared/blocks.tsx";
import { trophyBadge } from "./shared/trophy-badge.tsx";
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
  /** Its levels as written, such as "5 · 10 · 25 · 50 · 100"; undefined for a trophy without levels. */
  readonly levels?: string;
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

/** The tile's third line: its levels, or "One level" for a trophy without them. */
function detailText(f: TrophyTileFigures): string {
  return f.levels === undefined ? "One level" : `Levels ${f.levels}`;
}

/** A levels line read aloud: "5, 10, 25, 50 and 100" for "5 · 10 · 25 · 50 · 100". */
function spoken(levels: string): string {
  const parts = levels.split(" · ");
  return parts.length < 2 ? levels : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

function description(f: TrophyTileFigures): string {
  const parts = [
    `${f.name}, a trophy on the ${f.card} card: ${f.detail ?? f.about}`,
    ...(f.from === undefined ? [] : [`from ${f.from}`]),
    // Listed with commas, as a screen reader reads "·" as a word or not at all.
    ...(f.levels === undefined ? ["one level"] : [`levels ${spoken(f.levels)}`]),
  ];
  const earned =
    f.maxLevel === 1 ? (f.level >= 1 ? "Earned." : "Not yet earned.") : `Drawn at level ${f.level} of ${f.maxLevel}.`;
  return `${parts.join("; ")}. ${earned}`;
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
      { style: "label-mono", text: detailText(figures) },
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
  const texts: Record<(typeof LINES)[number], string> = { title: f.name, body: f.about, "label-mono": detailText(f) };
  const lines = LINES.map((style) => ({ style, fitted: ctx.fit(style, texts[style], w), muted: style !== "title" }));
  let y = 0;
  const drawn = lines.map((line) => {
    const top = y;
    y += lineHeight(line.style) + TILE.lines;
    return (
      <Line
        style={line.style}
        fitted={line.fitted}
        x={textX}
        y={baseline(line.style, top)}
        {...(line.muted ? { color: "text.muted" as const } : {})}
      />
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
