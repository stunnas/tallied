/** @jsxImportSource @tallied/render-cards */
// The Languages card: the share of lines changed in each language over the past year, with how many lines that is, in
// the layout its look names.
// - Signal, as its approved design draws it: the top language's share as the hero number, the languages as a bar, then
//   a ruled table of each language's mark, name, share and lines changed, and a meta line under a rule. Wide, the hero
//   sits left of the bar and table.
// - Instrument, derived from the profile card's: a grid of figures (lines changed, how many languages, the top
//   language's share), the bar and the legend.
// - Ledger, derived from the profile card's: ruled rows for lines changed and how many languages, then one per
//   language under a "LANGUAGES" label, each with its share and lines; wide, the two side by side.
//
// It takes figures, not the data file: what each counts is core's job (core's cards/languages.ts, whose
// LanguagesFigures this mirrors; the Action's cards test keeps the two in step).

import { baseline, Line } from "../card/components.tsx";
import type { CardText } from "../card/fonts.ts";
import type { CardLook, CardSpec, Layout, LayoutContext } from "../card/render.tsx";
import { CARD, SPACE } from "../card/theme.ts";
import { header, headerTexts, lineHeight, meta, spacer, stack, type TitlePart, WORDMARKS } from "./shared/blocks.tsx";
import {
  bar,
  LEGEND,
  legend,
  legendTexts,
  logoCredits,
  mark,
  type ShownLanguage,
  shownLanguages,
} from "./shared/languages.tsx";
import {
  figureGrid,
  figureGridTexts,
  type LabelledFigure,
  LEDGER_BAND,
  ledgerFigureRows,
  ledgerFigureTexts,
  ledgerHeading,
  ledgerRow,
  ledgerSection,
} from "./shared/layouts.tsx";
import { compact, count, plural } from "./shared/words.ts";

export interface LanguagesFigures {
  /** Up to four languages and Other, largest first and Other last, each with its share from 0 to 1 and lines changed. */
  readonly languages: readonly { readonly name: string; readonly share: number; readonly lines: number }[];
  /** How many languages had lines changed, Other not counted as one. */
  readonly count: number;
  /** All lines changed in the year. */
  readonly lines: number;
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
  readonly figures: readonly LabelledFigure[];
  readonly meta: string;
}

const LANGUAGES = "LANGUAGES";

function textsOf(figures: LanguagesFigures): Texts {
  // shownLanguages keeps these in order, so each row's lines are its language's.
  const visible = figures.languages.filter((l) => l.share > 0);
  const rows = shownLanguages(visible).map((language, i) => {
    const lines = visible[i]?.lines ?? 0;
    const short = `${compact(lines)} ${lines === 1 ? "line" : "lines"}`;
    return { ...language, lines: short, linesInFull: plural(lines, "line", "lines") };
  });
  const top = rows[0];
  const topName = visible[0]?.name;
  return {
    title: [{ text: "Languages · past year" }],
    hero: top === undefined ? "0%" : top.percent,
    heroCaption:
      top === undefined
        ? "no lines changed in the past year"
        : topName === "Other"
          ? "of lines changed were in other languages"
          : `of lines changed were ${top.name}`,
    rows,
    figures: [
      { label: "Lines changed", value: compact(figures.lines) },
      { label: figures.count === 1 ? "Language" : "Languages", value: count(figures.count) },
      ...(top === undefined ? [] : [{ label: `${top.name} share`, value: top.percent }]),
    ],
    meta: `${plural(figures.count, "language", "languages")} · generated and vendored files skipped`,
  };
}

function description(figures: LanguagesFigures, t: Texts): string {
  const languages =
    t.rows.length === 0 ? "none yet" : t.rows.map((r) => `${r.name} ${r.percent} (${r.linesInFull})`).join(", ");
  return `Languages, past year, by lines changed: ${languages}. ${plural(figures.count, "language", "languages")}, ${plural(figures.lines, "line", "lines")} changed in all; generated and vendored files skipped.`;
}

export function languagesCard(figures: LanguagesFigures, look: CardLook): CardSpec {
  if (!Object.hasOwn(LAYOUTS, look.layout)) throw new Error(`"${look.layout}" isn't a card layout`);
  const layout = LAYOUTS[look.layout];
  const t = textsOf(figures);
  return {
    look,
    title: "Tallied languages card",
    description: description(figures, t),
    credits: logoCredits(t.rows, look.mode),
    texts: [...layout.texts(t, look), { style: "caption", text: t.meta }],
    layout: (ctx) => layout.draw(ctx, t, look),
  };
}

interface LanguagesLayout {
  texts(t: Texts, look: CardLook): CardText[];
  draw(ctx: LayoutContext, t: Texts, look: CardLook): Layout;
}

const LAYOUTS: Readonly<Record<CardLook["layout"], LanguagesLayout>> = {
  signal: {
    texts: (t) => [
      ...headerTexts(t.title, WORDMARKS.signal),
      { style: "hero-figure", text: t.hero },
      { style: "caption", text: t.heroCaption },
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
      ...(t.rows.length > 0 && look.width === "narrow" ? [{ style: "label-mono" as const, text: LANGUAGES }] : []),
      ...t.rows.flatMap((r) => [
        { style: "body" as const, text: r.name },
        { style: "figure" as const, text: ledgerValue(r) },
      ]),
    ],
    draw: ledger,
  },
};

/** The wide Signal card's hero column, as the profile card's. */
const WIDE_HERO = 260;

function signal(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const top = header(ctx, t.title, w, WORDMARKS.signal);
  if (look.width === "narrow") {
    const blocks = [top, hero(ctx, t, w), bar(t.rows, w)];
    if (t.rows.length > 0) blocks.push(table(ctx, t.rows, w, look));
    blocks.push(meta(ctx, t.meta, w));
    return stack(blocks, SPACE[4]);
  }
  const columnX = WIDE_HERO + SPACE[6];
  const right = w - columnX;
  const column = stack([bar(t.rows, right), ...(t.rows.length > 0 ? [table(ctx, t.rows, right, look)] : [])], SPACE[4]);
  const left = hero(ctx, t, WIDE_HERO);
  const height = Math.max(left.height, column.height);
  const middle: Layout = {
    height,
    tree: (
      <>
        {left.tree}
        <g transform={`translate(${columnX} 0)`}>{column.tree}</g>
      </>
    ),
  };
  return stack([top, middle, meta(ctx, t.meta, w)], SPACE[4]);
}

function hero(ctx: LayoutContext, t: Texts, w: number): Layout {
  const captionTop = lineHeight("hero-figure") + SPACE[2];
  return {
    height: captionTop + lineHeight("caption"),
    tree: (
      <>
        <Line style="hero-figure" fitted={ctx.fit("hero-figure", t.hero, w)} y={baseline("hero-figure")} />
        <Line
          style="caption"
          fitted={ctx.fit("caption", t.heroCaption, w)}
          y={baseline("caption", captionTop)}
          color="text.muted"
        />
      </>
    ),
  };
}

/** The table's share and lines columns: wide enough for "100%" and "999.9k lines". */
const TABLE = { padY: SPACE[2], share: SPACE[8], lines: SPACE[8] * 2, gap: SPACE[3] };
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
  const indent = LEGEND.mark + LEGEND.markGap;
  const shareX = w - TABLE.lines - TABLE.gap;
  const nameRoom = shareX - TABLE.share - TABLE.gap - indent;
  return stack(
    rows.map((row) => ({
      height,
      tree: (
        <>
          <g transform={`translate(0 ${TABLE.padY})`}>{mark(row, TABLE_BAND, look.mode)}</g>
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

const INSTRUMENT = { gap: SPACE[5], columns: { narrow: { grid: 2, legend: 2 }, wide: { grid: 4, legend: 5 } } };

function instrument(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const columns = INSTRUMENT.columns[look.width];
  const blocks = [
    header(ctx, t.title, w, WORDMARKS.instrument),
    figureGrid(ctx, t.figures, w, columns.grid),
    bar(t.rows, w),
  ];
  if (t.rows.length > 0) blocks.push(legend(ctx, t.rows, w, columns.legend, look.mode));
  blocks.push(meta(ctx, t.meta, w));
  return stack(blocks, INSTRUMENT.gap);
}

/** A language's figure in Ledger: its lines changed and its share. */
const ledgerValue = (row: Row) => `${row.lines} · ${row.percent}`;

function ledger(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const totals = t.figures.slice(0, 2);
  const rowsOf = (width: number) =>
    stack(
      t.rows.map((r) => ledgerRow(ctx, width, r.name, ledgerValue(r), mark(r, LEDGER_BAND, look.mode))),
      0,
    );
  const blocks = [ledgerHeading(ctx, t.title, w)];
  if (look.width === "wide" && t.rows.length > 0) {
    const half = (w - SPACE[7]) / 2;
    const left = ledgerFigureRows(ctx, totals, half);
    const right = rowsOf(half);
    blocks.push({
      height: Math.max(left.height, right.height),
      tree: (
        <>
          {left.tree}
          <g transform={`translate(${half + SPACE[7]} 0)`}>{right.tree}</g>
        </>
      ),
    });
  } else {
    blocks.push(ledgerFigureRows(ctx, totals, w));
    if (t.rows.length > 0) blocks.push(ledgerSection(ctx, LANGUAGES, w), rowsOf(w));
  }
  blocks.push(spacer(SPACE[3]), meta(ctx, t.meta, w, false));
  return stack(blocks, 0);
}
