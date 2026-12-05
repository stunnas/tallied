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

import type { CardText } from "../../card/fonts.ts";
import type { CardLook, Layout, LayoutContext } from "../../card/render.tsx";
import { type CardMode, SPACE } from "../../card/theme.ts";
import { headerTexts, meta, spacer, stack, WORDMARKS } from "../shared/blocks.tsx";
import { mark, type ShownLanguage } from "../shared/languages.tsx";
import {
  LEDGER_BAND,
  ledgerFigureRows,
  ledgerFigureTexts,
  ledgerHeading,
  ledgerRow,
  ledgerSection,
} from "../shared/layouts.tsx";
import type { ProfileFigures, Texts } from "./texts.ts";
import { trophyRow } from "./trophies.tsx";

const COLUMN_GAP = SPACE[7];
const LANGUAGES = "LANGUAGES";
const TROPHIES = "TROPHIES";

export function ledgerTexts(t: Texts, figures: ProfileFigures, look: CardLook): CardText[] {
  return [
    ...headerTexts(t.title, WORDMARKS.ledger),
    ...ledgerFigureTexts(t.figures),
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
  const blocks = [ledgerHeading(ctx, t.title, w)];
  if (look.width === "wide" && t.languages.length > 0) {
    const half = (w - COLUMN_GAP) / 2;
    const left = ledgerFigureRows(ctx, t.figures, half);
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
    blocks.push(ledgerFigureRows(ctx, t.figures, w));
    if (t.languages.length > 0) {
      blocks.push(ledgerSection(ctx, LANGUAGES, w), languageRows(ctx, t.languages, w, look.mode));
    }
  }
  if (figures.trophies.length > 0) {
    blocks.push(ledgerSection(ctx, TROPHIES, w), spacer(SPACE[3]), trophyRow(ctx, figures, w));
  }
  blocks.push(spacer(SPACE[3]), meta(ctx, t.meta, w, false));
  return stack(blocks, 0);
}

function languageRows(ctx: LayoutContext, languages: readonly ShownLanguage[], w: number, mode: CardMode): Layout {
  return stack(
    languages.map((l) => ledgerRow(ctx, w, l.name, l.percent, mark(l, LEDGER_BAND, mode))),
    0,
  );
}
