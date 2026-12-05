/** @jsxImportSource @tallied/render-cards */
// The Rhythm card: when the work happens, commits by hour and by weekday, with coding sessions, in the layout its look
// names.
// - Signal, as its approved design draws it: the busiest hour as the hero number, with the busiest weekday in its
//   caption, then commits by hour and by weekday as column charts, the sessions and their average, and a meta line
//   under a rule. Wide, the hero sits left of the two charts, side by side, and the two figures under them.
// - Instrument, derived from the profile card's: a grid of four figures, then the two charts and the meta line.
// - Ledger, derived from the profile card's: ruled rows for the four figures (wide, in two columns of two), then each
//   chart under its section name (wide, side by side), and the meta line.
//
// Hours and weekdays count in the time zone the meta line names, or UTC while tallied.yml sets none. The average
// session is exact; core keeps session lengths only by range, so there's no exact median to show.
//
// It takes figures, not the data file: what each counts is core's job (core's cards/rhythm.ts, whose RhythmFigures this
// mirrors; the Action's cards test keeps the two in step).

import type { CardText } from "../card/fonts.ts";
import type { CardLook, CardSpec, Layout, LayoutContext } from "../card/render.tsx";
import { SPACE } from "../card/theme.ts";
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
import { type ColumnChart, columnChart, columnChartTexts } from "./shared/columns.tsx";
import {
  besideHero,
  figureGrid,
  figureGridTexts,
  INSTRUMENT,
  type LabelledFigure,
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
import { type ScopeLabel, scopedTitle, spokenLead, svgTitle, withScope } from "./shared/scope.ts";
import { count, plural } from "./shared/words.ts";

export interface RhythmFigures {
  /** Commits by hour of day, 24 entries from midnight. */
  readonly byHour: readonly number[];
  /** Commits by weekday, 7 entries from Monday. */
  readonly byWeekday: readonly number[];
  /** The busiest hour (0 to 23) and weekday (0, Monday, to 6); undefined with no commits. */
  readonly busiestHour: number | undefined;
  readonly busiestWeekday: number | undefined;
  readonly sessions: number;
  /** Minutes per session, 0 with none. */
  readonly averageMinutes: number;
  /** The gap that ends a session, in minutes. */
  readonly sessionGapMinutes: number;
  /** The IANA zone hours count in, or undefined while tallied.yml sets none (UTC). */
  readonly timezone: string | undefined;
  /** The group or repo the card counts (core's cards/scope.ts), or undefined for all groups together. */
  readonly scope?: ScopeLabel | undefined;
}

interface Texts {
  readonly title: readonly TitlePart[];
  readonly hero: string;
  readonly heroCaption: string;
  /** Signal's two figures. */
  readonly sessions: readonly LabelledFigure[];
  /** Instrument's and Ledger's four figures. */
  readonly figures: readonly LabelledFigure[];
  readonly byHour: ColumnChart;
  readonly byWeekday: ColumnChart;
  readonly meta: string;
}

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const HOUR_TICKS = [0, 6, 12, 18];
/** Between the hour chart's columns and the weekday chart's, from the space scale. */
const GAPS = { hour: SPACE[1], weekday: SPACE[3] };

/** An hour of the day as a clock reads it: "12 am", "9 pm". */
export const clockHour = (hour: number) => `${hour % 12 === 0 ? 12 : hour % 12} ${hour < 12 ? "am" : "pm"}`;

/** Minutes as hours and minutes, rounded first: "1h 34m", or minutes alone under an hour; `spaced`, "1 h 34 m". */
export function duration(minutes: number, spaced = false): string {
  const m = Math.round(minutes);
  const unit = (n: number, u: string) => (spaced ? `${n} ${u}` : `${n}${u}`);
  if (m < 60) return unit(m, "m");
  return m % 60 === 0 ? unit(Math.floor(m / 60), "h") : `${unit(Math.floor(m / 60), "h")} ${unit(m % 60, "m")}`;
}

/** Minutes as the alt text says them, so a screen reader reads words: "1 hour 34 minutes". */
function spokenDuration(minutes: number): string {
  const m = Math.round(minutes);
  const hours = Math.floor(m / 60);
  const parts = [
    ...(hours > 0 ? [plural(hours, "hour", "hours")] : []),
    ...(m % 60 > 0 || hours === 0 ? [plural(m % 60, "minute", "minutes")] : []),
  ];
  return parts.join(" ");
}

/**
 * The gap that ends a session, as the meta line writes it: spaced, "2 h", "1 h 30 m", the wording chosen for that line.
 * The average session keeps the drawing's unspaced "1h 40m".
 */
const gapText = (minutes: number) => duration(minutes, true);

function textsOf(figures: RhythmFigures): Texts {
  const day = figures.busiestWeekday === undefined ? undefined : WEEKDAYS[figures.busiestWeekday];
  const hour = figures.busiestHour === undefined ? undefined : clockHour(figures.busiestHour);
  const average = duration(figures.averageMinutes);
  return {
    title: scopedTitle("Rhythm", figures.scope),
    hero: hour ?? "—",
    heroCaption: hour === undefined ? "no commits in the past year" : `busiest hour · ${day}s busiest day`,
    sessions: [
      { label: "Sessions", value: count(figures.sessions) },
      { label: "Average session", value: average },
    ],
    figures: [
      { label: "Busiest hour", value: hour ?? "—" },
      { label: "Busiest day", value: day ?? "—" },
      { label: "Sessions", value: count(figures.sessions) },
      { label: "Average session", value: average },
    ],
    byHour: {
      label: "BY HOUR",
      values: figures.byHour,
      highlight: figures.busiestHour,
      ticks: HOUR_TICKS.map((at) => ({ at, text: String(at).padStart(2, "0") })),
      centredTicks: false,
    },
    byWeekday: {
      label: "BY WEEKDAY",
      values: figures.byWeekday,
      highlight: figures.busiestWeekday,
      ticks: WEEKDAYS.map((name, at) => ({ at, text: name.slice(0, 3).toUpperCase() })),
      centredTicks: true,
    },
    meta: withScope(
      `In ${figures.timezone ?? "UTC"} · a gap over ${gapText(figures.sessionGapMinutes)} ends a session`,
      figures.scope,
    ),
  };
}

function description(figures: RhythmFigures): string {
  const zone = figures.timezone === undefined ? "UTC (no time zone set)" : figures.timezone;
  const when =
    figures.busiestHour === undefined || figures.busiestWeekday === undefined
      ? "no commits"
      : `busiest hour ${clockHour(figures.busiestHour)}, busiest day ${WEEKDAYS[figures.busiestWeekday]}`;
  const hours = figures.byHour.map((n, hour) => `${clockHour(hour)} ${count(n)}`).join(", ");
  const days = figures.byWeekday.map((n, i) => `${WEEKDAYS[i]} ${count(n)}`).join(", ");
  const gap = spokenDuration(figures.sessionGapMinutes);
  return `${spokenLead("Rhythm", figures.scope)}: ${when}; ${plural(figures.sessions, "session", "sessions")}, ${spokenDuration(figures.averageMinutes)} on average; a gap over ${gap} ends a session. Commits by hour: ${hours}. By weekday: ${days}. Times in ${zone}.`;
}

export function rhythmCard(figures: RhythmFigures, look: CardLook): CardSpec {
  if (!Object.hasOwn(LAYOUTS, look.layout)) throw new Error(`"${look.layout}" isn't a card layout`);
  const layout = LAYOUTS[look.layout];
  const t = textsOf(figures);
  return {
    look,
    title: svgTitle("rhythm", figures.scope),
    description: description(figures),
    texts: [
      ...layout.texts(t),
      ...columnChartTexts(t.byHour),
      ...columnChartTexts(t.byWeekday),
      ...wordSplits(t.meta, META_BREAK).map((text) => ({ style: "caption" as const, text })),
    ],
    layout: (ctx) => layout.draw(ctx, t, look),
  };
}

interface RhythmLayout {
  texts(t: Texts): CardText[];
  draw(ctx: LayoutContext, t: Texts, look: CardLook): Layout;
}

const LAYOUTS: Readonly<Record<CardLook["layout"], RhythmLayout>> = {
  signal: {
    texts: (t) => [
      ...headerTexts(t.title, WORDMARKS.signal),
      ...signalHeroTexts(t.hero, t.heroCaption),
      ...figureGridTexts(t.sessions),
    ],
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

/** The two charts: stacked narrow, side by side wide, the hour chart taking the larger share. */
function charts(ctx: LayoutContext, t: Texts, w: number, look: CardLook): Layout {
  if (look.width === "narrow") {
    return stack([columnChart(ctx, t.byHour, w, GAPS.hour), columnChart(ctx, t.byWeekday, w, GAPS.weekday)], SPACE[4]);
  }
  const hourWidth = Math.round(((w - SPACE[6]) * 3) / 5);
  const hours = columnChart(ctx, t.byHour, hourWidth, GAPS.hour);
  const weekdays = columnChart(ctx, t.byWeekday, w - hourWidth - SPACE[6], GAPS.weekday);
  return {
    height: Math.max(hours.height, weekdays.height),
    tree: (
      <>
        {hours.tree}
        <g transform={`translate(${hourWidth + SPACE[6]} 0)`}>{weekdays.tree}</g>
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
        charts(ctx, t, w, look),
        figureGrid(ctx, t.sessions, w, 2),
        meta(ctx, t.meta, w, { breaks: true }),
      ],
      SPACE[4],
    );
  }
  const right = w - SIGNAL_BESIDE_X;
  const beside = stack([charts(ctx, t, right, look), figureGrid(ctx, t.sessions, right, 2)], SPACE[4]);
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
  return stack(
    [
      header(ctx, t.title, w, WORDMARKS.instrument),
      figureGrid(ctx, t.figures, w, INSTRUMENT.columns[look.width].grid),
      charts(ctx, t, w, look),
      meta(ctx, t.meta, w, { breaks: true }),
    ],
    INSTRUMENT.gap,
  );
}

function ledger(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const half = ledgerHalf(w);
  const section = (chart: ColumnChart, width: number, gap: number) =>
    stack([ledgerSection(ctx, chart.label, width), columnChart(ctx, { ...chart, label: "" }, width, gap)], 0);
  const body =
    look.width === "wide"
      ? [
          ledgerFigures(ctx, t.figures, w, look.width),
          ledgerSideBySide(section(t.byHour, half, GAPS.hour), section(t.byWeekday, half, GAPS.weekday), w),
        ]
      : [
          ledgerFigures(ctx, t.figures, w, look.width),
          section(t.byHour, w, GAPS.hour),
          spacer(SPACE[3]),
          section(t.byWeekday, w, GAPS.weekday),
        ];
  return stack(
    [ledgerHeading(ctx, t.title, w), ...body, spacer(SPACE[3]), meta(ctx, t.meta, w, { ruled: false, breaks: true })],
    0,
  );
}
