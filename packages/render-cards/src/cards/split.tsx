/** @jsxImportSource @tallied/render-cards */
// The Split card: where the user's work in the past year went, public against private, always on, in the layout its
// look names.
// - Signal, as its prototype was approved: the public share of commits as the hero number, the private share in its
//   caption, a bar of public and private commits with its legend, a table of lines changed, PRs merged, reviews given
//   and the top language on each side, commits by hour on each side as column charts, and a meta line under a rule.
//   Wide, the hero sits left of the bar and the table, and the two charts sit side by side under them.
// - Instrument, derived from the profile card's: a grid of the commits on each side, then the bar, the table, the
//   charts and the meta line.
// - Ledger, derived from the profile card's: ruled rows for the commits on each side and the public share, then the
//   bar, the table under its section name, each chart under its own (wide, side by side), and the meta line.
//
// Public is filled in the accent and private outlined in the muted text color, as the Pull requests card's merged and
// closed, so the two differ by shape as well as color. The private side never names a repo. Sessions run across repos,
// so they can't be split and aren't shown; the meta line says so.
//
// It takes figures, not the data file: what each counts is core's job (core's cards/split.ts, whose SplitFigures this
// mirrors; the Action's cards test keeps the two in step).

import { baseline, Line } from "../card/components.tsx";
import type { CardText } from "../card/fonts.ts";
import type { CardLook, CardSpec, Layout, LayoutContext } from "../card/render.tsx";
import { CARD, SPACE } from "../card/theme.ts";
import { barLegendTexts, barWithLegend, type LabelledPart } from "./shared/bar.tsx";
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
import { compact, count, percent, reposText } from "./shared/words.ts";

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
}

export interface SplitFigures {
  readonly public: SplitSide;
  readonly private: SplitSide;
  /** The IANA zone hours count in, or undefined while tallied.yml sets none (UTC). */
  readonly timezone: string | undefined;
  /** Public repos counted, and private ones only when the user publishes how many (private.showCount). */
  readonly repos: { readonly public: number; readonly private?: number };
}

interface Row {
  readonly label: string;
  readonly public: string;
  readonly private: string;
}

interface Texts {
  readonly title: readonly TitlePart[];
  readonly hero: string;
  readonly heroCaption: string;
  /** Instrument's and Ledger's figures. */
  readonly figures: readonly LabelledFigure[];
  readonly parts: readonly LabelledPart[];
  readonly rows: readonly Row[];
  readonly publicHours: ColumnChart;
  readonly privateHours: ColumnChart;
  readonly meta: string;
}

const PUBLIC = "PUBLIC";
const PRIVATE = "PRIVATE";
const TABLE = "PUBLIC AND PRIVATE";
const HOUR_TICKS = [0, 6, 12, 18].map((at) => ({ at, text: String(at).padStart(2, "0") }));

/** The busiest hour, the earliest of a tie; undefined with none. */
function busiest(byHour: readonly number[]): number | undefined {
  const most = Math.max(0, ...byHour);
  return most === 0 ? undefined : byHour.indexOf(most);
}

const hours = (label: string, byHour: readonly number[]): ColumnChart => ({
  label,
  values: byHour,
  highlight: busiest(byHour),
  ticks: HOUR_TICKS,
  centredTicks: false,
});

function textsOf(figures: SplitFigures): Texts {
  const total = figures.public.commits + figures.private.commits;
  const share = (n: number) => (total === 0 ? 0 : n / total);
  const both = (f: (side: SplitSide) => string, label: string): Row => ({
    label,
    public: f(figures.public),
    private: f(figures.private),
  });
  return {
    title: [{ text: "Public and private · past year" }],
    hero: total === 0 ? "—" : percent(share(figures.public.commits)),
    heroCaption:
      total === 0
        ? "no commits in the past year"
        : `of commits public · ${percent(share(figures.private.commits))} private`,
    figures: [
      { label: "Public commits", value: count(figures.public.commits) },
      { label: "Private commits", value: count(figures.private.commits) },
      { label: "Public share", value: total === 0 ? "—" : percent(share(figures.public.commits)) },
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
      both((s) => compact(s.lines), "Lines changed"),
      both((s) => count(s.prsMerged), "PRs merged"),
      both((s) => count(s.reviews), "Reviews given"),
      both((s) => s.topLanguage ?? "—", "Top language"),
    ],
    publicHours: hours("PUBLIC BY HOUR", figures.public.byHour),
    privateHours: hours("PRIVATE BY HOUR", figures.private.byHour),
    meta: `Across ${reposText(figures.repos)} · hours in ${figures.timezone ?? "UTC"} · sessions aren't split`,
  };
}

function description(figures: SplitFigures): string {
  const { public: open, private: closed } = figures;
  const total = open.commits + closed.commits;
  const lead =
    total === 0
      ? "Public and private, past year: no commits in the past year."
      : `Public and private, past year: ${percent(open.commits / total)} of commits in public repos, ${count(open.commits)} public and ${count(closed.commits)} private.`;
  const pair = (label: string, a: string, b: string) => `${label}: ${a} public, ${b} private.`;
  const byHour = (byHour: readonly number[]) =>
    byHour.map((n, hour) => `${hour % 12 === 0 ? 12 : hour % 12} ${hour < 12 ? "am" : "pm"} ${count(n)}`).join(", ");
  const repos = reposText(figures.repos, ", ");
  return [
    lead,
    pair("Lines changed", count(open.lines), count(closed.lines)),
    pair("PRs merged", count(open.prsMerged), count(closed.prsMerged)),
    pair("Reviews given", count(open.reviews), count(closed.reviews)),
    pair("Top language", open.topLanguage ?? "none", closed.topLanguage ?? "none"),
    `Public commits by hour: ${byHour(open.byHour)}.`,
    `Private commits by hour: ${byHour(closed.byHour)}.`,
    `Hours in ${figures.timezone ?? "UTC (no time zone set)"}; sessions aren't split. Across ${repos}.`,
  ].join(" ");
}

export function splitCard(figures: SplitFigures, look: CardLook): CardSpec {
  if (!Object.hasOwn(LAYOUTS, look.layout)) throw new Error(`"${look.layout}" isn't a card layout`);
  const layout = LAYOUTS[look.layout];
  const t = textsOf(figures);
  return {
    look,
    title: "Tallied public and private card",
    description: description(figures),
    texts: [
      ...layout.texts(t),
      ...barLegendTexts(t.parts),
      ...tableTexts(t),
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
    texts: (t) => [...headerTexts(t.title, WORDMARKS.instrument), ...figureGridTexts(t.figures.slice(0, 2))],
    draw: instrument,
  },
  ledger: {
    texts: (t) => [
      ...headerTexts(t.title, WORDMARKS.ledger),
      ...ledgerFigureTexts(t.figures),
      { style: "label-mono", text: TABLE },
    ],
    draw: ledger,
  },
};

function tableTexts(t: Texts): CardText[] {
  return [
    { style: "label-mono", text: PUBLIC },
    { style: "label-mono", text: PRIVATE },
    ...t.rows.flatMap((row) => [row.label, row.public, row.private].map((text) => ({ style: "body" as const, text }))),
  ];
}

const TABLE_GAP = SPACE[4];

/**
 * Public against private, a ruled row each: the label, then the public and the private value in two columns at the
 * right, each as wide as its widest entry and its heading. A long label or value is cut; Ledger's rows take its own
 * padding and band so they match its figure rows.
 */
function table(
  ctx: LayoutContext,
  t: Texts,
  w: number,
  row: { padY: number; band: number } = { padY: SPACE[2], band: lineHeight("body") },
): Layout {
  const column = (pick: (r: Row) => string, heading: string) =>
    Math.max(ctx.fit("label-mono", heading, w).width, ...t.rows.map((r) => ctx.fit("body", pick(r), w / 4).width));
  const privateWidth = column((r) => r.private, PRIVATE);
  const publicWidth = column((r) => r.public, PUBLIC);
  const publicRight = w - privateWidth - TABLE_GAP;
  const labelWidth = publicRight - publicWidth - TABLE_GAP;
  const head = lineHeight("label-mono") + SPACE[1];
  const rowHeight = row.padY * 2 + row.band + CARD.borderWidth;
  const inBand = baseline("body", row.padY + (row.band - lineHeight("body")) / 2);
  return {
    height: head + t.rows.length * rowHeight,
    tree: (
      <>
        <Line
          style="label-mono"
          fitted={ctx.fit("label-mono", PUBLIC, publicWidth)}
          x={publicRight}
          anchor="end"
          y={baseline("label-mono")}
          color="text.muted"
        />
        <Line
          style="label-mono"
          fitted={ctx.fit("label-mono", PRIVATE, privateWidth)}
          x={w}
          anchor="end"
          y={baseline("label-mono")}
          color="text.muted"
        />
        {t.rows.map((r, i) => (
          <g transform={`translate(0 ${head + i * rowHeight})`}>
            <Line style="body" fitted={ctx.fit("body", r.label, labelWidth)} y={inBand} color="text.muted" />
            <Line
              style="body"
              fitted={ctx.fit("body", r.public, publicWidth)}
              x={publicRight}
              anchor="end"
              y={inBand}
            />
            <Line style="body" fitted={ctx.fit("body", r.private, privateWidth)} x={w} anchor="end" y={inBand} />
            <rect class="fill-border-subtle" y={rowHeight - CARD.borderWidth} width={w} height={CARD.borderWidth} />
          </g>
        ))}
      </>
    ),
  };
}

const bar = (ctx: LayoutContext, t: Texts, w: number) => barWithLegend(ctx, t.parts, w, "split-bar");

/** The two hour charts: stacked narrow, side by side wide. */
function charts(ctx: LayoutContext, t: Texts, w: number, look: CardLook): Layout {
  if (look.width === "narrow") {
    return stack(
      [columnChart(ctx, t.publicHours, w, SPACE[1]), columnChart(ctx, t.privateHours, w, SPACE[1])],
      SPACE[4],
    );
  }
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
        table(ctx, t, w),
        charts(ctx, t, w, look),
        meta(ctx, t.meta, w),
      ],
      SPACE[4],
    );
  }
  const right = w - SIGNAL_BESIDE_X;
  const beside = stack([bar(ctx, t, right), table(ctx, t, right)], SPACE[4]);
  return stack(
    [
      top,
      besideHero(signalHero(ctx, t.hero, t.heroCaption, SIGNAL_WIDE_HERO), beside),
      charts(ctx, t, w, look),
      meta(ctx, t.meta, w),
    ],
    SPACE[4],
  );
}

function instrument(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  return stack(
    [
      header(ctx, t.title, w, WORDMARKS.instrument),
      figureGrid(ctx, t.figures.slice(0, 2), w, 2),
      bar(ctx, t, w),
      table(ctx, t, w),
      charts(ctx, t, w, look),
      meta(ctx, t.meta, w),
    ],
    INSTRUMENT.gap,
  );
}

function ledger(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const section = (chart: ColumnChart, width: number) =>
    stack([ledgerSection(ctx, chart.label, width), columnChart(ctx, { ...chart, label: "" }, width, SPACE[1])], 0);
  const half = ledgerHalf(w);
  const hourCharts =
    look.width === "wide"
      ? [ledgerSideBySide(section(t.publicHours, half), section(t.privateHours, half), w)]
      : [section(t.publicHours, w), spacer(SPACE[3]), section(t.privateHours, w)];
  return stack(
    [
      ledgerHeading(ctx, t.title, w),
      ledgerFigures(ctx, t.figures, w, look.width),
      spacer(SPACE[4]),
      bar(ctx, t, w),
      ledgerSection(ctx, TABLE, w),
      table(ctx, t, w, LEDGER_ROW),
      ...hourCharts,
      spacer(SPACE[3]),
      meta(ctx, t.meta, w, { ruled: false }),
    ],
    0,
  );
}
