/** @jsxImportSource @tallied/render-cards */
// The profile card in the Instrument layout, after its approved design: a header with the login, and the wordmark in
// small mono, a grid of four labelled figures in large mono (two columns narrow, four wide), the languages as a bar and
// a legend, an optional row of up to three trophies, and a meta line under a rule. It has no hero number and no pills:
// commits is the grid's first figure.
//
// Where it departs from the drawing: the legend keeps the 14 px figure style the Signal layout uses (drawn at 11 px), so
// narrow it takes two columns, not three; gaps snap to the space scale; and the trophies, which the drawing doesn't
// show, are added. So it's taller than drawn.

import { baseline, Line } from "../../card/components.tsx";
import type { CardText } from "../../card/fonts.ts";
import type { CardLook, Layout, LayoutContext } from "../../card/render.tsx";
import { SPACE } from "../../card/theme.ts";
import { bar, header, legend, legendTexts, lineHeight, meta, stack, trophyRow, type Wordmark } from "./parts.tsx";
import type { ProfileFigures, Texts } from "./texts.ts";

const GAP = SPACE[5];
const GRID_GAP = SPACE[4];
const WORDMARK: Wordmark = { style: "label-mono", color: "text.muted" };
/** Columns of the figure grid and of the legend, by width: wide fits all four figures and five languages on one row. */
const COLUMNS = { narrow: { grid: 2, legend: 2 }, wide: { grid: 4, legend: 5 } } as const;

export function instrumentTexts(t: Texts): CardText[] {
  return [
    { style: WORDMARK.style, text: t.wordmark },
    ...t.figures.flatMap((f) => [
      { style: "caption" as const, text: f.label },
      { style: "figure-large" as const, text: f.value },
    ]),
    ...legendTexts(t),
  ];
}

export function instrument(ctx: LayoutContext, figures: ProfileFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const columns = COLUMNS[look.width];
  const blocks = [header(ctx, figures, t, w, WORDMARK), grid(ctx, t, w, columns.grid), bar(t, w)];
  if (t.languages.length > 0) blocks.push(legend(ctx, t, w, columns.legend, look.mode));
  if (figures.trophies.length > 0) blocks.push(trophyRow(ctx, figures, w));
  blocks.push(meta(ctx, t, w));
  return stack(blocks, GAP);
}

/** The four figures, each a muted label over its value, in `columns` columns. */
function grid(ctx: LayoutContext, t: Texts, w: number, columns: number): Layout {
  const cell = (w - GRID_GAP * (columns - 1)) / columns;
  const valueTop = lineHeight("caption");
  const cellHeight = valueTop + lineHeight("figure-large");
  const rowCount = Math.ceil(t.figures.length / columns);
  const trees = t.figures.map((figure, i) => (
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
