/** @jsxImportSource @tallied/render-cards */
// Pieces every card's layouts are built from: blocks stacked one under another, boxes wrapped into rows, the header
// (the card's title and the wordmark) and the meta line. Every gap comes from the space scale (theme.ts's SPACE).

import { baseline, Line, type LinePart } from "../../card/components.tsx";
import type { CardLayout, Layout, LayoutContext } from "../../card/render.tsx";
import { CARD, type ColorRole, SPACE, STYLES, type TypeStyle } from "../../card/theme.ts";
import type { Child } from "../../jsx/render.ts";

export const lineHeight = (style: TypeStyle) => STYLES[style].lineHeight;

/** Blocks one under another, `gap` apart. */
export function stack(blocks: readonly Layout[], gap: number): Layout {
  let y = 0;
  const trees: Child[] = [];
  for (const [i, block] of blocks.entries()) {
    if (i > 0) y += gap;
    trees.push(<g transform={`translate(0 ${y})`}>{block.tree}</g>);
    y += block.height;
  }
  return { height: y, tree: <>{trees}</> };
}

/** Empty space, `height` px tall, for a stack with no gap of its own. */
export const spacer = (height: number): Layout => ({ height, tree: null });

/** Places boxes of the given widths left to right, wrapping to a new row when one doesn't fit. */
export function rows(widths: readonly number[], w: number, height: number, gap: number) {
  let x = 0;
  let y = 0;
  const at = widths.map((bw) => {
    if (x > 0 && x + bw > w) {
      x = 0;
      y += height + gap;
    }
    const place = { x, y };
    x += bw + gap;
    return place;
  });
  return { at, height: widths.length === 0 ? 0 : y + height };
}

const WORDMARK_TEXT = "tallied";

/** How a layout draws the wordmark at the header's end: Signal's in the accent, the others' in small muted mono. */
export interface Wordmark {
  readonly style: TypeStyle;
  readonly color: ColorRole;
}

export const WORDMARKS: Readonly<Record<CardLayout, Wordmark>> = {
  signal: { style: "label", color: "accent" },
  instrument: { style: "label-mono", color: "text.muted" },
  ledger: { style: "label-mono", color: "text.muted" },
};

/** A piece of the header's title: its text, and whether it's outside text (a name) to isolate. */
export interface TitlePart {
  readonly text: string;
  readonly isolate?: boolean;
}

/**
 * The title, in the label style, and the wordmark at the end of the line. Every piece is fitted whole but the isolated
 * one, which is cut to the width the others and the wordmark leave; a title with no isolated piece is cut at its end.
 */
export function header(ctx: LayoutContext, title: readonly TitlePart[], w: number, wordmark: Wordmark): Layout {
  const mark = ctx.fit(wordmark.style, WORDMARK_TEXT);
  const room = w - mark.width - SPACE[4];
  const isolated = title.findIndex((part) => part.isolate === true);
  const fixed = title.map((part, i) => (i === isolated ? undefined : ctx.fit("label", part.text)));
  const taken = fixed.reduce((sum, fitted) => sum + (fitted?.width ?? 0), 0);
  const parts: LinePart[] =
    isolated === -1
      ? [{ fitted: ctx.fit("label", title.map((part) => part.text).join(""), room) }]
      : title.map((part, i) => ({
          fitted: fixed[i] ?? ctx.fit("label", part.text, room - taken),
          ...(i === isolated ? { isolate: true } : {}),
        }));
  const y = baseline("label");
  return {
    height: lineHeight("label"),
    tree: (
      <>
        <Line style="label" fitted={parts} y={y} />
        <Line style={wordmark.style} fitted={mark} x={w} y={y} anchor="end" color={wordmark.color} />
      </>
    ),
  };
}

/** The texts header() may fit for `title` with `wordmark`. */
export function headerTexts(title: readonly TitlePart[], wordmark: Wordmark) {
  // The title comes first: faces are named in the card in the order their texts are listed.
  return [
    ...title.map((part) => ({ style: "label" as const, text: part.text })),
    { style: "label" as const, text: title.map((part) => part.text).join("") },
    { style: wordmark.style, text: WORDMARK_TEXT },
  ];
}

/** `text` whole, and each run of its words before and after every `separator`: the pieces breaking it may draw. */
export function wordSplits(text: string, separator = " "): string[] {
  const words = text.split(separator);
  return [
    text,
    ...words.flatMap((_, n) => (n === 0 ? [] : [words.slice(0, n).join(separator), words.slice(n).join(separator)])),
  ];
}

/** The separator a meta line's parts are joined with, and where a long one may break. */
export const META_BREAK = " · ";

/** Every piece of a meta line its breaking may draw, as the card's texts must list them (metaLines). */
export function metaTexts(text: string) {
  const parts = text.split(META_BREAK);
  const runs = new Set<string>();
  for (let from = 0; from < parts.length; from++) {
    for (let to = from + 1; to <= parts.length; to++) runs.add(parts.slice(from, to).join(META_BREAK));
  }
  return [...runs].map((run) => ({ style: "caption" as const, text: run }));
}

/**
 * A meta line as the lines it's drawn on: whole when it fits; else broken at a META_BREAK onto a second line
 * (breakInTwo); else, when even its first piece won't fit on a line (a scoped card's long repo name), that piece on a
 * line of its own, cut, and the rest after it, broken the same way, so the card's own words are never pushed off.
 */
function metaLines(ctx: LayoutContext, text: string, w: number) {
  const lines = breakInTwo(ctx, "caption", text, w, META_BREAK);
  const parts = text.split(META_BREAK);
  if (lines.length > 1 || !lines[0]?.cut || parts.length < 2) return lines;
  return [
    ctx.fit("caption", parts[0] ?? "", w),
    ...breakInTwo(ctx, "caption", parts.slice(1).join(META_BREAK), w, META_BREAK),
  ];
}

/**
 * The meta line, in muted captions, under a hairline rule unless `ruled` is false. With `breaks`, a line too long for
 * `w` breaks at a META_BREAK, which is dropped (metaLines; the card's texts must list metaTexts(text)).
 */
export function meta(
  ctx: LayoutContext,
  text: string,
  w: number,
  { ruled = true, breaks = false }: { readonly ruled?: boolean; readonly breaks?: boolean } = {},
): Layout {
  const top = ruled ? CARD.borderWidth + SPACE[3] : 0;
  const lines = breaks ? metaLines(ctx, text, w) : [ctx.fit("caption", text, w)];
  return {
    height: top + lines.length * lineHeight("caption"),
    tree: (
      <>
        {ruled ? <rect class="fill-border-subtle" width={w} height={CARD.borderWidth} /> : null}
        {lines.map((line, n) => (
          <Line
            style="caption"
            fitted={line}
            y={baseline("caption", top + n * lineHeight("caption"))}
            color="text.muted"
          />
        ))}
      </>
    ),
  };
}

/**
 * `text` in `style` as one line in `w`, or, when it doesn't fit, as two, broken at the last `separator` that leaves the
 * first line whole (the second cut only if it still doesn't fit); one cut line when no break leaves the first whole.
 * Its pieces are wordSplits(text, separator), which the card's texts must list.
 */
export function breakInTwo(ctx: LayoutContext, style: TypeStyle, text: string, w: number, separator: string) {
  const whole = ctx.fit(style, text, w);
  if (!whole.cut) return [whole];
  const parts = text.split(separator);
  for (let n = parts.length - 1; n > 0; n--) {
    const first = ctx.fit(style, parts.slice(0, n).join(separator), w);
    if (!first.cut) return [first, ctx.fit(style, parts.slice(n).join(separator), w)];
  }
  return [whole];
}
