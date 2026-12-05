/** @jsxImportSource @tallied/render-cards */
// The profile card in the Instrument layout, after its approved design: a header with the login, and the wordmark in
// small mono, a grid of four labelled figures in large mono (two columns narrow, four wide), the languages as a bar and
// a legend, an optional row of up to three trophies, and a meta line under a rule. It has no hero number and no pills:
// commits is the grid's first figure.
//
// Where it departs from the drawing: the legend keeps the 14 px figure style the Signal layout uses (drawn at 11 px), so
// narrow it takes two columns, not three; gaps snap to the space scale; and the trophies, which the drawing doesn't
// show, are added. So it's taller than drawn.

import type { CardText } from "../../card/fonts.ts";
import type { CardLook, Layout, LayoutContext } from "../../card/render.tsx";
import { SPACE } from "../../card/theme.ts";
import { header, headerTexts, meta, stack, WORDMARKS } from "../shared/blocks.tsx";
import { bar, legend, legendTexts } from "../shared/languages.tsx";
import { figureGrid, figureGridTexts } from "../shared/layouts.tsx";
import type { ProfileFigures, Texts } from "./texts.ts";
import { trophyRow } from "./trophies.tsx";

const GAP = SPACE[5];
/** Columns of the figure grid and of the legend, by width: wide fits all four figures and five languages on one row. */
const COLUMNS = { narrow: { grid: 2, legend: 2 }, wide: { grid: 4, legend: 5 } } as const;

export function instrumentTexts(t: Texts): CardText[] {
  return [...headerTexts(t.title, WORDMARKS.instrument), ...figureGridTexts(t.figures), ...legendTexts(t.languages)];
}

export function instrument(ctx: LayoutContext, figures: ProfileFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const columns = COLUMNS[look.width];
  const blocks = [
    header(ctx, t.title, w, WORDMARKS.instrument),
    figureGrid(ctx, t.figures, w, columns.grid),
    bar(t.languages, w),
  ];
  if (t.languages.length > 0) blocks.push(legend(ctx, t.languages, w, columns.legend, look.mode));
  if (figures.trophies.length > 0) blocks.push(trophyRow(ctx, figures, w));
  blocks.push(meta(ctx, t.meta, w));
  return stack(blocks, GAP);
}
