/** @jsxImportSource @tallied/render-cards */
// Pieces every card's layout uses: a line of fitted text, and where its baseline sits.

import type { Child } from "../jsx/render.ts";
import type { Fitted } from "../text/measure.ts";
import { type ColorRole, STYLES, slug, type TypeStyle } from "./theme.ts";

/**
 * A line of fitted text, its baseline at `y`. Empty text draws nothing. The line is its own bidi paragraph
 * (`unicode-bidi: plaintext`): its direction comes from its first strong character, so a line that is a right-to-left
 * name reads in order with its "…" on its left, and one line can't reorder another. Text within a line isn't isolated:
 * a name that shares a line with other text goes in an Isolate. Fitting and measuring don't change.
 */
export function Line(props: {
  readonly style: TypeStyle;
  readonly fitted: Fitted;
  readonly x?: number;
  readonly y: number;
  readonly color?: ColorRole;
  readonly anchor?: "start" | "middle" | "end";
}): Child {
  if (props.fitted.text === "") return null;
  return (
    <text
      class={`t-${props.style} fill-${slug(props.color ?? "text.default")}`}
      x={props.x ?? 0}
      y={props.y}
      text-anchor={props.anchor === undefined || props.anchor === "start" ? undefined : props.anchor}
      unicode-bidi="plaintext"
    >
      {props.fitted.text}
    </text>
  );
}

/**
 * A name, or other outside text, inside a line with other text (`unicode-bidi: isolate`): its direction is its own, and
 * its digits and punctuation can't reorder the text around it, such as "مرحبا 123" before ": 45 stars".
 */
export function Isolate(props: { readonly children: string }): Child {
  return <tspan unicode-bidi="isolate">{props.children}</tspan>;
}

/**
 * The baseline of a line of `style` whose line box starts at `top`. A face's ascent and descent aren't read yet, so
 * this is a heuristic, not yet checked face by face: the baseline sits 80% of the font size below the half-leading.
 */
export function baseline(style: TypeStyle, top = 0): number {
  const { size, lineHeight } = STYLES[style];
  return top + (lineHeight - size) / 2 + size * 0.8;
}
