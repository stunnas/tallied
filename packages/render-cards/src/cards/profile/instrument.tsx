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
import { header, headerTexts, meta, stack, WORDMARKS } from "../shared/blocks.tsx";
import { bar, legend, legendTexts } from "../shared/languages.tsx";
import { figureGrid, figureGridTexts, INSTRUMENT } from "../shared/layouts.tsx";
import type { ProfileFigures, Texts } from "./texts.ts";
import { trophyRow } from "./trophies.tsx";

export function instrumentTexts(t: Texts): CardText[] {
  return [...headerTexts(t.title, WORDMARKS.instrument), ...figureGridTexts(t.figures), ...legendTexts(t.languages)];
}

export function instrument(ctx: LayoutContext, figures: ProfileFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const columns = INSTRUMENT.columns[look.width];
  const blocks = [
    header(ctx, t.title, w, WORDMARKS.instrument),
    figureGrid(ctx, t.figures, w, columns.grid),
    bar(t.languages, w),
  ];
  if (t.languages.length > 0) blocks.push(legend(ctx, t.languages, w, columns.legend, look.mode));
  if (figures.trophies.length > 0) blocks.push(trophyRow(ctx, figures, w));
  blocks.push(meta(ctx, t.meta, w, { breaks: true }));
  return stack(blocks, INSTRUMENT.gap);
}
