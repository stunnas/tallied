/** @jsxImportSource @tallied/render-cards */
// The Pull requests card: what happened to the user's pull requests in the past year, how fast they merged, and the
// reviews the user gave, in the layout its look names.
// - Signal, as its approved design draws it: PRs merged as the hero number, of those opened, then a bar of merged and
//   closed with its legend, four figures, and a meta line under a rule. Wide, the hero sits left of the bar, the legend
//   and the four figures in a row, as drawn, their labels breaking onto a second line where they don't fit.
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
import { outlineRect, segmentedBar } from "./shared/bar.tsx";
import {
  header,
  headerTexts,
  lineHeight,
  META_BREAK,
  meta,
  rows,
  spacer,
  stack,
  type TitlePart,
  WORDMARKS,
  wordSplits,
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
  /** Each outcome's legend entry, with the outcome it stands for. */
  readonly legend: readonly { readonly text: string; readonly outcome: (typeof OUTCOMES)[number] }[];
  readonly meta: string;
}

/** A range as its upper end: "< 4 h", "< 24 h", "< 3 d"; "30 d+" for the last, with no end; "—" for none. */
export function upTo(range: HourRange | undefined): string {
  if (range === undefined) return "—";
  const days = (hours: number) => `${Math.round(hours / 24)} d`;
  if (range.toHours === undefined) return `${days(range.fromHours)}+`;
  return range.toHours <= 24 ? `< ${range.toHours} h` : `< ${days(range.toHours)}`;
}

/** A range as the alt text says it, so a screen reader reads words: "under 24 hours", "30 days or more", "none". */
export function spokenUpTo(range: HourRange | undefined): string {
  if (range === undefined) return "none";
  const days = (hours: number) => plural(Math.round(hours / 24), "day", "days");
  if (range.toHours === undefined) return `${days(range.fromHours)} or more`;
  return `under ${range.toHours <= 24 ? plural(range.toHours, "hour", "hours") : days(range.toHours)}`;
}

const perReview = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** The fourth figure's label: the first-review wait where published, else the user's own review response. */
const waitLabel = (figures: PullRequestsFigures) =>
  figures.waitTime.kind === "firstReview" ? "Median first review" : "Median review response";

function textsOf(figures: PullRequestsFigures): Texts {
  const wait = waitLabel(figures);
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
    legend: [
      { text: `Merged ${count(figures.merged)}`, outcome: OUTCOMES[0] },
      { text: `Closed ${count(figures.closed)}`, outcome: OUTCOMES[1] },
    ],
    meta: `Across ${reposText(figures.repos)}`,
  };
}

function description(figures: PullRequestsFigures): string {
  const wait = waitLabel(figures).toLowerCase();
  return `Pull requests, past year: ${count(figures.merged)} merged of ${count(figures.opened)} opened, ${count(figures.closed)} closed without merging; median time to merge ${spokenUpTo(figures.mergeTime)}. ${plural(figures.reviews, "review", "reviews")} given, ${perReview(figures.commentsPerReview)} ${figures.commentsPerReview === 1 ? "comment" : "comments"} per review, ${wait} ${spokenUpTo(figures.waitTime.range)}. Across ${reposText(figures.repos, ", ")}.`;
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
      ...t.legend.map(({ text }) => ({ style: "label-mono" as const, text })),
      ...wordSplits(t.meta, META_BREAK).map((text) => ({ style: "caption" as const, text })),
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

/**
 * Each outcome's paint: merged filled in the accent, closed outlined in the muted text color, so the two differ by shape
 * as well as color, which matters where a preset's accent and muted text are close (High contrast).
 */
const OUTCOMES = [
  { paint: "accent", outline: false },
  { paint: "text-muted", outline: true },
] as const;

/** Merged and closed as one bar, each segment its share; with neither, an empty bar (shared/bar.tsx). */
function outcomeBar(figures: PullRequestsFigures, w: number): Layout {
  const total = figures.merged + figures.closed;
  const share = (n: number) => (total === 0 ? 0 : n / total);
  return segmentedBar(
    [
      { share: share(figures.merged), ...OUTCOMES[0] },
      { share: share(figures.closed), ...OUTCOMES[1] },
    ],
    w,
    "outcome-bar",
  );
}

/** A legend swatch, filled or outlined as its outcome is in the bar. */
function swatchOf(outcome: (typeof OUTCOMES)[number], y: number, size: number): Child {
  if (!outcome.outline) return <rect class={`fill-${outcome.paint}`} y={y} width={size} height={size} />;
  return outlineRect(outcome.paint, 0, y, size, size);
}

/** The bar's legend: a swatch in each outcome's paint and its count, wrapping when it doesn't fit. */
function legend(ctx: LayoutContext, t: Texts, w: number): Layout {
  const swatch = SPACE[3];
  const height = lineHeight("label-mono");
  const items: { width: number; tree: Child }[] = t.legend.map(({ text, outcome }) => {
    const fitted = ctx.fit("label-mono", text, w - swatch - SPACE[2]);
    return {
      width: swatch + SPACE[2] + fitted.width,
      tree: (
        <>
          {swatchOf(outcome, (height - swatch) / 2, swatch)}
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
        meta(ctx, t.meta, w, { breaks: true }),
      ],
      SPACE[4],
    );
  }
  const right = w - SIGNAL_BESIDE_X;
  const beside = stack(
    [outcomes(ctx, figures, t, right), figureGrid(ctx, t.figures, right, t.figures.length, 2)],
    SPACE[4],
  );
  return stack(
    [
      top,
      besideHero(signalHero(ctx, t.hero, t.heroCaption, SIGNAL_WIDE_HERO), beside),
      meta(ctx, t.meta, w, { breaks: true }),
    ],
    SPACE[4],
  );
}

function instrument(ctx: LayoutContext, figures: PullRequestsFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  // Six figures sit three to a row wide, two even rows, where Instrument's four columns would leave two alone.
  const columns = look.width === "wide" ? 3 : INSTRUMENT.columns.narrow.grid;
  return stack(
    [
      header(ctx, t.title, w, WORDMARKS.instrument),
      figureGrid(ctx, t.allFigures, w, columns),
      outcomes(ctx, figures, t, w),
      meta(ctx, t.meta, w, { breaks: true }),
    ],
    INSTRUMENT.gap,
  );
}

function ledger(ctx: LayoutContext, figures: PullRequestsFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  return stack(
    [
      ledgerHeading(ctx, t.title, w),
      ledgerFigures(ctx, t.allFigures, w, look.width),
      spacer(SPACE[4]),
      outcomes(ctx, figures, t, w),
      spacer(SPACE[3]),
      meta(ctx, t.meta, w, { ruled: false, breaks: true }),
    ],
    0,
  );
}
