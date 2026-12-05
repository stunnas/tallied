/** @jsxImportSource @tallied/render-cards */
// The pieces that make a card look like its layout, beyond the header and meta line every layout draws:
// - Signal: the hero figure with its muted caption, and wide, the hero in a fixed-width column (SIGNAL_WIDE_HERO) with
//   a block beside it.
// - Instrument: a grid of labelled figures, each a muted caption over its value in large mono.
// - Ledger: the header over a heavy rule in the text color, section names in small capital mono, and ruled rows, each
//   a muted label (after its mark, when it has one) and its figure at the right end.
// Gaps come from the space scale; rule widths from the card's tokens.

import { baseline, Line } from "../../card/components.tsx";
import type { CardWidth, Layout, LayoutContext } from "../../card/render.tsx";
import { CARD, type CardMode, SPACE } from "../../card/theme.ts";
import type { Child } from "../../jsx/render.ts";
import { breakInTwo, header, lineHeight, stack, type TitlePart, WORDMARKS, wordSplits } from "./blocks.tsx";
import { type ColumnChart, columnChart } from "./columns.tsx";
import { LEGEND, mark, type ShownLanguage } from "./languages.tsx";

/** A figure as Instrument's grid and Ledger's rows show it: its label and its value. */
export interface LabelledFigure {
  readonly label: string;
  readonly value: string;
}

const GRID_GAP = SPACE[4];

/**
 * Instrument's figures, each a muted label over its value in large mono, in `columns` columns. With `labelLines` 2, a
 * label too long for its cell breaks at a space onto a second line (cut there only if it still doesn't fit), and every
 * cell keeps room for two.
 */
export function figureGrid(
  ctx: LayoutContext,
  figures: readonly LabelledFigure[],
  w: number,
  columns: number,
  labelLines: 1 | 2 = 1,
): Layout {
  const cell = (w - GRID_GAP * (columns - 1)) / columns;
  const valueTop = lineHeight("caption") * labelLines;
  const cellHeight = valueTop + lineHeight("figure-large");
  const rowCount = Math.ceil(figures.length / columns);
  const trees = figures.map((figure, i) => (
    <g
      transform={`translate(${(i % columns) * (cell + GRID_GAP)} ${Math.floor(i / columns) * (cellHeight + GRID_GAP)})`}
    >
      {(labelLines === 2
        ? breakInTwo(ctx, "caption", figure.label, cell, " ")
        : [ctx.fit("caption", figure.label, cell)]
      ).map((line, n) => (
        <Line style="caption" fitted={line} y={baseline("caption", n * lineHeight("caption"))} color="text.muted" />
      ))}
      <Line
        style="figure-large"
        fitted={ctx.fit("figure-large", figure.value, cell)}
        y={baseline("figure-large", valueTop)}
      />
    </g>
  ));
  return { height: rowCount * cellHeight + (rowCount - 1) * GRID_GAP, tree: <>{trees}</> };
}

/** The texts figureGrid() fits. */
export function figureGridTexts(figures: readonly LabelledFigure[]) {
  return figures.flatMap((f) => [
    // Each way a label can break onto two lines, so any of them can be fitted.
    ...wordSplits(f.label).map((text) => ({ style: "caption" as const, text })),
    { style: "figure-large" as const, text: f.value },
  ]);
}

const HEADER = { gap: SPACE[4], rule: CARD.ruleHeavy };
const ROW = { padY: SPACE[3], gap: SPACE[4], rule: CARD.borderWidth };
/** The band a row's text sits in: the taller of its label's and its figure's lines. */
const LEDGER_BAND = Math.max(lineHeight("body"), lineHeight("figure"));
/** A Ledger row's padding above and below its band, for a card's own ruled rows to match the figure rows. */
export const LEDGER_ROW = { padY: ROW.padY, band: LEDGER_BAND };
const SECTION = { above: SPACE[5] };

/** The space above a Ledger section name, for a column beside one to start level with it. */
export const LEDGER_SECTION_ABOVE = SECTION.above;

/** Ledger's header over its heavy rule. */
export function ledgerHeading(ctx: LayoutContext, title: readonly TitlePart[], w: number): Layout {
  const top = header(ctx, title, w, WORDMARKS.ledger);
  const ruleY = top.height + HEADER.gap;
  return {
    height: ruleY + HEADER.rule,
    tree: (
      <>
        {top.tree}
        <rect class="fill-text-default" y={ruleY} width={w} height={HEADER.rule} />
      </>
    ),
  };
}

/** A Ledger section's name in small capital mono, with space above it. */
export function ledgerSection(ctx: LayoutContext, name: string, w: number): Layout {
  return {
    height: SECTION.above + lineHeight("label-mono"),
    tree: (
      <Line
        style="label-mono"
        fitted={ctx.fit("label-mono", name, w)}
        y={baseline("label-mono", SECTION.above)}
        color="text.muted"
      />
    ),
  };
}

/**
 * One ruled Ledger row: a muted label (after its mark, when it has one) and its figure at the right end, each centred
 * in the row's band. The figure is fitted first, to half the row, and the label takes what's left.
 */
function ledgerRow(ctx: LayoutContext, w: number, label: string, value: string, before?: Child): Layout {
  const figure = ctx.fit("figure", value, w / 2);
  const indent = before === undefined ? 0 : LEGEND.mark + LEGEND.markGap;
  const text = ctx.fit("body", label, w - figure.width - ROW.gap - indent);
  const height = ROW.padY * 2 + LEDGER_BAND + ROW.rule;
  const inBand = (style: "body" | "figure") => baseline(style, ROW.padY + (LEDGER_BAND - lineHeight(style)) / 2);
  return {
    height,
    tree: (
      <>
        {before === undefined ? null : <g transform={`translate(0 ${ROW.padY})`}>{before}</g>}
        <Line style="body" fitted={text} x={indent} y={inBand("body")} color="text.muted" />
        <Line style="figure" fitted={figure} x={w} y={inBand("figure")} anchor="end" />
        <rect class="fill-border-subtle" y={height - ROW.rule} width={w} height={ROW.rule} />
      </>
    ),
  };
}

/** Ledger rows for labelled figures, one under another. */
export function ledgerFigureRows(ctx: LayoutContext, figures: readonly LabelledFigure[], w: number): Layout {
  return stack(
    figures.map((f) => ledgerRow(ctx, w, f.label, f.value)),
    0,
  );
}

/** The texts ledgerFigureRows() fits. */
export function ledgerFigureTexts(figures: readonly LabelledFigure[]) {
  return figures.flatMap((f) => [
    { style: "body" as const, text: f.label },
    { style: "figure" as const, text: f.value },
  ]);
}

/** Ledger's figure rows: one column narrow; wide, two side by side, the first half of the figures on the left. */
export function ledgerFigures(
  ctx: LayoutContext,
  figures: readonly LabelledFigure[],
  w: number,
  width: CardWidth,
): Layout {
  if (width === "narrow") return ledgerFigureRows(ctx, figures, w);
  const half = ledgerHalf(w);
  const split = Math.ceil(figures.length / 2);
  return ledgerSideBySide(
    ledgerFigureRows(ctx, figures.slice(0, split), half),
    ledgerFigureRows(ctx, figures.slice(split), half),
    w,
  );
}

/** Instrument's gap between blocks, and its grid's and legend's columns by width. */
export const INSTRUMENT = {
  gap: SPACE[5],
  columns: { narrow: { grid: 2, legend: 2 }, wide: { grid: 4, legend: 5 } },
} as const;

/** Signal's wide cards put the hero in a column this wide, enough for a six-digit count at the hero size. */
export const SIGNAL_WIDE_HERO = 260;

/** Signal's hero: one figure in the hero style, and a muted caption under it. */
export function signalHero(ctx: LayoutContext, hero: string, caption: string, w: number): Layout {
  const captionTop = lineHeight("hero-figure") + SPACE[2];
  return {
    height: captionTop + lineHeight("caption"),
    tree: (
      <>
        <Line style="hero-figure" fitted={ctx.fit("hero-figure", hero, w)} y={baseline("hero-figure")} />
        <Line
          style="caption"
          fitted={ctx.fit("caption", caption, w)}
          y={baseline("caption", captionTop)}
          color="text.muted"
        />
      </>
    ),
  };
}

/** The texts signalHero() fits. */
export function signalHeroTexts(hero: string, caption: string) {
  return [
    { style: "hero-figure" as const, text: hero },
    { style: "caption" as const, text: caption },
  ];
}

/** Where Signal's wide cards start the column beside the hero. */
export const SIGNAL_BESIDE_X = SIGNAL_WIDE_HERO + SPACE[6];

/** Signal's wide middle: the hero in its column and `beside` right of it, each centred on the taller. */
export function besideHero(hero: Layout, beside: Layout): Layout {
  const height = Math.max(hero.height, beside.height);
  return {
    height,
    tree: (
      <>
        <g transform={`translate(0 ${(height - hero.height) / 2})`}>{hero.tree}</g>
        <g transform={`translate(${SIGNAL_BESIDE_X} ${(height - beside.height) / 2})`}>{beside.tree}</g>
      </>
    ),
  };
}

const LEDGER_COLUMN_GAP = SPACE[7];

/** Half of `w` less `gap`: the width of each of two columns `gap` apart. */
export const halfOf = (w: number, gap: number) => (w - gap) / 2;

/** Two columns side by side, each halfOf(w, gap) wide and `gap` apart, tops aligned. */
export function sideBySide(left: Layout, right: Layout, w: number, gap: number): Layout {
  return {
    height: Math.max(left.height, right.height),
    tree: (
      <>
        {left.tree}
        <g transform={`translate(${halfOf(w, gap) + gap} 0)`}>{right.tree}</g>
      </>
    ),
  };
}

/** A wide Ledger card's column width: half the width, less the gap between the two. */
export const ledgerHalf = (w: number) => halfOf(w, LEDGER_COLUMN_GAP);

/** Two Ledger columns side by side, each ledgerHalf() wide, tops aligned. */
export const ledgerSideBySide = (left: Layout, right: Layout, w: number): Layout =>
  sideBySide(left, right, w, LEDGER_COLUMN_GAP);

/** A chart under its Ledger section name: the name is the chart's label, which the chart then leaves out. */
export const ledgerChart = (ctx: LayoutContext, chart: ColumnChart, w: number, gap: number): Layout =>
  stack([ledgerSection(ctx, chart.label, w), columnChart(ctx, { ...chart, label: "" }, w, gap)], 0);

/** The name of Ledger's languages section. */
export const LANGUAGES_SECTION = "LANGUAGES";

/** Ledger rows for languages, each its mark, name and `value` (its share, or more). */
export function ledgerLanguageRows<L extends ShownLanguage>(
  ctx: LayoutContext,
  languages: readonly L[],
  value: (language: L) => string,
  w: number,
  mode: CardMode,
): Layout {
  return stack(
    languages.map((l) => ledgerRow(ctx, w, l.name, value(l), mark(l, LEDGER_BAND, mode))),
    0,
  );
}

/** The texts ledgerLanguageRows() fits. */
export function ledgerLanguageTexts<L extends ShownLanguage>(languages: readonly L[], value: (language: L) => string) {
  return languages.flatMap((l) => [
    { style: "body" as const, text: l.name },
    { style: "figure" as const, text: value(l) },
  ]);
}
