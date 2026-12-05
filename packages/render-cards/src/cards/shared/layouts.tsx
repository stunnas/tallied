/** @jsxImportSource @tallied/render-cards */
// The pieces that make a card look like its layout, beyond the header and meta line every layout draws:
// - Instrument: a grid of labelled figures, each a muted caption over its value in large mono.
// - Ledger: the header over a heavy rule in the text color, section names in small capital mono, and ruled rows, each
//   a muted label (after its mark, when it has one) and its figure at the right end.
// Gaps come from the space scale; rule widths from the card's tokens.

import { baseline, Line } from "../../card/components.tsx";
import type { Layout, LayoutContext } from "../../card/render.tsx";
import { CARD, SPACE } from "../../card/theme.ts";
import type { Child } from "../../jsx/render.ts";
import { header, lineHeight, stack, type TitlePart, WORDMARKS } from "./blocks.tsx";
import { LEGEND } from "./languages.tsx";

/** A figure as Instrument's grid and Ledger's rows show it: its label and its value. */
export interface LabelledFigure {
  readonly label: string;
  readonly value: string;
}

const GRID_GAP = SPACE[4];

/** Instrument's figures, each a muted label over its value in large mono, in `columns` columns. */
export function figureGrid(ctx: LayoutContext, figures: readonly LabelledFigure[], w: number, columns: number): Layout {
  const cell = (w - GRID_GAP * (columns - 1)) / columns;
  const valueTop = lineHeight("caption");
  const cellHeight = valueTop + lineHeight("figure-large");
  const rowCount = Math.ceil(figures.length / columns);
  const trees = figures.map((figure, i) => (
    <g
      transform={`translate(${(i % columns) * (cell + GRID_GAP)} ${Math.floor(i / columns) * (cellHeight + GRID_GAP)})`}
    >
      <Line
        style="caption"
        fitted={ctx.fit("caption", figure.label, cell)}
        y={baseline("caption")}
        color="text.muted"
      />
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
    { style: "caption" as const, text: f.label },
    { style: "figure-large" as const, text: f.value },
  ]);
}

const HEADER = { gap: SPACE[4], rule: CARD.ruleHeavy };
const ROW = { padY: SPACE[3], gap: SPACE[4], rule: CARD.borderWidth };
/** The band a row's text sits in: the taller of its label's and its figure's lines. */
export const LEDGER_BAND = Math.max(lineHeight("body"), lineHeight("figure"));
const SECTION = { above: SPACE[5] };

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
export function ledgerRow(ctx: LayoutContext, w: number, label: string, value: string, before?: Child): Layout {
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
