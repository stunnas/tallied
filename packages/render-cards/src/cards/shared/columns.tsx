/** @jsxImportSource @tallied/render-cards */
// A column chart, as the Rhythm card draws commits by hour and by weekday: a small capital mono label, columns in the
// accent color scaled to the largest, the ones it highlights (the busiest) in `play`, and mono labels under chosen
// columns. With `outline`, columns are drawn as outlines in the muted text color (highlighted ones in `play`, twice as thick), as a bar
// draws a part it outlines, so a chart can match that part of the card by shape as well as color. A column with nothing is a short, faint stub in the subtle border color; one with something is at least
// twice the stub's height, so the two differ by shape as well as color, which matters where a preset's border and
// accent are close (High contrast). Gaps and heights come from the space scale.

import { baseline, Line } from "../../card/components.tsx";
import type { Layout, LayoutContext } from "../../card/render.tsx";
import { CARD, RADIUS, SPACE } from "../../card/theme.ts";
import { outlineRect } from "./bar.tsx";
import { lineHeight } from "./blocks.tsx";

export const COLUMNS = {
  /** The tallest column. */
  height: SPACE[7],
  /** A column with nothing. */
  stub: SPACE[1],
  /** The least a column with something is drawn at. */
  least: SPACE[2],
  /** Between the label and the columns, and between the columns and their labels. */
  gap: SPACE[2],
} as const;

/** Ticks under a 24-hour chart: midnight, 6 am, noon and 6 pm, as "00" to "18". */
export const HOUR_TICKS = [0, 6, 12, 18].map((at) => ({ at, text: String(at).padStart(2, "0") }));

export interface ColumnChart {
  /** The chart's label, above it; empty for none, where a section name above says what it is. */
  readonly label: string;
  readonly values: readonly number[];
  /** The columns drawn in `play`, to match what the card leads with or names; undefined or empty for none. */
  readonly highlight?: number | readonly number[] | undefined;
  /** Columns drawn as outlines in the muted text color, rather than filled in the accent. */
  readonly outline?: boolean;
  /** Labels under columns, by the column's index; each starts at its column's left edge, or is centred on it. */
  readonly ticks: readonly { readonly at: number; readonly text: string }[];
  readonly centredTicks: boolean;
}

/** The texts columnChart() fits. */
export function columnChartTexts(chart: ColumnChart) {
  return [
    ...(chart.label === "" ? [] : [{ style: "label-mono" as const, text: chart.label }]),
    ...chart.ticks.map((tick) => ({ style: "label-mono" as const, text: tick.text })),
  ];
}

/** `chart` across `w`, its columns `gapBetween` apart. */
export function columnChart(ctx: LayoutContext, chart: ColumnChart, w: number, gapBetween: number): Layout {
  const n = chart.values.length;
  const column = (w - gapBetween * (n - 1)) / n;
  const top = chart.label === "" ? 0 : lineHeight("label-mono") + COLUMNS.gap;
  const most = Math.max(0, ...chart.values);
  const highlighted = new Set(typeof chart.highlight === "number" ? [chart.highlight] : (chart.highlight ?? []));
  const columns = chart.values.map((value, i) => {
    const h = value <= 0 || most === 0 ? COLUMNS.stub : Math.max(COLUMNS.least, (value / most) * COLUMNS.height);
    const x = i * (column + gapBetween);
    const y = top + COLUMNS.height - h;
    const rx = Math.min(RADIUS.sm, column / 2, h / 2);
    if (value > 0 && chart.outline === true) {
      // A highlighted outline takes the heavy rule's width, so it stands out by shape too where `play` is close to the rest.
      return highlighted.has(i)
        ? outlineRect("play", x, y, column, h, rx, CARD.ruleHeavy)
        : outlineRect("text-muted", x, y, column, h, rx);
    }
    const paint = value <= 0 ? "border-subtle" : highlighted.has(i) ? "play" : "accent";
    return <rect class={`fill-${paint}`} x={x} y={y} width={column} height={h} rx={rx} />;
  });
  const tickTop = top + COLUMNS.height + COLUMNS.gap;
  const ticks = chart.ticks.map((tick) => {
    const x = tick.at * (column + gapBetween);
    const fitted = ctx.fit("label-mono", tick.text, chart.centredTicks ? column + gapBetween : w - x);
    // Centred under its column, but never past the chart's edges.
    const left = chart.centredTicks ? Math.min(Math.max(0, x + (column - fitted.width) / 2), w - fitted.width) : x;
    return <Line style="label-mono" fitted={fitted} x={left} y={baseline("label-mono", tickTop)} color="text.muted" />;
  });
  return {
    height: tickTop + lineHeight("label-mono"),
    tree: (
      <>
        {chart.label === "" ? null : (
          <Line
            style="label-mono"
            fitted={ctx.fit("label-mono", chart.label, w)}
            y={baseline("label-mono")}
            color="text.muted"
          />
        )}
        {columns}
        {ticks}
      </>
    ),
  };
}
