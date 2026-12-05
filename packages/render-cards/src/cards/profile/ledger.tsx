/** @jsxImportSource @tallied/render-cards */
// The profile card in the Ledger layout, after its approved design: a header with the login, and the wordmark in small
// mono, over a heavy rule in the text color, then ruled rows, each a muted label and its figure at the right end: the
// four figures, then the languages, each with its mark, under a "LANGUAGES" label. Narrow, it's one column; wide, the
// figures and the languages sit side by side and the label is left out, as drawn, and with no languages the figures take
// the whole width. The optional trophies follow under a "TROPHIES" label, as the badge row the other layouts draw, then
// the meta line, which has no rule of its own: it sits under the last row's rule, or under the badges.
//
// Where it departs from the drawing: Other is a row like any language (the drawing leaves it out), so every language's
// share is shown; labels take the body style (15 px, the drawing's 14 px has no type style); gaps snap to the space
// scale; and the trophies, which the drawing doesn't show, are added. So it's taller than drawn.

import { baseline, Line } from "../../card/components.tsx";
import type { CardText } from "../../card/fonts.ts";
import type { CardLook, Layout, LayoutContext } from "../../card/render.tsx";
import { CARD, type CardMode, SPACE } from "../../card/theme.ts";
import type { Child } from "../../jsx/render.ts";
import { header, LEGEND, lineHeight, mark, meta, stack, trophyRow, type Wordmark } from "./parts.tsx";
import type { ProfileFigures, ShownLanguage, Texts } from "./texts.ts";

const WORDMARK: Wordmark = { style: "label-mono", color: "text.muted" };
const HEADER = { gap: SPACE[4], rule: CARD.ruleHeavy };
const ROW = { padY: SPACE[3], gap: SPACE[4], rule: CARD.borderWidth };
/** The band a row's text sits in: the taller of its label's and its figure's lines. */
const BAND = Math.max(lineHeight("body"), lineHeight("figure"));
const SECTION = { above: SPACE[5] };
const COLUMN_GAP = SPACE[7];
const LANGUAGES = "LANGUAGES";
const TROPHIES = "TROPHIES";

export function ledgerTexts(t: Texts, figures: ProfileFigures, look: CardLook): CardText[] {
  return [
    { style: WORDMARK.style, text: t.wordmark },
    ...t.figures.flatMap((f) => [
      { style: "body" as const, text: f.label },
      { style: "figure" as const, text: f.value },
    ]),
    ...(t.languages.length > 0 && look.width === "narrow" ? [{ style: "label-mono" as const, text: LANGUAGES }] : []),
    ...t.languages.flatMap((l) => [
      { style: "body" as const, text: l.name },
      { style: "figure" as const, text: l.percent },
    ]),
    ...(figures.trophies.length > 0 ? [{ style: "label-mono" as const, text: TROPHIES }] : []),
  ];
}

export function ledger(ctx: LayoutContext, figures: ProfileFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const blocks = [heading(ctx, figures, t, w)];
  if (look.width === "wide" && t.languages.length > 0) {
    const half = (w - COLUMN_GAP) / 2;
    const left = figureRows(ctx, t, half);
    const right = languageRows(ctx, t.languages, half, look.mode);
    blocks.push({
      height: Math.max(left.height, right.height),
      tree: (
        <>
          {left.tree}
          <g transform={`translate(${half + COLUMN_GAP} 0)`}>{right.tree}</g>
        </>
      ),
    });
  } else {
    blocks.push(figureRows(ctx, t, w));
    if (t.languages.length > 0) {
      blocks.push(section(ctx, LANGUAGES, w), languageRows(ctx, t.languages, w, look.mode));
    }
  }
  if (figures.trophies.length > 0) {
    blocks.push(section(ctx, TROPHIES, w), spacer(SPACE[3]), trophyRow(ctx, figures, w), spacer(SPACE[3]));
  }
  blocks.push(spacer(SPACE[3]), meta(ctx, t, w, false));
  return stack(blocks, 0);
}

const spacer = (height: number): Layout => ({ height, tree: null });

/** The header over its heavy rule. */
function heading(ctx: LayoutContext, figures: ProfileFigures, t: Texts, w: number): Layout {
  const top = header(ctx, figures, t, w, WORDMARK);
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

/** A section's name in small capital mono, with space above it. */
function section(ctx: LayoutContext, name: string, w: number): Layout {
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
 * One ruled row: a muted label (after its mark, when it has one) and its figure at the right end, each centred in the
 * row's band. The figure is fitted first, to half the row, and the label takes what's left.
 */
function row(ctx: LayoutContext, w: number, label: string, value: string, before?: Child): Layout {
  const figure = ctx.fit("figure", value, w / 2);
  const indent = before === undefined ? 0 : LEGEND.mark + LEGEND.markGap;
  const text = ctx.fit("body", label, w - figure.width - ROW.gap - indent);
  const height = ROW.padY * 2 + BAND + ROW.rule;
  const inBand = (style: "body" | "figure") => baseline(style, ROW.padY + (BAND - lineHeight(style)) / 2);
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

function figureRows(ctx: LayoutContext, t: Texts, w: number): Layout {
  return stack(
    t.figures.map((f) => row(ctx, w, f.label, f.value)),
    0,
  );
}

function languageRows(ctx: LayoutContext, languages: readonly ShownLanguage[], w: number, mode: CardMode): Layout {
  return stack(
    languages.map((l) => row(ctx, w, l.name, l.percent, mark(l, BAND, mode))),
    0,
  );
}
