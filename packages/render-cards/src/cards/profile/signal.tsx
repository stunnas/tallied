/** @jsxImportSource @tallied/render-cards */
// The profile card in the Signal layout, as its approved design draws it: a header with the login and the wordmark, the
// hero number (commits in the past year), pills for PRs merged, reviews and the current streak, the languages as a bar
// and a legend, an optional row of up to three trophies, and a meta line under a rule. Narrow, it's one column; wide,
// the hero sits left of the pills, bar and legend, with the trophies and the meta line under both. With trophies shown,
// the streak pill drops its play-colored outline, so the badges are the card's one play color. Pills are round-ended,
// and the wide card's hero column is a fixed width (WIDE_HERO).

import { baseline, Line } from "../../card/components.tsx";
import type { CardText } from "../../card/fonts.ts";
import type { CardLook, Layout, LayoutContext } from "../../card/render.tsx";
import { SPACE } from "../../card/theme.ts";
import type { Fitted } from "../../text/measure.ts";
import { header, headerTexts, lineHeight, meta, rows, stack, WORDMARKS } from "../shared/blocks.tsx";
import { bar, legend, legendTexts } from "../shared/languages.tsx";
import type { ProfileFigures, Texts } from "./texts.ts";
import { trophyRow } from "./trophies.tsx";

const GAP = SPACE[4];
const PILL = { padX: SPACE[3], padY: SPACE[2], gap: SPACE[3] };
/** The wide card's hero column, wide enough for a six-digit count at the hero size. */
const WIDE_HERO = 260;

export function signalTexts(t: Texts): CardText[] {
  return [
    ...headerTexts(t.title, WORDMARKS.signal),
    { style: "hero-figure", text: t.hero },
    { style: "caption", text: t.heroCaption },
    ...t.pills.map((p) => ({ style: "caption" as const, text: p.text })),
    ...legendTexts(t.languages),
  ];
}

export function signal(ctx: LayoutContext, figures: ProfileFigures, t: Texts, look: CardLook): Layout {
  return look.width === "wide" ? wide(ctx, figures, t, look) : narrow(ctx, figures, t, look);
}

function narrow(ctx: LayoutContext, figures: ProfileFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const blocks = [header(ctx, t.title, w, WORDMARKS.signal), hero(ctx, t, w), pills(ctx, t, w), bar(t.languages, w)];
  if (t.languages.length > 0) blocks.push(legend(ctx, t.languages, w, 2, look.mode));
  if (figures.trophies.length > 0) blocks.push(trophyRow(ctx, figures, w));
  blocks.push(meta(ctx, t.meta, w));
  return stack(blocks, GAP);
}

function wide(ctx: LayoutContext, figures: ProfileFigures, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const columnX = WIDE_HERO + SPACE[6];
  const right = w - columnX;
  const column = stack(
    [
      pills(ctx, t, right),
      bar(t.languages, right),
      ...(t.languages.length > 0 ? [legend(ctx, t.languages, right, 3, look.mode)] : []),
    ],
    SPACE[4],
  );
  const left = hero(ctx, t, WIDE_HERO);
  const height = Math.max(left.height, column.height);
  const middle: Layout = {
    height,
    tree: (
      <>
        <g transform={`translate(0 ${(height - left.height) / 2})`}>{left.tree}</g>
        <g transform={`translate(${columnX} ${(height - column.height) / 2})`}>{column.tree}</g>
      </>
    ),
  };
  const blocks = [header(ctx, t.title, w, WORDMARKS.signal), middle];
  if (figures.trophies.length > 0) blocks.push(trophyRow(ctx, figures, w));
  blocks.push(meta(ctx, t.meta, w));
  return stack(blocks, GAP);
}

function hero(ctx: LayoutContext, t: Texts, w: number): Layout {
  const top = lineHeight("hero-figure") + SPACE[2];
  return {
    height: top + lineHeight("caption"),
    tree: (
      <>
        <Line style="hero-figure" fitted={ctx.fit("hero-figure", t.hero, w)} y={baseline("hero-figure")} />
        <Line
          style="caption"
          fitted={ctx.fit("caption", t.heroCaption, w)}
          y={baseline("caption", top)}
          color="text.muted"
        />
      </>
    ),
  };
}

function pills(ctx: LayoutContext, t: Texts, w: number): Layout {
  const height = lineHeight("caption") + PILL.padY * 2;
  const fitted = t.pills.map((p) => ctx.fit("caption", p.text, w - PILL.padX * 2));
  const widths = fitted.map((f) => f.width + PILL.padX * 2);
  const laid = rows(widths, w, height, PILL.gap);
  const trees = t.pills.map((pill, i) => (
    <g transform={`translate(${laid.at[i]?.x ?? 0} ${laid.at[i]?.y ?? 0})`}>
      <rect
        class={`fill-accent-soft${pill.outlined ? " stroke-play" : ""}`}
        width={widths[i]}
        height={height}
        rx={height / 2}
        stroke-width={pill.outlined ? 1 : undefined}
      />
      <Line
        style="caption"
        fitted={fitted[i] as Fitted}
        x={PILL.padX}
        y={baseline("caption", PILL.padY)}
        color="accent-ink"
      />
    </g>
  ));
  return { height: laid.height, tree: <>{trees}</> };
}
