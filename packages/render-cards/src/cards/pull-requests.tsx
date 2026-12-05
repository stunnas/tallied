/** @jsxImportSource @tallied/render-cards */
// The Pull requests card: what happened to the user's pull requests in the past year, how fast they merged, and the
// reviews the user gave, in the layout its look names.
// - Signal, as its approved design draws it: PRs merged as the hero number, of those opened, then a bar of merged and
//   closed with its legend, four figures, and a meta line under a rule. Wide, the hero sits left of the bar, the legend
//   and the four figures, two by two so their labels fit.
// - Instrument, derived from the profile card's: a grid of six figures, then the bar and its legend, and the meta line.
// - Ledger, derived from the profile card's: ruled rows for the six figures (wide, in two columns of three), then the bar
//   and its legend, and the meta line.
//
// PR times are kept only by range (core's prs/pr-flow.ts), so a median time shows as the upper end of the range holding
// the middle one ("< 24 h"), or "30 d+" for the last, with no end. How many PRs are still open can't be told from a
// year's counts, so the bar shows merged and closed only. The fourth figure is the median wait for someone else's first
// review where tallied.yml publishes those (firstReviewTimes), and otherwise the user's own median response to a
// review request.
//
// It takes figures, not the data file: what each counts is core's job (core's cards/pull-requests.ts, whose
// PullRequestsFigures this mirrors; the Action's cards test keeps the two in step).

import { baseline, Line } from "../card/components.tsx";
import type { CardText } from "../card/fonts.ts";
import type { CardLook, CardSpec, Layout, LayoutContext } from "../card/render.tsx";
import { SPACE } from "../card/theme.ts";
import type { Child } from "../jsx/render.ts";
import {
  header,
  headerTexts,
  lineHeight,
  meta,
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
  ledgerFigureRows,
  ledgerFigureTexts,
  ledgerHalf,
  ledgerHeading,
  ledgerSideBySide,
  SIGNAL_BESIDE_X,
  SIGNAL_WIDE_HERO,
  signalHero,
  signalHeroTexts,
} from "./shared/layouts.tsx";
import { count, plural, reposText } from "./shared/words.ts";

/** A time range in hours, from `fromHours` up to `toHours`, undefined for the last range, with no end. */
export interface HourRange {
  readonly fromHours: number;
  readonly toHours: number | undefined;
}

export interface PullRequestsFigures {
  readonly opened: number;
  readonly merged: number;
  /** Closed without merging. */
  readonly closed: number;
  /** The range holding the middle merged PR's time to merge; undefined with none merged. */
  readonly mergeTime: HourRange | undefined;
  readonly reviews: number;
  readonly commentsPerReview: number;
  /** The median wait: for someone else's first review where published, else the user's response to a review request. */
  readonly waitTime: { readonly kind: "firstReview" | "response"; readonly range: HourRange | undefined };
  readonly repos: { readonly public: number; readonly private?: number };
}

interface Texts {
  readonly title: readonly TitlePart[];
  readonly hero: string;
  readonly heroCaption: string;
  /** Signal's four figures. */
  readonly figures: readonly LabelledFigure[];
  /** Instrument's and Ledger's six. */
  readonly allFigures: readonly LabelledFigure[];
  readonly legend: readonly string[];
  readonly meta: string;
}

/** A range as its upper end: "< 4 h", "< 24 h", "< 3 d"; "30 d+" for the last, with no end; "—" for none. */
export function upTo(range: HourRange | undefined): string {
  if (range === undefined) return "—";
  const days = (hours: number) => `${Math.round(hours / 24)} d`;
  if (range.toHours === undefined) return `${days(range.fromHours)}+`;
  return range.toHours <= 24 ? `< ${range.toHours} h` : `< ${days(range.toHours)}`;
}

const perReview = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function textsOf(figures: PullRequestsFigures): Texts {
  const wait = figures.waitTime.kind === "firstReview" ? "Median first review" : "Median review response";
  const figuresOf: LabelledFigure[] = [
    { label: "Median time to merge", value: upTo(figures.mergeTime) },
    { label: "Reviews given", value: count(figures.reviews) },
    { label: "Comments per review", value: perReview(figures.commentsPerReview) },
    { label: wait, value: upTo(figures.waitTime.range) },
  ];
  return {
    title: [{ text: "Pull requests · past year" }],
    hero: count(figures.merged),
    heroCaption: `${figures.merged === 1 ? "pull request" : "pull requests"} merged · of ${count(figures.opened)} opened`,
    figures: figuresOf,
    allFigures: [
      { label: "Pull requests merged", value: count(figures.merged) },
      { label: "Pull requests opened", value: count(figures.opened) },
      ...figuresOf,
    ],
    legend: [`Merged ${count(figures.merged)}`, `Closed ${count(figures.closed)}`],
    meta: `Across ${reposText(figures.repos)}`,
  };
}

function description(figures: PullRequestsFigures): string {
  const wait = figures.waitTime.kind === "firstReview" ? "median first review" : "median review response";
  return `Pull requests, past year: ${count(figures.merged)} merged of ${count(figures.opened)} opened, ${count(figures.closed)} closed without merging; median time to merge ${upTo(figures.mergeTime)}. ${plural(figures.reviews, "review", "reviews")} given, ${perReview(figures.commentsPerReview)} comments per review, ${wait} ${upTo(figures.waitTime.range)}. Across ${reposText(figures.repos)}.`;
}

export function pullRequestsCard(figures: PullRequestsFigures, look: CardLook): CardSpec {
  if (!Object.hasOwn(LAYOUTS, look.layout)) throw new Error(`"${look.layout}" isn't a card layout`);
  const layout = LAYOUTS[look.layout];
  const t = textsOf(figures);
  return {
    look,
    title: "Tallied pull requests card",
    description: description(figures),
    texts: [
      ...layout.texts(t),
      ...t.legend.map((text) => ({ style: "label-mono" as const, text })),
      { style: "caption", text: t.meta },
    ],
    layout: (ctx) => layout.draw(ctx, figures, t, look),
  };
}

interface PullRequestsLayout {
  texts(t: Texts): CardText[];
  draw(ctx: LayoutContext, figures: PullRequestsFigures, t: Texts, look: CardLook): Layout;
}

const LAYOUTS: Readonly<Record<CardLook["layout"], PullRequestsLayout>> = {
  signal: {
    texts: (t) => [
      ...headerTexts(t.title, WORDMARKS.signal),
      ...signalHeroTexts(t.hero, t.heroCaption),
      ...figureGridTexts(t.figures),
    ],
    draw: signal,
  },
  instrument: {
    texts: (t) => [...headerTexts(t.title, WORDMARKS.instrument), ...figureGridTexts(t.allFigures)],
    draw: instrument,
  },
  ledger: {
    texts: (t) => [...headerTexts(t.title, WORDMARKS.ledger), ...ledgerFigureTexts(t.allFigures)],
    draw: ledger,
  },
};

const BAR = { height: SPACE[3], gap: SPACE[1] };
/** Each outcome's paint: merged in the accent, closed in the muted text color. */
const OUTCOMES = ["accent", "text-muted"] as const;

/** Merged and closed as one bar, each segment its share; with neither, an empty bar. */
function outcomeBar(figures: PullRequestsFigures, w: number): Layout {
  const total = figures.merged + figures.closed;
  if (total === 0) {
    return {
      height: BAR.height,
      tree: <rect class="fill-border-subtle" width={w} height={BAR.height} rx={BAR.height / 2} />,
    };
  }
  const parts = [figures.merged, figures.closed].map((n, i) => ({ n, paint: OUTCOMES[i] })).filter((p) => p.n > 0);
  const room = w - BAR.gap * (parts.length - 1);
  let x = 0;
  const segments = parts.map((part) => {
    const sw = (room * part.n) / total;
    const segment = <rect class={`fill-${part.paint}`} x={x} width={sw} height={BAR.height} />;
    x += sw + BAR.gap;
    return segment;
  });
  return {
    height: BAR.height,
    tree: (
      <g clip-path="url(#outcome-bar)">
        <clipPath id="outcome-bar">
          <rect width={w} height={BAR.height} rx={BAR.height / 2} />
        </clipPath>
        {segments}
      </g>
    ),
  };
}

/** The bar's legend: a swatch in each outcome's paint and its count, wrapping when it doesn't fit. */
function legend(ctx: LayoutContext, t: Texts, w: number): Layout {
  const swatch = SPACE[3];
  const height = lineHeight("label-mono");
  const items: { width: number; tree: Child }[] = t.legend.map((text, i) => {
    const fitted = ctx.fit("label-mono", text, w - swatch - SPACE[2]);
    return {
      width: swatch + SPACE[2] + fitted.width,
      tree: (
        <>
          <rect class={`fill-${OUTCOMES[i]}`} y={(height - swatch) / 2} width={swatch} height={swatch} rx={SPACE[1]} />
          <Line style="label-mono" fitted={fitted} x={swatch + SPACE[2]} y={baseline("label-mono")} />
        </>
      ),
    };
  });
  const laid = rows(
    items.map((item) => item.width),
    w,
    height,
    SPACE[4],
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

function outcomes(ctx: LayoutContext, figures: PullRequestsFigures, t: Texts, w: number): Layout {
  return stack([outcomeBar(figures, w), legend(ctx, t, w)], SPACE[3]);
}

function signal(ctx: LayoutContext, figures: PullRequestsFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const top = header(ctx, t.title, w, WORDMARKS.signal);
  if (look.width === "narrow") {
    return stack(
      [
        top,
        signalHero(ctx, t.hero, t.heroCaption, w),
        outcomes(ctx, figures, t, w),
        figureGrid(ctx, t.figures, w, 2),
        meta(ctx, t.meta, w),
      ],
      SPACE[4],
    );
  }
  const right = w - SIGNAL_BESIDE_X;
  const beside = stack([outcomes(ctx, figures, t, right), figureGrid(ctx, t.figures, right, 2)], SPACE[4]);
  return stack(
    [top, besideHero(signalHero(ctx, t.hero, t.heroCaption, SIGNAL_WIDE_HERO), beside), meta(ctx, t.meta, w)],
    SPACE[4],
  );
}

function instrument(ctx: LayoutContext, figures: PullRequestsFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const columns = look.width === "wide" ? 3 : INSTRUMENT.columns.narrow.grid;
  return stack(
    [
      header(ctx, t.title, w, WORDMARKS.instrument),
      figureGrid(ctx, t.allFigures, w, columns),
      outcomes(ctx, figures, t, w),
      meta(ctx, t.meta, w),
    ],
    INSTRUMENT.gap,
  );
}

function ledger(ctx: LayoutContext, figures: PullRequestsFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const half = ledgerHalf(w);
  const split = Math.ceil(t.allFigures.length / 2);
  const rowsOfFigures =
    look.width === "wide"
      ? ledgerSideBySide(
          ledgerFigureRows(ctx, t.allFigures.slice(0, split), half),
          ledgerFigureRows(ctx, t.allFigures.slice(split), half),
          w,
        )
      : ledgerFigureRows(ctx, t.allFigures, w);
  return stack(
    [
      ledgerHeading(ctx, t.title, w),
      rowsOfFigures,
      spacer(SPACE[4]),
      outcomes(ctx, figures, t, w),
      spacer(SPACE[3]),
      meta(ctx, t.meta, w, false),
    ],
    0,
  );
}
