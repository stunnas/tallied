/** @jsxImportSource @tallied/render-cards */
// The Commit style card: how the user's commits in the past year are written, in the layout its look names.
// - Signal, as its approved design draws it: the typical commit's size as the hero number, then a bar of the commit types
//   with its legend, three figures (Conventional messages, median subject length, small commits), and a meta line under
//   a rule. Wide, the hero sits left of the bar, the legend and the three figures in a row.
// - Instrument, derived from the profile card's: a grid of six figures, then the bar and its legend, and the meta line.
// - Ledger, derived from the profile card's: ruled rows for the six figures (wide, in two columns of three), then the bar
//   and its legend, and the meta line.
//
// Commit sizes and subject lengths are kept only by range (core's commits/commit-style.ts), so the typical size and the
// median subject length show as the upper end of the range holding the middle commit ("< 50"), or the last range's start
// with a plus, with no end ("5,001+" for size, the imports; "100+" for a subject). The bar names the four most common types, in the preset's chart colors, and folds the rest, and commits
// with no type, into Other, in the last chart color; with no commits the bar is empty and has no legend. Merges are
// skipped throughout (core's metrics/time-and-style.ts says how).
//
// It takes figures, not the data file: what each counts is core's job (core's cards/commit-style.ts, whose
// CommitStyleFigures this mirrors; the Action's cards test keeps the two in step).

import type { CardText } from "../card/fonts.ts";
import type { CardLook, CardSpec, Layout, LayoutContext } from "../card/render.tsx";
import { SPACE } from "../card/theme.ts";
import { barLegendTexts, barWithLegend, type LabelledPart } from "./shared/bar.tsx";
import {
  header,
  headerTexts,
  META_BREAK,
  meta,
  spacer,
  stack,
  type TitlePart,
  WORDMARKS,
  wordSplits,
} from "./shared/blocks.tsx";
import {
  besideHero,
  figureGrid,
  figureGridTexts,
  INSTRUMENT,
  type LabelledFigure,
  ledgerFigures,
  ledgerFigureTexts,
  ledgerHeading,
  SIGNAL_BESIDE_X,
  SIGNAL_WIDE_HERO,
  signalHero,
  signalHeroTexts,
} from "./shared/layouts.tsx";
import { type ScopeLabel, scopedTitle, spokenLead, svgTitle, withScope } from "./shared/scope.ts";
import { count, percent, plural } from "./shared/words.ts";

/** A range of whole numbers, both ends counted; `to` is undefined for the last range, with no end. */
export interface CountRange {
  readonly from: number;
  readonly to: number | undefined;
}

/** The Conventional Commit types the card can name. */
export type CommitTypeName =
  | "feat"
  | "fix"
  | "docs"
  | "style"
  | "refactor"
  | "perf"
  | "test"
  | "build"
  | "ci"
  | "chore"
  | "revert";

export interface CommitStyleFigures {
  /** Non-merge commits in the year. */
  readonly commits: number;
  /** The size range, in lines changed, holding the middle commit; undefined with none or where lines aren't shown. */
  readonly typicalSize: CountRange | undefined;
  /** The most common types, largest first, each with its share of the non-merge commits. */
  readonly types: readonly { readonly type: CommitTypeName; readonly share: number }[];
  /** The share of every other type, and of commits with none. */
  readonly other: number;
  readonly conventionalShare: number;
  /** The subject-length range, in characters, holding the middle commit; undefined with none. */
  readonly subjectLength: CountRange | undefined;
  /** Commits under `smallLines` lines changed, out of those with a size; undefined where lines aren't shown or with none. */
  readonly smallShare: number | undefined;
  readonly smallLines: number;
  /** The group or repo the card counts (core's cards/scope.ts), or undefined for all groups together. */
  readonly scope?: ScopeLabel | undefined;
}

interface Texts {
  readonly title: readonly TitlePart[];
  readonly hero: string;
  readonly heroCaption: string;
  /** Signal's three figures. */
  readonly figures: readonly LabelledFigure[];
  /** Instrument's and Ledger's six. */
  readonly allFigures: readonly LabelledFigure[];
  readonly parts: readonly LabelledPart[];
  readonly meta: string;
}

/** A range as its upper end: "< 50"; "5,001+" for the last, with no end; "—" for none. */
export function below(range: CountRange | undefined): string {
  if (range === undefined) return "—";
  return range.to === undefined ? `${count(range.from)}+` : `< ${count(range.to + 1)}`;
}

/** A range as the alt text says it: "under 50", "5,001 or more". */
function spokenBelow(range: CountRange): string {
  return range.to === undefined ? `${count(range.from)} or more` : `under ${count(range.to + 1)}`;
}

/** A type as the legend writes it: "Feat", and "CI" for ci. */
const typeName = (type: CommitTypeName) => (type === "ci" ? "CI" : `${type[0]?.toUpperCase() ?? ""}${type.slice(1)}`);

const CHARTS = ["chart-1", "chart-2", "chart-3", "chart-4"] as const;
const OTHER_PAINT = "chart-5";

function textsOf(figures: CommitStyleFigures): Texts {
  const small = figures.smallShare === undefined ? "—" : percent(figures.smallShare);
  const conventional = figures.commits === 0 ? "—" : percent(figures.conventionalShare);
  const subject = below(figures.subjectLength);
  const parts: LabelledPart[] = [
    ...figures.types.map((t, i) => ({
      text: `${typeName(t.type)} ${percent(t.share)}`,
      share: t.share,
      paint: CHARTS[i] ?? OTHER_PAINT,
    })),
    ...(figures.other > 0
      ? [{ text: `Other ${percent(figures.other)}`, share: figures.other, paint: OTHER_PAINT }]
      : []),
  ];
  const sizeWord = figures.typicalSize === undefined ? "lines not shown" : "lines in a typical commit (median)";
  return {
    title: scopedTitle("Commit style", figures.scope),
    hero: below(figures.typicalSize),
    heroCaption: figures.commits === 0 ? "no commits in the past year" : sizeWord,
    figures: [
      { label: "Conventional messages", value: conventional },
      { label: "Median subject length", value: subject },
      { label: "Small commits", value: small },
    ],
    allFigures: [
      { label: "Commits", value: count(figures.commits) },
      { label: "Typical commit, lines", value: below(figures.typicalSize) },
      { label: "Conventional messages", value: conventional },
      { label: "Median subject length", value: subject },
      { label: "Small commits", value: small },
      { label: "Top type", value: figures.types[0] === undefined ? "—" : typeName(figures.types[0].type) },
    ],
    parts,
    meta: withScope(
      `${plural(figures.commits, "commit", "commits")} · merges skipped · small means under ${count(figures.smallLines)} lines`,
      figures.scope,
    ),
  };
}

/** Everything the card says, in words: the types as the legend lists them, and what isn't shown said so. */
function description(figures: CommitStyleFigures, parts: readonly LabelledPart[]): string {
  const lead = spokenLead("Commit style", figures.scope);
  if (figures.commits === 0) return `${lead}: no commits in the past year, merges skipped.`;
  const size =
    figures.typicalSize === undefined
      ? "commit sizes not shown"
      : `a typical commit changes ${spokenBelow(figures.typicalSize)} lines`;
  const subject =
    figures.subjectLength === undefined
      ? "no median subject length" // Only with no commits, which returns above; kept for the type.
      : `median subject length ${spokenBelow(figures.subjectLength)} characters`;
  const small =
    figures.smallShare === undefined
      ? "small commits not shown"
      : `small commits, under ${count(figures.smallLines)} lines: ${percent(figures.smallShare)}`;
  return `${lead}: ${plural(figures.commits, "commit", "commits")}, merges skipped; ${size}. Types: ${parts.map((p) => p.text).join(", ")}. Conventional messages: ${percent(figures.conventionalShare)}; ${subject}; ${small}.`;
}

export function commitStyleCard(figures: CommitStyleFigures, look: CardLook): CardSpec {
  if (!Object.hasOwn(LAYOUTS, look.layout)) throw new Error(`"${look.layout}" isn't a card layout`);
  const layout = LAYOUTS[look.layout];
  const t = textsOf(figures);
  return {
    look,
    title: svgTitle("commit style", figures.scope),
    description: description(figures, t.parts),
    texts: [
      ...layout.texts(t),
      ...barLegendTexts(t.parts),
      ...wordSplits(t.meta, META_BREAK).map((text) => ({ style: "caption" as const, text })),
    ],
    layout: (ctx) => layout.draw(ctx, t, look),
  };
}

interface CommitStyleLayout {
  texts(t: Texts): CardText[];
  draw(ctx: LayoutContext, t: Texts, look: CardLook): Layout;
}

const LAYOUTS: Readonly<Record<CardLook["layout"], CommitStyleLayout>> = {
  signal: {
    texts: (t) => [
      ...headerTexts(t.title, WORDMARKS.signal),
      ...signalHeroTexts(t.hero, t.heroCaption),
      ...figureGridTexts(t.figures),
    ],
    draw: signal,
  },
  instrument: {
    texts: (t) => [...headerTexts(t.title, WORDMARKS.instrument), ...figureGridTexts(t.allFigures)],
    draw: instrument,
  },
  ledger: {
    texts: (t) => [...headerTexts(t.title, WORDMARKS.ledger), ...ledgerFigureTexts(t.allFigures)],
    draw: ledger,
  },
};

const types = (ctx: LayoutContext, t: Texts, w: number) => barWithLegend(ctx, t.parts, w, "type-bar");

function signal(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const top = header(ctx, t.title, w, WORDMARKS.signal);
  if (look.width === "narrow") {
    return stack(
      [
        top,
        signalHero(ctx, t.hero, t.heroCaption, w),
        types(ctx, t, w),
        figureGrid(ctx, t.figures, w, t.figures.length, 2),
        meta(ctx, t.meta, w, { breaks: true }),
      ],
      SPACE[4],
    );
  }
  const right = w - SIGNAL_BESIDE_X;
  const beside = stack([types(ctx, t, right), figureGrid(ctx, t.figures, right, t.figures.length, 2)], SPACE[4]);
  return stack(
    [
      top,
      besideHero(signalHero(ctx, t.hero, t.heroCaption, SIGNAL_WIDE_HERO), beside),
      meta(ctx, t.meta, w, { breaks: true }),
    ],
    SPACE[4],
  );
}

function instrument(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  // Six figures sit three to a row wide, two even rows, where Instrument's four columns would leave two alone.
  const columns = look.width === "wide" ? 3 : INSTRUMENT.columns.narrow.grid;
  return stack(
    [
      header(ctx, t.title, w, WORDMARKS.instrument),
      figureGrid(ctx, t.allFigures, w, columns),
      types(ctx, t, w),
      meta(ctx, t.meta, w, { breaks: true }),
    ],
    INSTRUMENT.gap,
  );
}

function ledger(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  return stack(
    [
      ledgerHeading(ctx, t.title, w),
      ledgerFigures(ctx, t.allFigures, w, look.width),
      spacer(SPACE[4]),
      types(ctx, t, w),
      spacer(SPACE[3]),
      meta(ctx, t.meta, w, { ruled: false, breaks: true }),
    ],
    0,
  );
}
