/** @jsxImportSource @tallied/render-cards */
// The languages as every card draws them: each with its chart color, its share, and its mark, as one bar of shares and
// as a legend. Other always takes the last chart color.
//
// Each language's mark is its logo where it has one (language-logos.ts says how each may be drawn): tinted in its chart
// color, or in black or white, or in its own colors (the original unchanged in appearance, a one-color logo's shape in
// its color, or a one-color version); the last two carry the chart color as a bar under the logo. A language with no
// logo, and Other, keep the three-dot mark, as does a full-color logo in a mode it isn't drawn in (none of its colors
// shows there, or the manifest keeps it out). A logo whose licence asks for credit puts it in the card's <metadata>.

import { baseline, Line } from "../../card/components.tsx";
import type { CardText } from "../../card/fonts.ts";
import type { Layout, LayoutContext } from "../../card/render.tsx";
import type { CardMode, ColorRole } from "../../card/theme.ts";
import { RADIUS, SPACE, slug } from "../../card/theme.ts";
import { jsx } from "../../jsx/jsx-runtime.ts";
import type { Child } from "../../jsx/render.ts";
import { LANGUAGE_LOGOS, type LanguageLogo, type LogoNode, type OwnColorLogo } from "../language-logos.ts";
import { lineHeight } from "./blocks.tsx";
import { percent } from "./words.ts";

/** The chart colors: one per language in order, and the last always Other's. */
export const LANGUAGE_COLORS: readonly ColorRole[] = ["chart.1", "chart.2", "chart.3", "chart.4", "chart.5"];

const BAR = { height: SPACE[3], gap: SPACE[1] };
export const LEGEND = {
  mark: SPACE[4],
  markGap: SPACE[3],
  colGap: SPACE[4],
  rowGap: SPACE[2],
  under: SPACE[1],
  underGap: SPACE[1],
};

/** The name core gives the languages folded together (core's OTHER_LANGUAGE). */
export const OTHER = "Other";

/** A language's chart color: Other (core's OTHER_LANGUAGE, by name) always takes the last; the rest theirs in order. */
function chartColor(name: string, index: number): ColorRole {
  const last = LANGUAGE_COLORS.length - 1;
  return LANGUAGE_COLORS[name === OTHER ? last : Math.min(index, last - 1)] ?? "chart.5";
}

export interface ShownLanguage {
  /** The name, with any trademark symbol its logo's owner requires. */
  readonly name: string;
  readonly percent: string;
  /** Name and share together, as a legend writes them. */
  readonly text: string;
  readonly share: number;
  readonly color: ColorRole;
  readonly logo: LanguageLogo | undefined;
}

/**
 * The languages a card shows, in order, each with its color and logo. A language with no share draws nothing in the
 * bar, so it's left out, and colors stay in step. Each keeps the figures it came from as `source`.
 */
export function shownLanguages<T extends { readonly name: string; readonly share: number }>(
  languages: readonly T[],
): (ShownLanguage & { readonly source: T })[] {
  return languages
    .filter((l) => l.share > 0)
    .map((l, i) => {
      const logo = Object.hasOwn(LANGUAGE_LOGOS, l.name) ? LANGUAGE_LOGOS[l.name] : undefined;
      // A trademark symbol the logo's owner requires follows the name, in the legend and the alt text alike.
      const name = `${l.name}${logo?.color === "own" ? (logo.mark ?? "") : ""}`;
      const share = percent(l.share);
      const color = chartColor(l.name, i);
      return { name, percent: share, text: `${name} ${share}`, share: l.share, color, logo, source: l };
    });
}

/** The credits the drawn logos need, each once: none for a logo shown as three dots in this card's mode. */
export function logoCredits(languages: readonly ShownLanguage[], mode: CardMode): string[] {
  return [
    ...new Set(
      languages.flatMap((l) => (l.logo?.credit === undefined || !drawnIn(l.logo, mode) ? [] : [l.logo.credit])),
    ),
  ];
}

/** The languages' shares as one bar, each segment its chart color; with no languages, an empty bar. */
export function bar(languages: readonly ShownLanguage[], w: number): Layout {
  if (languages.length === 0) {
    return {
      height: BAR.height,
      tree: <rect class="fill-border-subtle" width={w} height={BAR.height} rx={BAR.height / 2} />,
    };
  }
  const room = w - BAR.gap * (languages.length - 1);
  let x = 0;
  const segments = languages.map((language) => {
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
export function legendTexts(languages: readonly ShownLanguage[]): CardText[] {
  return languages.flatMap((l) => [
    { style: "figure" as const, text: l.name },
    { style: "figure" as const, text: ` ${l.percent}` },
  ]);
}

/**
 * Each language's mark and its name and share, in `columns` columns. The share is fitted first and the name takes the
 * width left, so a cut shortens the name and never hides the share.
 */
export function legend(
  ctx: LayoutContext,
  languages: readonly ShownLanguage[],
  w: number,
  columns: number,
  mode: CardMode,
): Layout {
  const cell = (w - LEGEND.colGap * (columns - 1)) / columns;
  const row = lineHeight("figure");
  const rowCount = Math.ceil(languages.length / columns);
  const trees = languages.map((language, i) => {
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

/**
 * A language's mark, `size` px square, centred in a line `row` px tall: its logo, or the three-dot mark for a language
 * with none and Other.
 */
export function mark(language: ShownLanguage, row: number, mode: CardMode, size: number = LEGEND.mark): Child {
  const { logo, color } = language;
  const box = `translate(0 ${(row - size) / 2}) scale(${size / 24})`;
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
    const drawn = ownColor(logo, color, row, size);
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
      {underBar(color, row, size)}
    </>
  );
}

/** Whether a card in `mode` draws the logo: always, except a full-color one in a mode its onLight or onDark rules out. */
export function drawnIn(logo: LanguageLogo, mode: CardMode): boolean {
  if (logo.color !== "own" || mode === "auto") return true;
  return mode === "light" ? logo.onLight : logo.onDark;
}

/** A logo drawn in its own colors, with its chart color as a short bar under it. */
function ownColor(logo: OwnColorLogo, color: ColorRole, row: number, size: number): Child {
  const top = (row - size) / 2;
  return (
    <>
      <g transform={`translate(0 ${top}) scale(${size / logo.size})`}>{logo.art.map(logoNode)}</g>
      {underBar(color, row, size)}
    </>
  );
}

/** One element of a full-color logo, as the generator checked it. */
function logoNode(node: LogoNode): Child {
  const [name, attributes, children] = node;
  return jsx(name, { ...attributes, children: children.map(logoNode) });
}

/** A language's chart color as a short bar under its mark, in the row's spare height. */
function underBar(color: ColorRole, row: number, size: number): Child {
  return (
    <rect
      class={`fill-${slug(color)}`}
      y={(row + size) / 2 + LEGEND.underGap}
      width={size}
      height={LEGEND.under}
      rx={RADIUS.full}
    />
  );
}
