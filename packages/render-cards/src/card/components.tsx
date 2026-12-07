/** @jsxImportSource @tallied/render-cards */
// Pieces every card's layout uses: a line of fitted text, which may hold isolated names, and where its baseline sits.

import type { Child } from "../jsx/render.ts";
import type { Fitted } from "../text/measure.ts";
import { type ColorRole, STYLES, slug, type TypeStyle } from "./theme.ts";

/**
 * One piece of a line made of several: fitted text, whether it's a name to isolate, and optionally its own color role. An isolated piece is its own bidi
 * paragraph (`unicode-bidi: plaintext`, which isolates it and takes its direction from its first strong character), so
 * its digits and punctuation can't reorder the pieces around it, such as "مرحبا 123" before ": 45 stars", and a cut
 * right-to-left name keeps its "…" on its left. The "…" is part of the fitted text, so it stays inside, in the same text.
 */
export interface LinePart {
  readonly fitted: Fitted;
  readonly isolate?: boolean;
  /** A color role for this piece alone, over the line's own. */
  readonly color?: ColorRole;
}

/**
 * A line of fitted text, its baseline at `y`: one Fitted, or pieces each fitted on its own (a layout fits the fixed
 * pieces first and gives a name the width left), whose widths add up. Empty text draws nothing. The line is its own
 * bidi paragraph (`unicode-bidi: plaintext`): its direction comes from its first strong character, so a line that is a
 * right-to-left name reads in order with its "…" on its left, and one line can't reorder another. Fitting and
 * measuring don't change.
 */
export function Line(props: {
  readonly style: TypeStyle;
  readonly fitted: Fitted | readonly LinePart[];
  readonly x?: number;
  readonly y: number;
  readonly color?: ColorRole;
  readonly anchor?: "start" | "middle" | "end";
}): Child {
  const parts: readonly LinePart[] = "text" in props.fitted ? [{ fitted: props.fitted }] : props.fitted;
  const shown = parts.filter((part) => part.fitted.text !== "");
  if (shown.length === 0) return null;
  return (
    <text
      class={`t-${props.style} fill-${slug(props.color ?? "text.default")}`}
      x={props.x ?? 0}
      y={props.y}
      text-anchor={props.anchor === undefined || props.anchor === "start" ? undefined : props.anchor}
      unicode-bidi="plaintext"
    >
      {shown.map((part) =>
        part.isolate === true || part.color !== undefined ? (
          <tspan
            {...(part.isolate === true ? { "unicode-bidi": "plaintext" } : {})}
            {...(part.color === undefined ? {} : { class: `fill-${slug(part.color)}` })}
          >
            {part.fitted.text}
          </tspan>
        ) : (
          part.fitted.text
        ),
      )}
    </text>
  );
}

/**
 * The baseline of a line of `style` whose line box starts at `top`. A face's ascent and descent aren't read yet, so
 * this is a heuristic, not yet checked face by face: the baseline sits 80% of the font size below the half-leading.
 */
export function baseline(style: TypeStyle, top = 0): number {
  const { size, lineHeight } = STYLES[style];
  return top + (lineHeight - size) / 2 + size * 0.8;
}
