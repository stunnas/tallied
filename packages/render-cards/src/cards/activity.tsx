/** @jsxImportSource @tallied/render-cards */
// The Activity card: the past year as a tally, each week's active days drawn as strokes, five struck through as a gate,
// with the streaks and active days, in the layout its look names.
// - Signal, as its approved design draws it: the current streak as the hero number and the longest under it, the
//   tally in rows of weeks, a key, and a meta line under a rule. Wide, the hero sits left of three figures (active
//   days, weeks active, longest streak), and the tally takes two rows.
// - Instrument, derived from the profile card's: a grid of four figures, then the tally, the key and the meta line.
// - Ledger, derived from the profile card's: ruled rows for the four figures (wide, in two columns of two), then the
//   tally under a "WEEKS" label, the key and the meta line.
//
// Each row of the tally is labelled with the month its first week starts in, since the past year rarely starts in
// January. The current week is underlined in `play`, and its strokes are drawn in it, so it stands out by shape where
// a preset's `play` and `accent` match; a week with no activity, this one included, is a small dot. Days active only
// elsewhere (in private repos no source reads) are a week's last strokes, dashed, so they differ by shape in any preset, with a key entry. The meta line names the time zone days count in,
// or UTC while tallied.yml sets none.
//
// It takes figures, not the data file: what each counts is core's job (core's cards/activity.ts, whose ActivityFigures
// this mirrors; the Action's cards test keeps the two in step).

import { baseline, Line } from "../card/components.tsx";
import type { CardText } from "../card/fonts.ts";
import type { CardLook, CardSpec, Layout, LayoutContext } from "../card/render.tsx";
import { CARD, RADIUS, SPACE } from "../card/theme.ts";
import type { Child } from "../jsx/render.ts";
import {
  header,
  headerTexts,
  lineHeight,
  meta,
  metaTexts,
  rows,
  spacer,
  stack,
  type TitlePart,
  WORDMARKS,
} from "./shared/blocks.tsx";
import {
  besideHero,
  figureGrid,
  figureGridTexts,
  INSTRUMENT,
  type LabelledFigure,
  ledgerFigures,
  ledgerFigureTexts,
  ledgerHeading,
  ledgerSection,
  SIGNAL_BESIDE_X,
  SIGNAL_WIDE_HERO,
  signalHero,
  signalHeroTexts,
} from "./shared/layouts.tsx";
import { type ScopeLabel, scopedTitle, spokenLead, svgTitle, withScope } from "./shared/scope.ts";
import { plural } from "./shared/words.ts";

export interface ActivityFigures {
  /** The current streak, in days. */
  readonly streak: number;
  /** The longest streak in the year, in days. */
  readonly longest: number;
  readonly activeDays: number;
  /** Every week the year touches, oldest first, each with its Monday and its active days in the year; the last is now. */
  readonly weeks: readonly { readonly monday: string; readonly activeDays: number; readonly elsewhereDays: number }[];
  /** The IANA zone days count in, or undefined while tallied.yml sets none (UTC). */
  readonly timezone: string | undefined;
  /** The group or repo the card counts (core's cards/scope.ts), or undefined for all groups together. */
  readonly scope?: ScopeLabel | undefined;
}

interface Texts {
  readonly title: readonly TitlePart[];
  readonly hero: string;
  readonly heroCaption: string;
  /** Signal's three figures, wide. */
  readonly wideFigures: readonly LabelledFigure[];
  /** Instrument's and Ledger's four figures. */
  readonly figures: readonly LabelledFigure[];
  /** Each row's label, by width. */
  readonly labels: Readonly<Record<CardLook["width"], readonly string[]>>;
  /** `elsewhere` only when some week has a day active only elsewhere. */
  readonly key: { readonly marks: string; readonly none: string; readonly now: string; readonly elsewhere?: string };
  readonly meta: string;
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const WEEKS = "WEEKS";
/** Rows of the tally, by width: enough that each week's column is at least a glyph wide, so glyphs draw full size. */
const TALLY_ROWS = { narrow: 5, wide: 2 } as const;

const days = (n: number) => plural(n, "day", "days");
const activeWeeks = (figures: ActivityFigures) => figures.weeks.filter((week) => week.activeDays > 0).length;
const elsewhereDays = (figures: ActivityFigures) => figures.weeks.reduce((sum, week) => sum + week.elsewhereDays, 0);

/** How many weeks each of the tally's `rowCount` rows holds. */
const weeksPerRow = (figures: ActivityFigures, rowCount: number) => Math.ceil(figures.weeks.length / rowCount);

/** The row labels: the month each row's first week starts in. */
function rowLabels(figures: ActivityFigures, rowCount: number): string[] {
  const perRow = weeksPerRow(figures, rowCount);
  return Array.from({ length: rowCount }, (_, i) => figures.weeks[i * perRow]?.monday)
    .filter((monday): monday is string => monday !== undefined)
    .map((monday) => MONTHS[Number(monday.slice(5, 7)) - 1] ?? "");
}

function textsOf(figures: ActivityFigures): Texts {
  const weeks = `${activeWeeks(figures)} of ${figures.weeks.length}`;
  return {
    title: scopedTitle("Activity", figures.scope),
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
    labels: { narrow: rowLabels(figures, TALLY_ROWS.narrow), wide: rowLabels(figures, TALLY_ROWS.wide) },
    key: {
      marks: "Each mark is a day with activity; five make a gate",
      none: "No activity",
      now: "This week",
      ...(elsewhereDays(figures) > 0 ? { elsewhere: "Only in private repos no source reads" } : {}),
    },
    meta: withScope(
      `${plural(figures.activeDays, "active day", "active days")} · days in ${figures.timezone ?? "UTC"}`,
      figures.scope,
    ),
  };
}

function description(figures: ActivityFigures): string {
  const zone = figures.timezone === undefined ? "UTC (no time zone set)" : figures.timezone;
  const now = figures.weeks.at(-1)?.activeDays ?? 0;
  const only = elsewhereDays(figures);
  const elsewhere =
    only === 0
      ? ""
      : ` ${plural(only, "of them was", "of them were").replace(/^1 of them was/, "One of them was")} active only in private repos no source reads, drawn dashed (GitHub counts those by UTC day).`;
  return `${spokenLead("Activity", figures.scope)}: current streak ${days(figures.streak)}, longest ${days(figures.longest)}; ${plural(figures.activeDays, "active day", "active days")}, in ${activeWeeks(figures)} of ${figures.weeks.length} weeks.${elsewhere} This week so far: ${plural(now, "active day", "active days")}. Each week is drawn as a tally of its active days, a week with none as a dot. Days count in ${zone}.`;
}

export function activityCard(figures: ActivityFigures, look: CardLook): CardSpec {
  if (!Object.hasOwn(LAYOUTS, look.layout)) throw new Error(`"${look.layout}" isn't a card layout`);
  const layout = LAYOUTS[look.layout];
  const t = textsOf(figures);
  return {
    look,
    title: svgTitle("activity", figures.scope),
    description: description(figures),
    texts: [
      ...layout.texts(t),
      ...t.labels[look.width].map((text) => ({ style: "label-mono" as const, text })),
      ...Object.values(t.key).flatMap((text) => (text === undefined ? [] : [{ style: "caption" as const, text }])),
      ...metaTexts(t.meta),
    ],
    layout: (ctx) => layout.draw(ctx, figures, t, look),
  };
}

interface ActivityLayout {
  texts(t: Texts): CardText[];
  draw(ctx: LayoutContext, figures: ActivityFigures, t: Texts, look: CardLook): Layout;
}

const LAYOUTS: Readonly<Record<CardLook["layout"], ActivityLayout>> = {
  signal: {
    texts: (t) => [
      ...headerTexts(t.title, WORDMARKS.signal),
      ...signalHeroTexts(t.hero, t.heroCaption),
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

function signal(ctx: LayoutContext, figures: ActivityFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const top = header(ctx, t.title, w, WORDMARKS.signal);
  const rest = [tally(ctx, figures, t, w, look), key(ctx, t, w), meta(ctx, t.meta, w)];
  if (look.width === "narrow") return stack([top, signalHero(ctx, t.hero, t.heroCaption, w), ...rest], SPACE[4]);
  const middle = besideHero(
    signalHero(ctx, t.hero, t.heroCaption, SIGNAL_WIDE_HERO),
    figureGrid(ctx, t.wideFigures, w - SIGNAL_BESIDE_X, t.wideFigures.length),
  );
  return stack([top, middle, ...rest], SPACE[4]);
}

function instrument(ctx: LayoutContext, figures: ActivityFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  return stack(
    [
      header(ctx, t.title, w, WORDMARKS.instrument),
      figureGrid(ctx, t.figures, w, INSTRUMENT.columns[look.width].grid),
      tally(ctx, figures, t, w, look),
      key(ctx, t, w),
      meta(ctx, t.meta, w),
    ],
    INSTRUMENT.gap,
  );
}

function ledger(ctx: LayoutContext, figures: ActivityFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  return stack(
    [
      ledgerHeading(ctx, t.title, w),
      ledgerFigures(ctx, t.figures, w, look.width),
      ledgerSection(ctx, WEEKS, w),
      tally(ctx, figures, t, w, look),
      spacer(SPACE[3]),
      key(ctx, t, w),
      spacer(SPACE[3]),
      meta(ctx, t.meta, w, { ruled: false }),
    ],
    0,
  );
}

/** The dash pattern of a day active only elsewhere: short dashes, round-capped, in the glyph's units in the tally and in px in the key's swatch. */
const DASH = "1 4.5";

/**
 * A week's glyph, as drawn, in its own 26 by 30 box: uprights 4 px apart, a wider gap after the fourth for the gate,
 * which runs from (1, 22) to (17, 8). These are icon coordinates, not layout spacing.
 */
const GLYPH = {
  width: 26,
  height: 30,
  top: 4,
  bottom: 26,
  uprights: [3, 7, 11, 15, 20, 24],
  gate: { x1: 1, y1: 22, x2: 17, y2: 8 },
};
/** The strokes' width and the idle dot's radius, in the glyph's box. */
const STROKE = 2;
const DOT = 2;
/** The current week's underline: a bar space.1 tall, round-ended. */
const UNDERLINE = SPACE[1];
const TALLY = { label: SPACE[7], padY: SPACE[1], underGap: SPACE[1] };

/**
 * The year's weeks in rows, oldest first, each row labelled with the month its first week starts in and ruled under.
 * Each glyph is placed on a whole pixel and drawn full size, so its 2 px strokes stay crisp; it would scale down
 * only if a column were narrower than a glyph, which TALLY_ROWS avoids for a year's 53 weeks. The current week is
 * underlined, in the space under the glyphs.
 */
function tally(ctx: LayoutContext, figures: ActivityFigures, t: Texts, w: number, look: CardLook): Layout {
  const labels = t.labels[look.width];
  const perRow = weeksPerRow(figures, TALLY_ROWS[look.width]);
  const column = (w - TALLY.label) / perRow;
  const scale = Math.min(1, column / GLYPH.width);
  const band = GLYPH.height * scale;
  const underline = TALLY.underGap + UNDERLINE;
  const rowHeight = TALLY.padY * 2 + band + underline + CARD.borderWidth;
  const last = figures.weeks.length - 1;
  const glyphWidth = GLYPH.width * scale;
  const trees = labels.map((label, r) => (
    <g transform={`translate(0 ${r * rowHeight})`}>
      <Line
        style="label-mono"
        fitted={ctx.fit("label-mono", label, TALLY.label)}
        y={baseline("label-mono", TALLY.padY + (band - lineHeight("label-mono")) / 2)}
        color="text.muted"
      />
      {figures.weeks.slice(r * perRow, (r + 1) * perRow).map((week, c) => {
        const x = Math.round(TALLY.label + c * column + (column - glyphWidth) / 2);
        const now = r * perRow + c === last;
        return (
          <>
            <g transform={`translate(${x} ${TALLY.padY}) scale(${scale})`}>
              {glyph(week.activeDays, week.elsewhereDays, now)}
            </g>
            {now ? (
              <rect
                class="fill-play"
                x={x}
                y={TALLY.padY + band + TALLY.underGap}
                width={glyphWidth}
                height={UNDERLINE}
                rx={RADIUS.full}
              />
            ) : null}
          </>
        );
      })}
      <rect class="fill-border-subtle" y={rowHeight - CARD.borderWidth} width={w} height={CARD.borderWidth} />
    </g>
  ));
  return { height: labels.length * rowHeight, tree: <>{trees}</> };
}

/**
 * A week with `activeDays` (0 to 7) as tally strokes, the fifth the gate across the first four; none is a dot. The last
 * `elsewhereDays` of them, days active only elsewhere, are drawn dashed, after the days the run read.
 */
function glyph(activeDays: number, elsewhereDays: number, now: boolean): Child {
  if (activeDays <= 0) {
    return <circle class="fill-text-muted" cx={GLYPH.width / 2} cy={GLYPH.height / 2} r={DOT} />;
  }
  const n = Math.min(activeDays, 7);
  const read = n - Math.min(Math.max(elsewhereDays, 0), n);
  // Days 1 to 4 are uprights, day 5 the gate across them, days 6 and 7 uprights again past it.
  const strokes = Array.from({ length: n }, (_, i) => {
    const day = i + 1;
    const shape =
      day === 5
        ? GLYPH.gate
        : {
            x1: GLYPH.uprights[day > 5 ? day - 2 : day - 1] ?? 0,
            y1: GLYPH.top,
            x2: GLYPH.uprights[day > 5 ? day - 2 : day - 1] ?? 0,
            y2: GLYPH.bottom,
          };
    return { shape, read: day <= read };
  });
  // A day active only elsewhere is drawn dashed, in the week's own color.
  return (
    <g class={now ? "stroke-play" : "stroke-accent"} stroke-width={STROKE} stroke-linecap="round">
      {strokes.map(({ shape, read: isRead }) =>
        isRead ? <line {...shape} /> : <line stroke-dasharray={DASH} {...shape} />,
      )}
    </g>
  );
}

/** The key: what a mark means, the idle dot, and the current week's underline, each wrapping when it doesn't fit. */
function key(ctx: LayoutContext, t: Texts, w: number): Layout {
  const swatch = SPACE[3];
  const height = lineHeight("caption");
  const y = baseline("caption");
  const marks = ctx.fit("caption", t.key.marks, w);
  const none = ctx.fit("caption", t.key.none, w - swatch - SPACE[2]);
  const now = ctx.fit("caption", t.key.now, w - swatch - SPACE[2]);
  const items: { width: number; tree: Child }[] = [
    { width: marks.width, tree: <Line style="caption" fitted={marks} y={y} color="text.muted" /> },
    {
      width: swatch + SPACE[2] + none.width,
      tree: (
        <>
          <circle class="fill-text-muted" cx={swatch / 2} cy={height / 2} r={DOT} />
          <Line style="caption" fitted={none} x={swatch + SPACE[2]} y={y} color="text.muted" />
        </>
      ),
    },
    {
      width: swatch + SPACE[2] + now.width,
      tree: (
        <>
          <rect class="fill-play" y={height - UNDERLINE * 2} width={swatch} height={UNDERLINE} rx={RADIUS.full} />
          <Line style="caption" fitted={now} x={swatch + SPACE[2]} y={y} color="text.muted" />
        </>
      ),
    },
  ];
  if (t.key.elsewhere !== undefined) {
    const elsewhere = ctx.fit("caption", t.key.elsewhere, w - swatch - SPACE[2]);
    items.push({
      width: swatch + SPACE[2] + elsewhere.width,
      tree: (
        <>
          <line
            class="stroke-accent"
            stroke-dasharray={DASH}
            x1={swatch / 2}
            y1={SPACE[1]}
            x2={swatch / 2}
            y2={height - SPACE[1]}
            stroke-width={STROKE}
            stroke-linecap="round"
          />
          <Line style="caption" fitted={elsewhere} x={swatch + SPACE[2]} y={y} color="text.muted" />
        </>
      ),
    });
  }
  const laid = rows(
    items.map((item) => item.width),
    w,
    height,
    SPACE[3],
  );
  return {
    height: laid.height,
    tree: (
      <>
        {items.map((item, i) => (
          <g transform={`translate(${laid.at[i]?.x ?? 0} ${laid.at[i]?.y ?? 0})`}>{item.tree}</g>
        ))}
      </>
    ),
  };
}
