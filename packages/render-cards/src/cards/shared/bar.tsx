/** @jsxImportSource @tallied/render-cards */
// A segmented bar, as the Languages bar and the Pull requests, Commit style and Projects cards draw it: one segment per
// part, each its share of the width (but at least SEGMENT_LEAST, or an outline's outlineLeast, taken from the largest,
// so a tiny share still shows),
// filled in its own paint or, where a part asks, outlined in it, a gap between them, and round ends. Filled segments get
// their round ends from a clip the shape of the whole bar; an outlined one is drawn as its own path, square where it
// meets a neighbour and round at the bar's end, so its stroke isn't cut. With nothing to show, the bar is an outline in
// the subtle border color, the only part of a bar drawn in that role, so it can't be taken for a filled bar in a preset
// where a segment's color and the border are close (High contrast). Sizes come from the space scale.
//
// barWithLegend() draws the bar with a legend under it, a swatch and a text for each part, as the Pull requests, Commit
// style and Projects cards show it.

import { baseline, Line } from "../../card/components.tsx";
import type { Layout, LayoutContext } from "../../card/render.tsx";
import { CARD, SPACE } from "../../card/theme.ts";
import type { Child } from "../../jsx/render.ts";
import { lineHeight, rows, stack } from "./blocks.tsx";

export const BAR = { height: SPACE[3], gap: SPACE[1] };

/**
 * A part of the bar: its share of the whole, from 0 to 1, the class suffix it's painted with (`accent`), and whether it's
 * drawn as an outline in that paint rather than filled with it, so it differs from its neighbours by shape too.
 */
export interface BarPart {
  readonly share: number;
  readonly paint: string;
  readonly outline?: boolean;
}

/** `parts` across `w`, clipped by a clip path named `id`, which must be unique in the card. */
export function segmentedBar(parts: readonly BarPart[], w: number, id: string): Layout {
  const shown = parts.filter((part) => part.share > 0);
  if (shown.length === 0) {
    return { height: BAR.height, tree: outlineRect("border-subtle", 0, 0, w, BAR.height, BAR.height / 2) };
  }
  const room = w - BAR.gap * (shown.length - 1);
  const widths = leastWidths(
    shown.map((part) => room * part.share),
    shown.map((part, i) => (part.outline === true ? outlineLeast(i === 0, i === shown.length - 1) : SEGMENT_LEAST)),
  );
  let x = 0;
  const filled: Child[] = [];
  const outlined: Child[] = [];
  shown.forEach((part, i) => {
    const sw = widths[i] ?? 0;
    if (part.outline === true) {
      outlined.push(outlinePath(part.paint, x, sw, i === 0, i === shown.length - 1));
    } else {
      filled.push(<rect class={`fill-${part.paint}`} x={x} width={sw} height={BAR.height} />);
    }
    x += sw + BAR.gap;
  });
  return {
    height: BAR.height,
    tree: (
      <>
        <g clip-path={`url(#${id})`}>
          <clipPath id={id}>
            <rect width={w} height={BAR.height} rx={BAR.height / 2} />
          </clipPath>
          {filled}
        </g>
        {outlined}
      </>
    ),
  };
}

/** The least a shown filled segment is drawn: wide enough to see. */
export const SEGMENT_LEAST = SPACE[2];
/**
 * The least an outlined segment is drawn: room for each round end it has (at the bar's start or end) and its stroke on
 * both sides, so its path never folds back on itself and its stroke stays inside it. With both ends round, the bar's
 * height; with one, half of it and a stroke; with none, two strokes.
 */
function outlineLeast(roundStart: boolean, roundEnd: boolean): number {
  const rounds = Number(roundStart) + Number(roundEnd);
  return rounds === 2 ? BAR.height : rounds === 1 ? BAR.height / 2 + CARD.borderWidth : CARD.borderWidth * 2;
}

/**
 * `widths` with any under its `least` raised to it, the difference taken from the largest. It assumes the bar has room
 * for every shown segment's least width, as a card's bar does: the largest never goes under its own least.
 */
function leastWidths(widths: readonly number[], least: readonly number[]): number[] {
  const out = [...widths];
  const short = out.reduce((sum, sw, i) => sum + Math.max(0, (least[i] ?? 0) - sw), 0);
  if (short === 0 || out.length < 2) return out;
  const largest = out.indexOf(Math.max(...out));
  return out.map((sw, i) => {
    const min = least[i] ?? 0;
    return i === largest ? Math.max(min, sw - short) : Math.max(min, sw);
  });
}

/**
 * An outlined segment from `x`, `sw` wide: a path whose stroke sits inside the segment, with a round end where it's the
 * bar's first or last segment (`roundStart`, `roundEnd`) and a square one where it meets a neighbour.
 */
function outlinePath(paint: string, x: number, sw: number, roundStart: boolean, roundEnd: boolean): Child {
  const inset = CARD.borderWidth / 2;
  const [x0, x1, y0, y1] = [x + inset, x + sw - inset, inset, BAR.height - inset];
  const r = (y1 - y0) / 2;
  const start = roundStart ? r : 0;
  const end = roundEnd ? r : 0;
  const d = [
    `M${x0 + start} ${y0}`,
    `H${x1 - end}`,
    roundEnd ? `A${r} ${r} 0 0 1 ${x1 - end} ${y1}` : `V${y1}`,
    `H${x0 + start}`,
    roundStart ? `A${r} ${r} 0 0 1 ${x0 + start} ${y0}` : `V${y0}`,
    "Z",
  ].join("");
  return <path class={`stroke-${paint}`} fill="none" stroke-width={CARD.borderWidth} d={d} />;
}

/**
 * A `w` by `h` rectangle at (`x`, `y`) outlined in `paint`, its stroke drawn inside it, so an outline and a fill of the
 * same size line up; `rx` rounds its corners (from the rectangle's edge, the stroke's corners follow).
 */
export function outlineRect(
  paint: string,
  x: number,
  y: number,
  w: number,
  h: number,
  rx = 0,
  stroke: number = CARD.borderWidth,
): Child {
  const inset = stroke / 2;
  return (
    <rect
      class={`stroke-${paint}`}
      fill="none"
      stroke-width={stroke}
      x={x + inset}
      y={y + inset}
      width={Math.max(0, w - stroke)}
      height={Math.max(0, h - stroke)}
      {...(rx > 0 ? { rx: Math.max(0, rx - inset) } : {})}
    />
  );
}

/** A part of the bar with the text its legend entry says: "Merged 88", "Feat 34%". */
export interface LabelledPart extends BarPart {
  readonly text: string;
}

/** The texts barWithLegend() fits. */
export function barLegendTexts(parts: readonly LabelledPart[]) {
  return parts.map(({ text }) => ({ style: "label-mono" as const, text }));
}

/**
 * `parts` as a segmented bar (clipped by `id`) with a legend under it: a swatch for each part, filled or outlined as its
 * segment is, and its text, wrapping when they don't fit. A part with no share still has its entry ("Closed 0"); with
 * no parts at all, the empty bar alone.
 */
export function barWithLegend(ctx: LayoutContext, parts: readonly LabelledPart[], w: number, id: string): Layout {
  if (parts.length === 0) return segmentedBar(parts, w, id);
  return stack([segmentedBar(parts, w, id), legend(ctx, parts, w)], SPACE[3]);
}

const SWATCH = SPACE[3];

function legend(ctx: LayoutContext, parts: readonly LabelledPart[], w: number): Layout {
  const height = lineHeight("label-mono");
  const y = (height - SWATCH) / 2;
  const items = parts.map((part) => {
    const fitted = ctx.fit("label-mono", part.text, w - SWATCH - SPACE[2]);
    return {
      width: SWATCH + SPACE[2] + fitted.width,
      tree: (
        <>
          {part.outline === true ? (
            outlineRect(part.paint, 0, y, SWATCH, SWATCH)
          ) : (
            <rect class={`fill-${part.paint}`} y={y} width={SWATCH} height={SWATCH} />
          )}
          <Line style="label-mono" fitted={fitted} x={SWATCH + SPACE[2]} y={baseline("label-mono")} />
        </>
      ),
    };
  });
  const laid = rows(
    items.map((item) => item.width),
    w,
    height,
    SPACE[4],
  );
  return {
    height: laid.height,
    tree: (
      <>
        {items.map((item, i) => (
          <g transform={`translate(${laid.at[i]?.x ?? 0} ${laid.at[i]?.y ?? 0})`}>{item.tree}</g>
        ))}
      </>
    ),
  };
}
