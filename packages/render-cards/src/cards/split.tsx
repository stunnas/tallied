/** @jsxImportSource @tallied/render-cards */
// The Split card: where the user's work in the past year went, public against private, always on, in the layout its
// look names.
// - Signal: the public share of commits as the hero number, the private share in its caption, a bar of public and
//   private commits with its legend, a table of lines changed, PRs merged, reviews given and the top language on each
//   side, commits by hour on each side as column charts, and a meta line under a rule. Wide, the hero sits left of the
//   bar and the table, and the two charts sit side by side under them.
// - Instrument, derived from the profile card's: a grid of the commits on each side and the public share, then the bar,
//   the table and the charts (wide, the bar and table beside the charts), and the meta line.
// - Ledger, derived from the profile card's: ruled rows for the same three figures, then the bar and the table (whose
//   headings name the sides), each chart under its own section name (wide, the bar and table beside the charts), and the
//   meta line.
//
// Public is filled in the accent and private outlined in the muted text color, in the bar, its legend and the hour
// charts alike, as the Pull requests card's merged and closed, so the two differ by shape as well as color. Each hour
// chart draws its busiest hours in `play` and names them in its label and in the alt text, every hour of a tie. The
// private side never names a repo. Sessions run across repos, so they can't be split and aren't shown; the meta line
// says so.
//
// It takes figures, not the data file: what each counts is core's job (core's cards/split.ts, whose SplitFigures this
// mirrors; the Action's cards test keeps the two in step).

import type { CardText } from "../card/fonts.ts";
import type { CardLook, CardSpec, Layout, LayoutContext } from "../card/render.tsx";
import { SPACE } from "../card/theme.ts";
import { barLegendTexts, barWithLegend, type LabelledPart } from "./shared/bar.tsx";
import { header, headerTexts, meta, metaTexts, spacer, stack, type TitlePart, WORDMARKS } from "./shared/blocks.tsx";
import { type ColumnChart, columnChart, columnChartTexts } from "./shared/columns.tsx";
import {
  besideHero,
  figureGrid,
  figureGridTexts,
  INSTRUMENT,
  type LabelledFigure,
  LEDGER_ROW,
  ledgerFigures,
  ledgerFigureTexts,
  ledgerHalf,
  ledgerHeading,
  ledgerSection,
  ledgerSideBySide,
  SIGNAL_BESIDE_X,
  SIGNAL_WIDE_HERO,
  signalHero,
  signalHeroTexts,
} from "./shared/layouts.tsx";
import { acrossOrScope, scopedTitle, spokenLead, svgTitle } from "./shared/scope.ts";
import { type TableLook, type TableRow, table, tableTexts } from "./shared/table.tsx";
import { clockHour, compact, count } from "./shared/words.ts";

export interface SplitSide {
  /** Non-merge commits. */
  readonly commits: number;
  /** Lines changed, added plus removed, imported lines apart. */
  readonly lines: number;
  readonly prsMerged: number;
  readonly reviews: number;
  /** The language with the most lines changed, never Other; undefined with none. */
  readonly topLanguage: string | undefined;
  /** Commits by hour of day, 24 entries from midnight, merges included. */
  readonly byHour: readonly number[];
  /** The hours with the most commits, every one of a tie; empty with none. */
  readonly busiestHours: readonly number[];
}

export interface SplitFigures {
  readonly public: SplitSide;
  readonly private: SplitSide;
  /** The IANA zone hours count in, or undefined while tallied.yml sets none (UTC). */
  readonly timezone: string | undefined;
  /** Public repos counted, and private ones only when the user publishes how many (private.showCount). */
  readonly repos: { readonly public: number; readonly private?: number };
}

interface Texts {
  readonly title: readonly TitlePart[];
  readonly hero: string;
  readonly heroCaption: string;
  /** Instrument's and Ledger's figures. */
  readonly figures: readonly LabelledFigure[];
  readonly parts: readonly LabelledPart[];
  readonly rows: readonly TableRow[];
  readonly publicHours: ColumnChart;
  readonly privateHours: ColumnChart;
  readonly meta: string;
}

const CARD_NAME = "Public and private";
const HEADINGS = ["PUBLIC", "PRIVATE"] as const;
const HOUR_TICKS = [0, 6, 12, 18].map((at) => ({ at, text: String(at).padStart(2, "0") }));
/** The most tied hours a chart's label names before counting the rest ("+2"). */
const NAMED_TIES = 2;

/**
 * The public and private shares of commits, as percentages that add up to 100: the public share rounded, the private
 * share what's left; a side with some commits that rounds to none reads "<1%". Dashes with no commits.
 */
export function shares(publicCommits: number, privateCommits: number): [string, string] {
  const total = publicCommits + privateCommits;
  if (total === 0) return ["—", "—"];
  const pub = Math.round((publicCommits / total) * 100);
  const text = (n: number, commits: number) => (commits > 0 && n === 0 ? "<1%" : `${n}%`);
  return [text(pub, publicCommits), text(100 - pub, privateCommits)];
}

/** Hours as a chart's label names them: "9 PM", "10 AM, 2 PM +2". */
function busiestLabel(hours: readonly number[]): string {
  const named = hours.slice(0, NAMED_TIES).map((h) => clockHour(h).toUpperCase());
  return `${named.join(", ")}${hours.length > NAMED_TIES ? ` +${hours.length - NAMED_TIES}` : ""}`;
}

/** Hours as the alt text says them, every one: "9 pm", "10 am, 2 pm and 9 pm". */
function spokenHours(hours: readonly number[]): string {
  const said = hours.map(clockHour);
  return said.length < 2 ? (said[0] ?? "") : `${said.slice(0, -1).join(", ")} and ${said.at(-1)}`;
}

const hours = (side: "PUBLIC" | "PRIVATE", s: SplitSide): ColumnChart => ({
  label: `${side} BY HOUR${s.busiestHours.length === 0 ? "" : ` · BUSIEST ${busiestLabel(s.busiestHours)}`}`,
  values: s.byHour,
  highlight: s.busiestHours,
  ticks: HOUR_TICKS,
  centredTicks: false,
  outline: side === "PRIVATE",
});

function textsOf(figures: SplitFigures): Texts {
  const total = figures.public.commits + figures.private.commits;
  const [publicShare, privateShare] = shares(figures.public.commits, figures.private.commits);
  const share = (n: number) => (total === 0 ? 0 : n / total);
  const both = (label: string, f: (side: SplitSide) => string): TableRow => ({
    label,
    values: [f(figures.public), f(figures.private)],
  });
  return {
    title: scopedTitle(CARD_NAME, undefined),
    hero: publicShare,
    heroCaption: total === 0 ? "no commits in the past year" : `of commits public · ${privateShare} private`,
    figures: [
      { label: "Public commits", value: count(figures.public.commits) },
      { label: "Private commits", value: count(figures.private.commits) },
      { label: "Public share", value: publicShare },
    ],
    parts: [
      { text: `Public ${count(figures.public.commits)}`, share: share(figures.public.commits), paint: "accent" },
      {
        text: `Private ${count(figures.private.commits)}`,
        share: share(figures.private.commits),
        paint: "text-muted",
        outline: true,
      },
    ],
    rows: [
      both("Lines changed", (s) => compact(s.lines)),
      both("PRs merged", (s) => count(s.prsMerged)),
      both("Reviews given", (s) => count(s.reviews)),
      both("Top language", (s) => s.topLanguage ?? "—"),
    ],
    publicHours: hours("PUBLIC", figures.public),
    privateHours: hours("PRIVATE", figures.private),
    meta: `${acrossOrScope({ repos: figures.repos })} · hours in ${figures.timezone ?? "UTC"} · sessions aren't split`,
  };
}

function description(figures: SplitFigures): string {
  const { public: pub, private: priv } = figures;
  const [publicShare] = shares(pub.commits, priv.commits);
  const lead = spokenLead(CARD_NAME, undefined);
  const opening =
    pub.commits + priv.commits === 0
      ? `${lead}: no commits in the past year.`
      : `${lead}: ${publicShare} of commits in public repos, ${count(pub.commits)} public and ${count(priv.commits)} private.`;
  const pair = (label: string, a: string, b: string) => `${label}: ${a} public, ${b} private.`;
  const byHour = (name: string, s: SplitSide) => {
    const busiest = s.busiestHours.length === 0 ? "" : `, busiest ${spokenHours(s.busiestHours)}`;
    return `${name} commits by hour${busiest}: ${s.byHour.map((n, hour) => `${clockHour(hour)} ${count(n)}`).join(", ")}.`;
  };
  return [
    opening,
    pair("Lines changed", count(pub.lines), count(priv.lines)),
    pair("PRs merged", count(pub.prsMerged), count(priv.prsMerged)),
    pair("Reviews given", count(pub.reviews), count(priv.reviews)),
    pair("Top language", pub.topLanguage ?? "none", priv.topLanguage ?? "none"),
    byHour("Public", pub),
    byHour("Private", priv),
    `Hours in ${figures.timezone ?? "UTC (no time zone set)"}; sessions aren't split. ${acrossOrScope({ repos: figures.repos }, ", ")}.`,
  ].join(" ");
}

export function splitCard(figures: SplitFigures, look: CardLook): CardSpec {
  if (!Object.hasOwn(LAYOUTS, look.layout)) throw new Error(`"${look.layout}" isn't a card layout`);
  const layout = LAYOUTS[look.layout];
  const t = textsOf(figures);
  return {
    look,
    title: svgTitle("public and private", undefined),
    description: description(figures),
    texts: [
      ...layout.texts(t),
      ...barLegendTexts(t.parts),
      ...tableTexts(t.rows, tableLook(look.layout === "ledger")),
      ...columnChartTexts(t.publicHours),
      ...columnChartTexts(t.privateHours),
      ...metaTexts(t.meta),
    ],
    layout: (ctx) => layout.draw(ctx, t, look),
  };
}

interface SplitLayout {
  texts(t: Texts): CardText[];
  draw(ctx: LayoutContext, t: Texts, look: CardLook): Layout;
}

const LAYOUTS: Readonly<Record<CardLook["layout"], SplitLayout>> = {
  signal: {
    texts: (t) => [...headerTexts(t.title, WORDMARKS.signal), ...signalHeroTexts(t.hero, t.heroCaption)],
    draw: signal,
  },
  instrument: {
    texts: (t) => [...headerTexts(t.title, WORDMARKS.instrument), ...figureGridTexts(t.figures)],
    draw: instrument,
  },
  ledger: {
    texts: (t) => [...headerTexts(t.title, WORDMARKS.ledger), ...ledgerFigureTexts(t.figures)],
    draw: ledger,
  },
};

/** The table's look: muted labels, values in the default color, headed by the two sides; Ledger's in its figure style and rows. */
const tableLook = (ledger: boolean): TableLook => ({
  labelStyle: "body",
  labelColor: "text.muted",
  valueStyle: ledger ? "figure" : "body",
  valueColor: "text.default",
  gap: SPACE[4],
  headings: HEADINGS,
  ...(ledger ? { row: LEDGER_ROW } : {}),
});

/** The table, its short fixed labels whole and a long value (a top language) the one cut if anything is. */
const sideTable = (ctx: LayoutContext, t: Texts, w: number, ledger = false): Layout =>
  table(ctx, t.rows, w, { ...tableLook(ledger), labelsWhole: true });

const bar = (ctx: LayoutContext, t: Texts, w: number) => barWithLegend(ctx, t.parts, w, "split-bar");

/** The two hour charts, stacked, `w` wide. */
const stackedCharts = (ctx: LayoutContext, t: Texts, w: number) =>
  stack([columnChart(ctx, t.publicHours, w, SPACE[1]), columnChart(ctx, t.privateHours, w, SPACE[1])], SPACE[4]);

/** The two hour charts side by side, as Rhythm sets its two charts when wide. */
function sideBySideCharts(ctx: LayoutContext, t: Texts, w: number): Layout {
  const half = (w - SPACE[6]) / 2;
  const left = columnChart(ctx, t.publicHours, half, SPACE[1]);
  const right = columnChart(ctx, t.privateHours, half, SPACE[1]);
  return {
    height: Math.max(left.height, right.height),
    tree: (
      <>
        {left.tree}
        <g transform={`translate(${half + SPACE[6]} 0)`}>{right.tree}</g>
      </>
    ),
  };
}

function signal(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const top = header(ctx, t.title, w, WORDMARKS.signal);
  if (look.width === "narrow") {
    return stack(
      [
        top,
        signalHero(ctx, t.hero, t.heroCaption, w),
        bar(ctx, t, w),
        sideTable(ctx, t, w),
        stackedCharts(ctx, t, w),
        meta(ctx, t.meta, w),
      ],
      SPACE[4],
    );
  }
  const right = w - SIGNAL_BESIDE_X;
  const beside = stack([bar(ctx, t, right), sideTable(ctx, t, right)], SPACE[4]);
  return stack(
    [
      top,
      besideHero(signalHero(ctx, t.hero, t.heroCaption, SIGNAL_WIDE_HERO), beside),
      sideBySideCharts(ctx, t, w),
      meta(ctx, t.meta, w),
    ],
    SPACE[4],
  );
}

function instrument(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  // Wide, the bar and table sit beside the charts, each half the width, so the table's values sit near its labels.
  const half = ledgerHalf(w);
  const body =
    look.width === "wide"
      ? [
          ledgerSideBySide(
            stack([bar(ctx, t, half), sideTable(ctx, t, half)], SPACE[4]),
            stackedCharts(ctx, t, half),
            w,
          ),
        ]
      : [bar(ctx, t, w), sideTable(ctx, t, w), stackedCharts(ctx, t, w)];
  return stack(
    [header(ctx, t.title, w, WORDMARKS.instrument), figureGrid(ctx, t.figures, w, 3, 2), ...body, meta(ctx, t.meta, w)],
    INSTRUMENT.gap,
  );
}

function ledger(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const section = (chart: ColumnChart, width: number) =>
    stack([ledgerSection(ctx, chart.label, width), columnChart(ctx, { ...chart, label: "" }, width, SPACE[1])], 0);
  const charts = (width: number) => [section(t.publicHours, width), spacer(SPACE[3]), section(t.privateHours, width)];
  const sides = (width: number) => [bar(ctx, t, width), spacer(SPACE[4]), sideTable(ctx, t, width, true)];
  const half = ledgerHalf(w);
  const body =
    look.width === "wide"
      ? [ledgerSideBySide(stack(sides(half), 0), stack(charts(half), 0), w)]
      : [...sides(w), ...charts(w)];
  return stack(
    [
      ledgerHeading(ctx, t.title, w),
      ledgerFigures(ctx, t.figures, w, look.width),
      spacer(SPACE[4]),
      ...body,
      spacer(SPACE[3]),
      meta(ctx, t.meta, w, { ruled: false }),
    ],
    0,
  );
}
