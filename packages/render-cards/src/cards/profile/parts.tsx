/** @jsxImportSource @tallied/render-cards */
// The profile card's pieces that more than one layout draws: stacking blocks, wrapping boxes into rows, the header, the
// language bar and legend with each language's mark, the trophy row and the meta line. Every gap and padding comes
// from the space scale (theme.ts's SPACE), the badge box's corners from RADIUS; badges are round-ended.
//
// Each language's mark is its logo where it has one (language-logos.ts says how each may be drawn): tinted in its chart
// color, or in black or white, or in its own colors (the original unchanged in appearance, a one-color logo's shape in
// its color, or a one-color version); the last two carry the chart color as a bar under the logo. A language with no
// logo, and Other, keep the three-dot mark, as does a full-color logo in a mode it isn't drawn in (none of its colors
// shows there, or the manifest keeps it out).

import { baseline, Line, type LinePart } from "../../card/components.tsx";
import type { CardText } from "../../card/fonts.ts";
import type { Layout, LayoutContext } from "../../card/render.tsx";
import type { CardMode, ColorRole } from "../../card/theme.ts";
import { CARD, RADIUS, SPACE, STYLES, slug, type TypeStyle } from "../../card/theme.ts";
import { jsx } from "../../jsx/jsx-runtime.ts";
import type { Child } from "../../jsx/render.ts";
import type { Fitted } from "../../text/measure.ts";
import type { LanguageLogo, LogoNode, OwnColorLogo } from "../language-logos.ts";
import { type IconShape, TROPHY_ICONS } from "../trophy-icons.ts";
import type { ProfileFigures, ShownLanguage, Texts } from "./texts.ts";

const BAR = { height: SPACE[3], gap: SPACE[1] };
const BADGE = {
  box: SPACE[6],
  icon: SPACE[4],
  padY: SPACE[1],
  padLeft: SPACE[2],
  padRight: SPACE[3],
  gap: SPACE[3],
  between: SPACE[3],
};
export const LEGEND = {
  mark: SPACE[4],
  markGap: SPACE[3],
  colGap: SPACE[4],
  rowGap: SPACE[2],
  under: SPACE[1],
  underGap: SPACE[1],
};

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

/** How a layout draws the wordmark at the header's end. */
export interface Wordmark {
  readonly style: TypeStyle;
  readonly color: ColorRole;
}

/** The login, isolated as outside text, between "@" and " · past year", cut to the width the wordmark leaves. */
export function header(ctx: LayoutContext, figures: ProfileFigures, t: Texts, w: number, wordmark: Wordmark): Layout {
  const mark = ctx.fit(wordmark.style, t.wordmark);
  const before = ctx.fit("label", t.loginBefore);
  const after = ctx.fit("label", t.loginAfter);
  const login = ctx.fit("label", figures.login, w - mark.width - SPACE[4] - before.width - after.width);
  const parts: LinePart[] = [{ fitted: before }, { fitted: login, isolate: true }, { fitted: after }];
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

/** The languages' shares as one bar, each segment its chart color; with no languages, an empty bar. */
export function bar(t: Texts, w: number): Layout {
  if (t.languages.length === 0) {
    return {
      height: BAR.height,
      tree: <rect class="fill-border-subtle" width={w} height={BAR.height} rx={BAR.height / 2} />,
    };
  }
  const room = w - BAR.gap * (t.languages.length - 1);
  let x = 0;
  const segments = t.languages.map((language) => {
    const sw = room * language.share;
    const segment = <rect class={`fill-${slug(language.color)}`} x={x} width={sw} height={BAR.height} />;
    x += sw + BAR.gap;
    return segment;
  });
  // The bar's ends are round: a clip the shape of the whole bar.
  return {
    height: BAR.height,
    tree: (
      <g clip-path="url(#language-bar)">
        <clipPath id="language-bar">
          <rect width={w} height={BAR.height} rx={BAR.height / 2} />
        </clipPath>
        {segments}
      </g>
    ),
  };
}

/** The texts the legend may fit: each language's name, and its share after a space. */
export function legendTexts(t: Texts): CardText[] {
  return t.languages.flatMap((l) => [
    { style: "figure" as const, text: l.name },
    { style: "figure" as const, text: ` ${l.percent}` },
  ]);
}

/**
 * Each language's mark and its name and share, in `columns` columns. The share is fitted first and the name takes the
 * width left, so a cut shortens the name and never hides the share.
 */
export function legend(ctx: LayoutContext, t: Texts, w: number, columns: number, mode: CardMode): Layout {
  const cell = (w - LEGEND.colGap * (columns - 1)) / columns;
  const row = lineHeight("figure");
  const rowCount = Math.ceil(t.languages.length / columns);
  const trees = t.languages.map((language, i) => {
    const x = (i % columns) * (cell + LEGEND.colGap);
    const y = Math.floor(i / columns) * (row + LEGEND.rowGap);
    const share = ctx.fit("figure", ` ${language.percent}`);
    const name = ctx.fit("figure", language.name, cell - LEGEND.mark - LEGEND.markGap - share.width);
    return (
      <g transform={`translate(${x} ${y})`}>
        {mark(language, row, mode)}
        <Line
          style="figure"
          fitted={[{ fitted: name }, { fitted: share }]}
          x={LEGEND.mark + LEGEND.markGap}
          y={baseline("figure")}
        />
      </g>
    );
  });
  return { height: rowCount * row + (rowCount - 1) * LEGEND.rowGap, tree: <>{trees}</> };
}

/** A language's mark, centred in a line `row` px tall: its logo, or the three-dot mark for a language with none and Other. */
export function mark(language: ShownLanguage, row: number, mode: CardMode): Child {
  const { logo, color } = language;
  const box = `translate(0 ${(row - LEGEND.mark) / 2}) scale(${LEGEND.mark / 24})`;
  const dots = (
    <g class={`fill-${slug(color)}`} transform={box}>
      <circle cx={5} cy={12} r={2.5} />
      <circle cx={12} cy={12} r={2.5} />
      <circle cx={19} cy={12} r={2.5} />
    </g>
  );
  if (logo === undefined) return dots;
  if (logo.color === "own") {
    // A mode the logo doesn't show in draws the three-dot mark; on auto, whichever the reader's scheme shows.
    const drawn = ownColor(logo, color, row);
    if (mode !== "auto") return drawnIn(logo, mode) ? drawn : dots;
    if (logo.onLight && logo.onDark) return drawn;
    const shows = logo.onLight ? "light" : "dark";
    return (
      <>
        <g class={`only-${shows}`}>{drawn}</g>
        <g class={`only-${shows === "light" ? "dark" : "light"}`}>{dots}</g>
      </>
    );
  }
  if (logo.color === "chart") {
    return (
      <g class={`fill-${slug(color)}`} transform={box}>
        <path d={logo.path} />
      </g>
    );
  }
  // Black or white only: the logo in those, and its chart color as a short bar under it, in the row's spare height.
  return (
    <>
      <g class="fill-mono-logo" transform={box}>
        <path d={logo.path} />
      </g>
      {underBar(color, row)}
    </>
  );
}

/** Whether a card in `mode` draws the logo: always, except a full-color one in a mode its onLight or onDark rules out. */
export function drawnIn(logo: LanguageLogo, mode: CardMode): boolean {
  if (logo.color !== "own" || mode === "auto") return true;
  return mode === "light" ? logo.onLight : logo.onDark;
}

/** A logo drawn in its own colors, with its chart color as a short bar under it. */
function ownColor(logo: OwnColorLogo, color: ColorRole, row: number): Child {
  const top = (row - LEGEND.mark) / 2;
  return (
    <>
      <g transform={`translate(0 ${top}) scale(${LEGEND.mark / logo.size})`}>{logo.art.map(logoNode)}</g>
      {underBar(color, row)}
    </>
  );
}

/** One element of a full-color logo, as the generator checked it. */
function logoNode(node: LogoNode): Child {
  const [name, attributes, children] = node;
  return jsx(name, { ...attributes, children: children.map(logoNode) });
}

/** A language's chart color as a short bar under its mark, in the row's spare height. */
function underBar(color: ColorRole, row: number): Child {
  return (
    <rect
      class={`fill-${slug(color)}`}
      y={(row + LEGEND.mark) / 2 + LEGEND.underGap}
      width={LEGEND.mark}
      height={LEGEND.under}
      rx={RADIUS.full}
    />
  );
}

function icon(id: string): Child {
  if (!Object.hasOwn(TROPHY_ICONS, id)) throw new Error(`no icon for the trophy "${id}"`);
  const shapes: readonly IconShape[] = TROPHY_ICONS[id] ?? [];
  return shapes.map((shape) =>
    "path" in shape ? (
      <path d={shape.path} />
    ) : "circle" in shape ? (
      <circle cx={shape.circle[0]} cy={shape.circle[1]} r={shape.circle[2]} />
    ) : (
      <rect x={shape.rect[0]} y={shape.rect[1]} width={shape.rect[2]} height={shape.rect[3]} rx={shape.rect[4]} />
    ),
  );
}

/** Up to three badges, each an icon in a `play` outline and the trophy's name, wrapping when the next doesn't fit. */
export function trophyRow(ctx: LayoutContext, figures: ProfileFigures, w: number): Layout {
  const height = BADGE.box + BADGE.padY * 2;
  const fixed = BADGE.padLeft + BADGE.box + BADGE.gap + BADGE.padRight;
  const names = figures.trophies.map((trophy) => ctx.fit("caption", trophy.name, w - fixed));
  const widths = names.map((name) => fixed + name.width);
  const laid = rows(widths, w, height, BADGE.between);
  const inset = (BADGE.box - BADGE.icon) / 2;
  const trees = figures.trophies.map((trophy, i) => (
    <g transform={`translate(${laid.at[i]?.x ?? 0} ${laid.at[i]?.y ?? 0})`}>
      <rect
        class="stroke-border-subtle"
        fill="none"
        x={0.5}
        y={0.5}
        width={(widths[i] ?? 0) - 1}
        height={height - 1}
        rx={(height - 1) / 2}
        stroke-width={1}
      />
      <g transform={`translate(${BADGE.padLeft} ${BADGE.padY})`}>
        <rect
          class="stroke-play"
          fill="none"
          x={0.75}
          y={0.75}
          width={BADGE.box - 1.5}
          height={BADGE.box - 1.5}
          rx={RADIUS.sm}
          stroke-width={1.5}
        />
        <g
          class="stroke-play"
          fill="none"
          stroke-width={1.75}
          stroke-linecap="round"
          stroke-linejoin="round"
          transform={`translate(${inset} ${inset}) scale(${BADGE.icon / 24})`}
        >
          {icon(trophy.id)}
        </g>
      </g>
      <Line
        style="caption"
        fitted={names[i] as Fitted}
        x={BADGE.padLeft + BADGE.box + BADGE.gap}
        y={baseline("caption", (height - lineHeight("caption")) / 2)}
      />
    </g>
  ));
  return { height: laid.height, tree: <>{trees}</> };
}

/** The meta line, under a hairline rule when `ruled`. */
export function meta(ctx: LayoutContext, t: Texts, w: number, ruled = true): Layout {
  const top = ruled ? CARD.borderWidth + SPACE[3] : 0;
  return {
    height: top + lineHeight("caption"),
    tree: (
      <>
        {ruled ? <rect class="fill-border-subtle" width={w} height={CARD.borderWidth} /> : null}
        <Line style="caption" fitted={ctx.fit("caption", t.meta, w)} y={baseline("caption", top)} color="text.muted" />
      </>
    ),
  };
}
