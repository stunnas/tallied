/** @jsxImportSource @tallied/render-cards */
// The Languages card: the share of lines changed in each language over the past year, with how many lines that is, in
// the layout its look names.
// - Signal, as its approved design draws it: the top language's share as the hero number, the languages as a bar, then
//   a ruled table of each language's mark, name, share and lines changed, and a meta line under a rule. Wide, the hero
//   sits left of the bar and table.
// - Instrument, derived from the profile card's: a grid of figures (lines changed, how many languages, the top
//   language's share), the bar, the legend and the meta line.
// - Ledger, derived from the profile card's: ruled rows for lines changed and how many languages, then one per
//   language under a "LANGUAGES" label, each with its lines and share, and the meta line; wide, the two side by side.
//
// It takes figures, not the data file: what each counts is core's job (core's cards/languages.ts, whose
// LanguagesFigures this mirrors; the Action's cards test keeps the two in step).

import { baseline, Line } from "../card/components.tsx";
import type { CardText } from "../card/fonts.ts";
import type { CardLook, CardSpec, Layout, LayoutContext } from "../card/render.tsx";
import { CARD, type ExtraColor, SPACE } from "../card/theme.ts";
import {
  header,
  headerTexts,
  lineHeight,
  meta,
  metaTexts,
  spacer,
  stack,
  type TitlePart,
  WORDMARKS,
} from "./shared/blocks.tsx";
import {
  bar,
  LEGEND,
  legend,
  legendTexts,
  logoCredits,
  mark,
  OTHER,
  type ShownLanguage,
  shownLanguages,
} from "./shared/languages.tsx";
import {
  besideHero,
  figureGrid,
  figureGridTexts,
  INSTRUMENT,
  LANGUAGES_SECTION,
  type LabelledFigure,
  ledgerFigureRows,
  ledgerFigureTexts,
  ledgerHalf,
  ledgerHeading,
  ledgerLanguageRows,
  ledgerLanguageTexts,
  ledgerSection,
  ledgerSideBySide,
  SIGNAL_BESIDE_X,
  SIGNAL_WIDE_HERO,
  signalHero,
  signalHeroTexts,
} from "./shared/layouts.tsx";
import { type ScopeLabel, scopedTitle, spokenLead, svgTitle, withScope } from "./shared/scope.ts";
import { compact, count, plural } from "./shared/words.ts";

export interface LanguagesFigures {
  /**
   * Up to four languages and Other, largest first and Other last, each with its share from 0 to 1, lines changed and,
   * where it has one, its color: tallied.yml's pick (colorChosen), or else GitHub's.
   */
  readonly languages: readonly {
    readonly name: string;
    readonly share: number;
    readonly lines: number;
    readonly color?: string;
    /** Set when tallied.yml picked the color, which is then used in place of the one the card would pick. */
    readonly colorChosen?: true;
  }[];
  /** How many languages had lines changed, Other not counted as one. */
  readonly count: number;
  /** All lines changed in the year. */
  readonly lines: number;
  /** The group or repo the card counts (core's cards/scope.ts), or undefined for all groups together. */
  readonly scope?: ScopeLabel | undefined;
}

/** A shown language with its lines changed, short ("84.2k lines") and in full for the alt text. */
interface Row extends ShownLanguage {
  readonly lines: string;
  readonly linesInFull: string;
}

interface Texts {
  readonly title: readonly TitlePart[];
  readonly hero: string;
  readonly heroCaption: string;
  readonly rows: readonly Row[];
  /** The color classes the languages' colors need in the card's style. */
  readonly colors: readonly ExtraColor[];
  /** Instrument's grid; Ledger shows the first two, the totals. */
  readonly figures: readonly LabelledFigure[];
  readonly meta: string;
}

function textsOf(figures: LanguagesFigures, look: CardLook): Texts {
  const shown = shownLanguages(figures.languages, look);
  const rows = shown.languages.map((language) => {
    const lines = language.source.lines;
    const short = `${compact(lines)} ${lines === 1 ? "line" : "lines"}`;
    return { ...language, lines: short, linesInFull: plural(lines, "line", "lines") };
  });
  const top = rows[0];
  const topIsOther = top?.source.name === OTHER;
  return {
    title: scopedTitle("Languages", figures.scope),
    hero: top === undefined ? "0%" : top.percent,
    heroCaption:
      top === undefined
        ? "no lines changed in the past year"
        : topIsOther
          ? "of lines changed were in other languages"
          : `of lines changed were ${top.name}`,
    rows,
    colors: shown.classes,
    figures: [
      { label: "Lines changed", value: compact(figures.lines) },
      { label: figures.count === 1 ? "Language" : "Languages", value: count(figures.count) },
      ...(top === undefined
        ? []
        : [{ label: topIsOther ? "Other languages" : `${top.name} share`, value: top.percent }]),
    ],
    meta: withScope(
      `${plural(figures.count, "language", "languages")} · generated, vendored and lock files skipped`,
      figures.scope,
    ),
  };
}

/** A share as a sentence says it: "<1%" reads aloud badly, so "under 1%". */
const spoken = (percent: string) => (percent === "<1%" ? "under 1%" : percent);

function description(figures: LanguagesFigures, t: Texts): string {
  const languages =
    t.rows.length === 0
      ? "none yet"
      : t.rows.map((r) => `${r.name} ${spoken(r.percent)} (${r.linesInFull})`).join(", ");
  return `${spokenLead("Languages", figures.scope)}, by lines changed: ${languages}. ${plural(figures.count, "language", "languages")}, ${plural(figures.lines, "line", "lines")} changed in all; generated, vendored and lock files skipped.`;
}

export function languagesCard(figures: LanguagesFigures, look: CardLook): CardSpec {
  if (!Object.hasOwn(LAYOUTS, look.layout)) throw new Error(`"${look.layout}" isn't a card layout`);
  const layout = LAYOUTS[look.layout];
  const t = textsOf(figures, look);
  return {
    look,
    title: svgTitle("languages", figures.scope),
    description: description(figures, t),
    colors: t.colors,
    credits: logoCredits(t.rows, look.mode),
    texts: [...layout.texts(t, look), ...metaTexts(t.meta)],
    layout: (ctx) => layout.draw(ctx, t, look),
  };
}

interface LanguagesLayout {
  texts(t: Texts, look: CardLook): CardText[];
  draw(ctx: LayoutContext, t: Texts, look: CardLook): Layout;
}

/** A language's figure in Ledger: its lines changed and its share. */
const ledgerValue = (row: Row) => `${row.lines} · ${row.percent}`;

const LAYOUTS: Readonly<Record<CardLook["layout"], LanguagesLayout>> = {
  signal: {
    texts: (t) => [
      ...headerTexts(t.title, WORDMARKS.signal),
      ...signalHeroTexts(t.hero, t.heroCaption),
      ...tableTexts(t.rows),
    ],
    draw: signal,
  },
  instrument: {
    texts: (t) => [
      ...headerTexts(t.title, WORDMARKS.instrument),
      ...figureGridTexts(t.figures),
      ...legendTexts(t.rows),
    ],
    draw: instrument,
  },
  ledger: {
    texts: (t, look) => [
      ...headerTexts(t.title, WORDMARKS.ledger),
      ...ledgerFigureTexts(t.figures.slice(0, 2)),
      ...(t.rows.length > 0 && look.width === "narrow"
        ? [{ style: "label-mono" as const, text: LANGUAGES_SECTION }]
        : []),
      ...ledgerLanguageTexts(t.rows, ledgerValue),
    ],
    draw: ledger,
  },
};

function signal(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const top = header(ctx, t.title, w, WORDMARKS.signal);
  if (look.width === "narrow") {
    const blocks = [top, signalHero(ctx, t.hero, t.heroCaption, w), bar(t.rows, w)];
    if (t.rows.length > 0) blocks.push(table(ctx, t.rows, w, look));
    blocks.push(meta(ctx, t.meta, w, { breaks: true }));
    return stack(blocks, SPACE[4]);
  }
  const right = w - SIGNAL_BESIDE_X;
  const column = stack([bar(t.rows, right), ...(t.rows.length > 0 ? [table(ctx, t.rows, right, look)] : [])], SPACE[4]);
  const middle = besideHero(signalHero(ctx, t.hero, t.heroCaption, SIGNAL_WIDE_HERO), column);
  return stack([top, middle, meta(ctx, t.meta, w, { breaks: true })], SPACE[4]);
}

/** The table: a 16 px mark, as drawn; the share's column fits "100%" and the lines' fits "999.9k lines". */
const TABLE = { padY: SPACE[2], mark: SPACE[5], share: SPACE[8], lines: SPACE[10], gap: SPACE[3] };
const TABLE_BAND = Math.max(lineHeight("body"), lineHeight("figure"));

function tableTexts(rows: readonly Row[]): CardText[] {
  return rows.flatMap((r) => [
    { style: "body" as const, text: r.name },
    { style: "figure" as const, text: r.percent },
    { style: "caption" as const, text: r.lines },
  ]);
}

/**
 * Signal's table: a ruled row per language, its mark and name, then its share and its lines changed in right-aligned
 * columns. The share and lines are fitted to their columns first, and the name takes what's left.
 */
function table(ctx: LayoutContext, rows: readonly Row[], w: number, look: CardLook): Layout {
  const height = TABLE.padY * 2 + TABLE_BAND + CARD.borderWidth;
  const inBand = (style: "body" | "figure" | "caption") =>
    baseline(style, TABLE.padY + (TABLE_BAND - lineHeight(style)) / 2);
  const indent = TABLE.mark + LEGEND.markGap;
  const shareX = w - TABLE.lines - TABLE.gap;
  const nameRoom = shareX - TABLE.share - TABLE.gap - indent;
  return stack(
    rows.map((row) => ({
      height,
      tree: (
        <>
          <g transform={`translate(0 ${TABLE.padY})`}>{mark(row, TABLE_BAND, look.mode, TABLE.mark)}</g>
          <Line style="body" fitted={ctx.fit("body", row.name, nameRoom)} x={indent} y={inBand("body")} />
          <Line
            style="figure"
            fitted={ctx.fit("figure", row.percent, TABLE.share)}
            x={shareX}
            y={inBand("figure")}
            anchor="end"
          />
          <Line
            style="caption"
            fitted={ctx.fit("caption", row.lines, TABLE.lines)}
            x={w}
            y={inBand("caption")}
            anchor="end"
            color="text.muted"
          />
          <rect class="fill-border-subtle" y={height - CARD.borderWidth} width={w} height={CARD.borderWidth} />
        </>
      ),
    })),
    0,
  );
}

function instrument(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const columns = INSTRUMENT.columns[look.width];
  const blocks = [
    header(ctx, t.title, w, WORDMARKS.instrument),
    // No empty cells: wide, as many columns as figures.
    figureGrid(ctx, t.figures, w, Math.min(columns.grid, t.figures.length)),
    bar(t.rows, w),
  ];
  if (t.rows.length > 0) blocks.push(legend(ctx, t.rows, w, columns.legend, look.mode));
  blocks.push(meta(ctx, t.meta, w, { breaks: true }));
  return stack(blocks, INSTRUMENT.gap);
}

function ledger(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const totals = t.figures.slice(0, 2);
  const blocks = [ledgerHeading(ctx, t.title, w)];
  if (look.width === "wide" && t.rows.length > 0) {
    const half = ledgerHalf(w);
    blocks.push(
      ledgerSideBySide(
        ledgerFigureRows(ctx, totals, half),
        ledgerLanguageRows(ctx, t.rows, ledgerValue, half, look.mode),
        w,
      ),
    );
  } else {
    blocks.push(ledgerFigureRows(ctx, totals, w));
    if (t.rows.length > 0) {
      blocks.push(ledgerSection(ctx, LANGUAGES_SECTION, w), ledgerLanguageRows(ctx, t.rows, ledgerValue, w, look.mode));
    }
  }
  blocks.push(spacer(SPACE[3]), meta(ctx, t.meta, w, { ruled: false, breaks: true }));
  return stack(blocks, 0);
}
