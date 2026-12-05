/** @jsxImportSource @tallied/render-cards */
// The Activity card: the past year as a tally, each week's active days drawn as strokes, five struck through as a gate,
// with the streaks and active days, in the layout its look names.
// - Signal, as its approved design draws it: the current streak as the hero number and the longest under it, the
//   tally in rows of weeks, a key, and a meta line under a rule. Wide, the hero sits left of three figures (active
//   days, weeks active, longest streak), and the tally takes two rows.
// - Instrument, derived from the profile card's: a grid of four figures, then the tally and the key.
// - Ledger, derived from the profile card's: ruled rows for the four figures, then the tally under a "WEEKS" label.
//
// Each row of the tally is labelled with the month its first week starts in, since the past year rarely starts in
// January. The current week is drawn in `play`; a week with no activity is a small dot. The meta line names the time
// zone days count in, or UTC while tallied.yml sets none.
//
// It takes figures, not the data file: what each counts is core's job (core's cards/activity.ts, whose ActivityFigures
// this mirrors; the Action's cards test keeps the two in step).

import { baseline, Line } from "../card/components.tsx";
import type { CardText } from "../card/fonts.ts";
import type { CardLook, CardSpec, Layout, LayoutContext } from "../card/render.tsx";
import { CARD, SPACE } from "../card/theme.ts";
import type { Child } from "../jsx/render.ts";
import {
  header,
  headerTexts,
  lineHeight,
  meta,
  spacer,
  stack,
  type TitlePart,
  WORDMARKS,
  rows as wrap,
} from "./shared/blocks.tsx";
import {
  figureGrid,
  figureGridTexts,
  type LabelledFigure,
  ledgerFigureRows,
  ledgerFigureTexts,
  ledgerHeading,
  ledgerSection,
} from "./shared/layouts.tsx";
import { plural } from "./shared/words.ts";

export interface ActivityFigures {
  /** The current streak, in days. */
  readonly streak: number;
  /** The longest streak in the year, in days. */
  readonly longest: number;
  readonly activeDays: number;
  /** Every week the year touches, oldest first, each with its Monday and its active days in the year; the last is now. */
  readonly weeks: readonly { readonly monday: string; readonly activeDays: number }[];
  /** The IANA zone days count in, or undefined while tallied.yml sets none (UTC). */
  readonly timezone: string | undefined;
}

interface Texts {
  readonly title: readonly TitlePart[];
  readonly hero: string;
  readonly heroCaption: string;
  /** Signal's three figures, wide. */
  readonly wideFigures: readonly LabelledFigure[];
  /** Instrument's and Ledger's four figures. */
  readonly figures: readonly LabelledFigure[];
  readonly key: string;
  readonly keyNow: string;
  readonly meta: string;
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const WEEKS = "WEEKS";
/** Rows of the tally, by width. */
const TALLY_ROWS = { narrow: 4, wide: 2 } as const;

const days = (n: number) => plural(n, "day", "days");

function textsOf(figures: ActivityFigures): Texts {
  const active = figures.weeks.filter((week) => week.activeDays > 0).length;
  const weeks = `${active} of ${figures.weeks.length}`;
  return {
    title: [{ text: "Activity · past year" }],
    hero: days(figures.streak),
    heroCaption: `current streak · longest ${days(figures.longest)}`,
    wideFigures: [
      { label: "Active days", value: String(figures.activeDays) },
      { label: "Weeks active", value: weeks },
      { label: "Longest streak", value: days(figures.longest) },
    ],
    figures: [
      { label: "Current streak", value: days(figures.streak) },
      { label: "Longest streak", value: days(figures.longest) },
      { label: "Active days", value: String(figures.activeDays) },
      { label: "Weeks active", value: weeks },
    ],
    key: "Each mark is a day with activity; five make a gate",
    keyNow: "This week",
    meta: `${plural(figures.activeDays, "active day", "active days")} · days in ${figures.timezone ?? "UTC"}`,
  };
}

function description(figures: ActivityFigures): string {
  const active = figures.weeks.filter((week) => week.activeDays > 0).length;
  const zone = figures.timezone === undefined ? "UTC (no time zone set)" : figures.timezone;
  return `Activity, past year: current streak ${days(figures.streak)}, longest ${days(figures.longest)}; ${plural(figures.activeDays, "active day", "active days")}, in ${active} of ${figures.weeks.length} weeks. Each week is drawn as a tally of its active days. Days count in ${zone}.`;
}

/** The row labels: the month each row's first week starts in. */
function rowLabels(figures: ActivityFigures, rowCount: number): string[] {
  const perRow = Math.ceil(figures.weeks.length / rowCount);
  return Array.from({ length: rowCount }, (_, i) => figures.weeks[i * perRow]?.monday)
    .filter((monday): monday is string => monday !== undefined)
    .map((monday) => MONTHS[Number(monday.slice(5, 7)) - 1] ?? "");
}

export function activityCard(figures: ActivityFigures, look: CardLook): CardSpec {
  if (!Object.hasOwn(LAYOUTS, look.layout)) throw new Error(`"${look.layout}" isn't a card layout`);
  const layout = LAYOUTS[look.layout];
  const t = textsOf(figures);
  const labels = rowLabels(figures, TALLY_ROWS[look.width]);
  return {
    look,
    title: "Tallied activity card",
    description: description(figures),
    texts: [
      ...layout.texts(t, look),
      ...labels.map((text) => ({ style: "label-mono" as const, text })),
      { style: "caption", text: t.key },
      { style: "caption", text: t.keyNow },
      { style: "caption", text: t.meta },
    ],
    layout: (ctx) => layout.draw(ctx, figures, t, look),
  };
}

interface ActivityLayout {
  texts(t: Texts, look: CardLook): CardText[];
  draw(ctx: LayoutContext, figures: ActivityFigures, t: Texts, look: CardLook): Layout;
}

const LAYOUTS: Readonly<Record<CardLook["layout"], ActivityLayout>> = {
  signal: {
    texts: (t) => [
      ...headerTexts(t.title, WORDMARKS.signal),
      { style: "hero-figure", text: t.hero },
      { style: "caption", text: t.heroCaption },
      ...figureGridTexts(t.wideFigures),
    ],
    draw: signal,
  },
  instrument: {
    texts: (t) => [...headerTexts(t.title, WORDMARKS.instrument), ...figureGridTexts(t.figures)],
    draw: instrument,
  },
  ledger: {
    texts: (t) => [
      ...headerTexts(t.title, WORDMARKS.ledger),
      ...ledgerFigureTexts(t.figures),
      { style: "label-mono", text: WEEKS },
    ],
    draw: ledger,
  },
};

/** The wide Signal card's hero column, as the profile card's. */
const WIDE_HERO = 260;

function signal(ctx: LayoutContext, figures: ActivityFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const top = header(ctx, t.title, w, WORDMARKS.signal);
  const rest = [tally(ctx, figures, w, look), key(ctx, t, w), meta(ctx, t.meta, w)];
  if (look.width === "narrow") return stack([top, hero(ctx, t, w), ...rest], SPACE[4]);
  const columnX = WIDE_HERO + SPACE[6];
  const left = hero(ctx, t, WIDE_HERO);
  const right = figureGrid(ctx, t.wideFigures, w - columnX, 3);
  const height = Math.max(left.height, right.height);
  const middle: Layout = {
    height,
    tree: (
      <>
        <g transform={`translate(0 ${(height - left.height) / 2})`}>{left.tree}</g>
        <g transform={`translate(${columnX} ${(height - right.height) / 2})`}>{right.tree}</g>
      </>
    ),
  };
  return stack([top, middle, ...rest], SPACE[4]);
}

function hero(ctx: LayoutContext, t: Texts, w: number): Layout {
  const captionTop = lineHeight("hero-figure") + SPACE[2];
  return {
    height: captionTop + lineHeight("caption"),
    tree: (
      <>
        <Line style="hero-figure" fitted={ctx.fit("hero-figure", t.hero, w)} y={baseline("hero-figure")} />
        <Line
          style="caption"
          fitted={ctx.fit("caption", t.heroCaption, w)}
          y={baseline("caption", captionTop)}
          color="text.muted"
        />
      </>
    ),
  };
}

function instrument(ctx: LayoutContext, figures: ActivityFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  return stack(
    [
      header(ctx, t.title, w, WORDMARKS.instrument),
      figureGrid(ctx, t.figures, w, look.width === "wide" ? 4 : 2),
      tally(ctx, figures, w, look),
      key(ctx, t, w),
      meta(ctx, t.meta, w),
    ],
    SPACE[5],
  );
}

function ledger(ctx: LayoutContext, figures: ActivityFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  return stack(
    [
      ledgerHeading(ctx, t.title, w),
      ledgerFigureRows(ctx, t.figures, w),
      ledgerSection(ctx, WEEKS, w),
      tally(ctx, figures, w, look),
      spacer(SPACE[3]),
      key(ctx, t, w),
      spacer(SPACE[3]),
      meta(ctx, t.meta, w, false),
    ],
    0,
  );
}

/** A week's glyph, as drawn: 26 by 30, strokes 4 px apart, the gate from (1, 22) to (17, 8). */
const GLYPH = { width: 26, height: 30, top: 4, bottom: 26, strokes: [3, 7, 11, 15, 20, 24], stroke: 2 };
const TALLY = { label: SPACE[7], padY: SPACE[1], between: SPACE[2] };

/**
 * The year's weeks in rows, oldest first, each row labelled with the month its first week starts in and ruled under.
 * A week's glyph scales down when its column, less a small gap, is narrower than the glyph, never up.
 */
function tally(ctx: LayoutContext, figures: ActivityFigures, w: number, look: CardLook): Layout {
  const rowCount = TALLY_ROWS[look.width];
  const perRow = Math.ceil(figures.weeks.length / rowCount);
  const column = (w - TALLY.label) / perRow;
  const scale = Math.min(1, (column - TALLY.between) / GLYPH.width);
  const band = GLYPH.height * scale;
  const rowHeight = TALLY.padY * 2 + band + CARD.borderWidth;
  const labels = rowLabels(figures, rowCount);
  const last = figures.weeks.length - 1;
  const trees = labels.map((label, r) => (
    <g transform={`translate(0 ${r * rowHeight})`}>
      <Line
        style="label-mono"
        fitted={ctx.fit("label-mono", label, TALLY.label)}
        y={baseline("label-mono", TALLY.padY + (band - lineHeight("label-mono")) / 2)}
        color="text.muted"
      />
      {figures.weeks.slice(r * perRow, (r + 1) * perRow).map((week, c) => (
        <g
          transform={`translate(${TALLY.label + c * column + (column - GLYPH.width * scale) / 2} ${TALLY.padY}) scale(${scale})`}
        >
          {glyph(week.activeDays, r * perRow + c === last)}
        </g>
      ))}
      <rect class="fill-border-subtle" y={rowHeight - CARD.borderWidth} width={w} height={CARD.borderWidth} />
    </g>
  ));
  return { height: labels.length * rowHeight, tree: <>{trees}</> };
}

/** A week with `days` active days (0 to 7) as tally strokes, the fifth striking the first four; none is a dot. */
function glyph(days: number, now: boolean): Child {
  if (days <= 0) return <circle class="fill-border-subtle" cx={GLYPH.width / 2} cy={GLYPH.height / 2} r={1.5} />;
  const n = Math.min(days, 7);
  // Four uprights, then the gate across them as the fifth, then uprights again past it.
  const strokes = GLYPH.strokes.slice(0, n > 4 ? n - 1 : n);
  return (
    <g class={now ? "stroke-play" : "stroke-accent"} stroke-width={GLYPH.stroke} stroke-linecap="round">
      {strokes.map((x) => (
        <line x1={x} y1={GLYPH.top} x2={x} y2={GLYPH.bottom} />
      ))}
      {n >= 5 ? <line x1={1} y1={22} x2={17} y2={8} /> : null}
    </g>
  );
}

/** The key: what a mark means, and a short `play` stroke beside "This week", wrapping when both don't fit. */
function key(ctx: LayoutContext, t: Texts, w: number): Layout {
  const swatch = SPACE[3];
  const what = ctx.fit("caption", t.key, w);
  const now = ctx.fit("caption", t.keyNow, w - swatch - SPACE[2]);
  const nowWidth = swatch + SPACE[2] + now.width;
  const height = lineHeight("caption");
  const laid = wrap([what.width, nowWidth], w, height, SPACE[4]);
  const y = baseline("caption");
  const at = laid.at[1] ?? { x: 0, y: 0 };
  return {
    height: laid.height,
    tree: (
      <>
        <Line style="caption" fitted={what} y={y} color="text.muted" />
        <g transform={`translate(${at.x} ${at.y})`}>
          <line
            class="stroke-play"
            x1={swatch / 2}
            y1={height / 2 - swatch / 2}
            x2={swatch / 2}
            y2={height / 2 + swatch / 2}
            stroke-width={GLYPH.stroke}
            stroke-linecap="round"
          />
          <Line style="caption" fitted={now} x={swatch + SPACE[2]} y={y} color="text.muted" />
        </g>
      </>
    ),
  };
}
