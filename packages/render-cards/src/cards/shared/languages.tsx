/** @jsxImportSource @tallied/render-cards */
// The languages as every card draws them: each with its color (language-colors.ts picks it, from the language itself or
// the preset), its share, and its mark, as one bar of shares and as a legend. Other always takes the last chart color.
//
// Each language's mark is its logo where it has one (language-logos.ts says how each may be drawn): tinted in the
// language's color, or in black or white, or in its own colors, unchanged. A language with no logo, and Other, keep the
// three-dot mark, in its color, as does a full-color logo in a mode its owner keeps it out of. With the preset's colors,
// a logo can't show which segment of the bar is its language's, so a small square in the language's color follows its
// share; with each language's own color, the logo, its row and its segment already match, so there's no square. A logo
// whose licence asks for credit puts it in the card's <metadata>.

import { baseline, Line } from "../../card/components.tsx";
import type { CardText } from "../../card/fonts.ts";
import type { CardLook, Layout, LayoutContext } from "../../card/render.tsx";
import type { CardMode } from "../../card/theme.ts";
import { SPACE } from "../../card/theme.ts";
import { jsx } from "../../jsx/jsx-runtime.ts";
import type { Child } from "../../jsx/render.ts";
import { LANGUAGE_LOGOS, type LanguageLogo, type LogoNode, type OwnColorLogo } from "../language-logos.ts";
import { lineHeight } from "./blocks.tsx";
import { CHART_ROLES, type ColorClass, languagePaints } from "./language-colors.ts";
import { percent } from "./words.ts";

/** The chart colors: one per language in order, and the last always Other's, when a card takes the preset's colors. */
export const LANGUAGE_COLORS = CHART_ROLES;

const BAR = { height: SPACE[3], gap: SPACE[1] };
export const LEGEND = { mark: SPACE[4], markGap: SPACE[3], colGap: SPACE[4], rowGap: SPACE[2] };
/** The square that shows a language's color with the preset's colors. */
export const SWATCH = { size: SPACE[3], gap: SPACE[2] };

/** The name core gives the languages folded together (core's OTHER_LANGUAGE). */
export const OTHER = "Other";

export interface ShownLanguage {
  /** The name, with any trademark symbol its logo's owner requires. */
  readonly name: string;
  readonly percent: string;
  /** Name and share together, as the alt text writes them. */
  readonly text: string;
  readonly share: number;
  /** The class suffix its marks and bar segment are painted with: `chart-2`, or `lang-1` for its own color. */
  readonly paint: string;
  /** Whether a square in its color follows its share: with the preset's colors only. */
  readonly swatch: boolean;
  readonly logo: LanguageLogo | undefined;
}

/**
 * The languages a card shows, in order, each with its color and logo, and the color classes the card's style must
 * add. A language with no share draws nothing in the bar, so it's left out. Each keeps the figures it came from as
 * `source`.
 */
export function shownLanguages<T extends { readonly name: string; readonly share: number; readonly color?: string }>(
  languages: readonly T[],
  look: CardLook,
): { readonly languages: (ShownLanguage & { readonly source: T })[]; readonly classes: readonly ColorClass[] } {
  const visible = languages.filter((l) => l.share > 0);
  const logoOf = (name: string) => (Object.hasOwn(LANGUAGE_LOGOS, name) ? LANGUAGE_LOGOS[name] : undefined);
  const { paints, classes } = languagePaints(
    visible.map((l) => ({ name: l.name, ...(l.color === undefined ? {} : { color: l.color }), logo: logoOf(l.name) })),
    look,
  );
  const swatch = (look.languageColors ?? "language") === "preset";
  return {
    classes,
    languages: visible.map((l, i) => {
      const logo = logoOf(l.name);
      // A trademark symbol the logo's owner requires follows the name, in the legend and the alt text alike.
      const name = `${l.name}${logo?.color === "own" ? (logo.mark ?? "") : ""}`;
      const share = percent(l.share);
      const paint = paints[i] ?? "chart-5";
      return { name, percent: share, text: `${name} ${share}`, share: l.share, paint, swatch, logo, source: l };
    }),
  };
}

/** The credits the drawn logos need, each once: none for a logo shown as three dots in this card's mode. */
export function logoCredits(languages: readonly ShownLanguage[], mode: CardMode): string[] {
  return [
    ...new Set(
      languages.flatMap((l) => (l.logo?.credit === undefined || !drawnIn(l.logo, mode) ? [] : [l.logo.credit])),
    ),
  ];
}

/** The languages' shares as one bar, each segment its language's color; with no languages, an empty bar. */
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
    const segment = <rect class={`fill-${language.paint}`} x={x} width={sw} height={BAR.height} />;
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

/** The room a language's square takes after the text before it, or none without one. */
export const swatchRoom = (language: ShownLanguage) => (language.swatch ? SWATCH.gap + SWATCH.size : 0);

/** A language's square at `x`, centred in a line `row` px tall, or nothing when it has none. */
export function swatch(language: ShownLanguage, x: number, row: number): Child {
  if (!language.swatch) return null;
  return (
    <rect
      class={`fill-${language.paint}`}
      x={x + SWATCH.gap}
      y={(row - SWATCH.size) / 2}
      width={SWATCH.size}
      height={SWATCH.size}
    />
  );
}

/**
 * Each language's mark, its name and share, and its square where it has one, in `columns` columns. The share is
 * fitted first and the name takes the width left, so a cut shortens the name and never hides the share.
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
  const start = LEGEND.mark + LEGEND.markGap;
  const trees = languages.map((language, i) => {
    const x = (i % columns) * (cell + LEGEND.colGap);
    const y = Math.floor(i / columns) * (row + LEGEND.rowGap);
    const share = ctx.fit("figure", ` ${language.percent}`);
    const name = ctx.fit("figure", language.name, cell - start - share.width - swatchRoom(language));
    return (
      <g transform={`translate(${x} ${y})`}>
        {mark(language, row, mode)}
        <Line style="figure" fitted={[{ fitted: name }, { fitted: share }]} x={start} y={baseline("figure")} />
        {swatch(language, start + name.width + share.width, row)}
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
  const { logo, paint } = language;
  const box = `translate(0 ${(row - size) / 2}) scale(${size / 24})`;
  const dots = (
    <g class={`fill-${paint}`} transform={box}>
      <circle cx={5} cy={12} r={2.5} />
      <circle cx={12} cy={12} r={2.5} />
      <circle cx={19} cy={12} r={2.5} />
    </g>
  );
  if (logo === undefined) return dots;
  if (logo.color === "own") {
    // A mode the logo's owner keeps it out of draws the three-dot mark; on auto, whichever the reader's scheme shows.
    const drawn = ownColor(logo, row, size);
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
      <g class={`fill-${paint}`} transform={box}>
        <path d={logo.path} />
      </g>
    );
  }
  // Black or white only: the logo in those.
  return (
    <g class="fill-mono-logo" transform={box}>
      <path d={logo.path} />
    </g>
  );
}

/** Whether a card in `mode` draws the logo: always, except a full-color one in a mode its owner keeps it out of. */
export function drawnIn(logo: LanguageLogo, mode: CardMode): boolean {
  if (logo.color !== "own" || mode === "auto") return true;
  return mode === "light" ? logo.onLight : logo.onDark;
}

/** A logo drawn in its own colors, unchanged. */
function ownColor(logo: OwnColorLogo, row: number, size: number): Child {
  const top = (row - size) / 2;
  return <g transform={`translate(0 ${top}) scale(${size / logo.size})`}>{logo.art.map(logoNode)}</g>;
}

/** One element of a full-color logo, as the generator checked it. */
function logoNode(node: LogoNode): Child {
  const [name, attributes, children] = node;
  return jsx(name, { ...attributes, children: children.map(logoNode) });
}
