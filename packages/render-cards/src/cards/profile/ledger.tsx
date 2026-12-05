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
import { SPACE } from "../../card/theme.ts";
import { headerTexts, meta, spacer, stack, WORDMARKS } from "../shared/blocks.tsx";
import type { ShownLanguage } from "../shared/languages.tsx";
import {
  LANGUAGES_SECTION,
  ledgerFigureRows,
  ledgerFigureTexts,
  ledgerHalf,
  ledgerHeading,
  ledgerLanguageRows,
  ledgerLanguageTexts,
  ledgerSection,
  ledgerSideBySide,
} from "../shared/layouts.tsx";
import type { ProfileFigures, Texts } from "./texts.ts";
import { trophyRow } from "./trophies.tsx";

const TROPHIES = "TROPHIES";
const share = (language: ShownLanguage) => language.percent;

export function ledgerTexts(t: Texts, figures: ProfileFigures, look: CardLook): CardText[] {
  return [
    ...headerTexts(t.title, WORDMARKS.ledger),
    ...ledgerFigureTexts(t.figures),
    ...(t.languages.length > 0 && look.width === "narrow"
      ? [{ style: "label-mono" as const, text: LANGUAGES_SECTION }]
      : []),
    ...ledgerLanguageTexts(t.languages, share),
    ...(figures.trophies.length > 0 ? [{ style: "label-mono" as const, text: TROPHIES }] : []),
  ];
}

export function ledger(ctx: LayoutContext, figures: ProfileFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const blocks = [ledgerHeading(ctx, t.title, w)];
  if (look.width === "wide" && t.languages.length > 0) {
    const half = ledgerHalf(w);
    blocks.push(
      ledgerSideBySide(
        ledgerFigureRows(ctx, t.figures, half),
        ledgerLanguageRows(ctx, t.languages, share, half, look.mode),
        w,
      ),
    );
  } else {
    blocks.push(ledgerFigureRows(ctx, t.figures, w));
    if (t.languages.length > 0) {
      blocks.push(ledgerSection(ctx, LANGUAGES_SECTION, w), ledgerLanguageRows(ctx, t.languages, share, w, look.mode));
    }
  }
  if (figures.trophies.length > 0) {
    blocks.push(ledgerSection(ctx, TROPHIES, w), spacer(SPACE[3]), trophyRow(ctx, figures, w));
  }
  blocks.push(spacer(SPACE[3]), meta(ctx, t.meta, w, { ruled: false, breaks: true }));
  return stack(blocks, 0);
}
