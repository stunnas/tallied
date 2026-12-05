/** @jsxImportSource @tallied/render-cards */
// The languages as every card draws them: each with its color (language-colors.ts picks it, from the language itself or
// the preset, or as tallied.yml picks it), its share, and its mark, as one bar of shares and as a legend.
//
// Each language's mark is what the look's languageMarks names. With "logo" (the default) it's the language's logo where
// it has one, drawn as logoDrawing says: tinted in the language's color, or in black or white, or in its own colors,
// unchanged; a language with no logo, Other, and one whose logo's licence forbids the recoloring asked (logoDrawing's
// "none"), keep the three-dot mark in its color. With "square", every language
// is marked by a square in its color, and no logo is drawn. A logo whose licence asks for credit puts it in the card's
// <metadata>: its one-color version's credit where that's what's drawn.

import { baseline, Line } from "../../card/components.tsx";
import type { CardText } from "../../card/fonts.ts";
import type { CardLook, Layout, LayoutContext } from "../../card/render.tsx";
import type { CardMode, ExtraColor } from "../../card/theme.ts";
import { SPACE } from "../../card/theme.ts";
import { jsx } from "../../jsx/jsx-runtime.ts";
import type { Child } from "../../jsx/render.ts";
import { LANGUAGE_LOGOS, type LanguageLogo, type LogoNode, type OwnColorLogo } from "../language-logos.ts";
import { lineHeight } from "./blocks.tsx";
import { CHART_ROLES, colorSource, languagePaints } from "./language-colors.ts";
import { percent } from "./words.ts";

/**
 * The chart colors: one per language in order, and the last Other's, when a card takes the preset's colors
 * (language-colors.ts says how picked colors change that).
 */
export const LANGUAGE_COLORS = CHART_ROLES;

const BAR = { height: SPACE[3], gap: SPACE[1] };
export const LEGEND = { mark: SPACE[4], markGap: SPACE[3], colGap: SPACE[4], rowGap: SPACE[2] };

export { OTHER } from "./language-colors.ts";

export interface ShownLanguage {
  /** The name, with any trademark symbol its logo's owner requires. */
  readonly name: string;
  readonly percent: string;
  /** Name and share together, as the alt text writes them. */
  readonly text: string;
  readonly share: number;
  /** The class suffix its marks and bar segment are painted with: `chart-2`, or `lang-1` for its own color. */
  readonly paint: string;
  /** Whether its mark is a square in its color, as the look's languageMarks asks. */
  readonly square: boolean;
  /**
   * The logo its mark draws; undefined for one with none, Other, one whose logo's licence forbids the recoloring asked,
   * and every language when the marks are squares.
   */
  readonly logo: LanguageLogo | undefined;
  /** How its logo is drawn (logoDrawing); "tint" for a language with no logo, which draws nothing from it. */
  readonly drawing: LogoDrawing;
}

/** How a logo is drawn: in its own colors, in black or white, or tinted in its language's color. */
export type LogoDrawing = "own" | "mono" | "tint";

/**
 * How a card draws `logo`, as language-logos.ts says its owner allows and the look asks:
 * - every logo tinted in its language's color when the look's languageLogos is "recolor", against some owners' rules,
 *   and a logo whose language's color tallied.yml picks (`colorChosen`), so the legend shows the picked color;
 * - otherwise one its owner lets cards tint, tinted; one its owner allows only in black or white, in those;
 * - and one its owner asks not be recolored in its own colors, except on a card that takes the preset's colors
 *   (colorSource), whose palette is its point, where its one-color shape is drawn in black or white;
 * - and "none" where the drawing asked would recolor a logo its licence keeps unaltered (`neverRecolor`): the card
 *   draws the three-dot mark instead.
 */
export function logoDrawing(logo: LanguageLogo, look: CardLook, colorChosen = false): LogoDrawing | "none" {
  const drawing = askedDrawing(logo, look, colorChosen);
  // A logo a licence forbids recoloring isn't drawn where it would be: the three-dot mark is, instead.
  return logo.color === "own" && logo.neverRecolor === true && drawing !== "own" ? "none" : drawing;
}

function askedDrawing(logo: LanguageLogo, look: CardLook, colorChosen: boolean): LogoDrawing {
  if (look.languageLogos === "recolor" || colorChosen || logo.color === "chart") return "tint";
  if (logo.color === "mono") return "mono";
  return colorSource(look) === "preset" ? "mono" : "own";
}

/**
 * The languages a card shows, in order, each with its color and logo, and the color classes the card's style must
 * add. A language with no share draws nothing in the bar, so it's left out. Each keeps the figures it came from as
 * `source`.
 */
export function shownLanguages<
  T extends { readonly name: string; readonly share: number; readonly color?: string; readonly colorChosen?: true },
>(
  languages: readonly T[],
  look: CardLook,
): { readonly languages: (ShownLanguage & { readonly source: T })[]; readonly classes: readonly ExtraColor[] } {
  const visible = languages.filter((l) => l.share > 0);
  const square = look.languageMarks === "square";
  // Each language's logo and how it's drawn: none with square marks, or where a licence forbids the recoloring asked.
  const drawn = visible.map((l) => {
    const logo = square || !Object.hasOwn(LANGUAGE_LOGOS, l.name) ? undefined : LANGUAGE_LOGOS[l.name];
    const drawing = logo === undefined ? "none" : logoDrawing(logo, look, l.colorChosen === true);
    return drawing === "none" ? { logo: undefined, drawing: "tint" as const } : { logo, drawing };
  });
  const { paints, classes } = languagePaints(
    visible.map((l, i) => ({
      name: l.name,
      ...(l.color === undefined ? {} : { color: l.color }),
      ...(l.colorChosen === true ? { colorChosen: true as const } : {}),
      logo: drawn[i]?.logo,
    })),
    look,
  );
  return {
    classes,
    languages: visible.map((l, i) => {
      const { logo, drawing } = drawn[i] ?? { logo: undefined, drawing: "tint" as const };
      // A trademark symbol the logo's owner requires follows the name, in the legend and the alt text alike.
      const name = `${l.name}${logo?.color === "own" ? (logo.mark ?? "") : ""}`;
      const share = percent(l.share);
      const paint = paints[i] ?? "chart-5";
      return {
        name,
        percent: share,
        text: `${name} ${share}`,
        share: l.share,
        paint,
        square,
        logo,
        drawing,
        source: l,
      };
    }),
  };
}

/** The credits the drawn logos need, each once: none for a logo shown as three dots in this card's mode. */
export function logoCredits(languages: readonly ShownLanguage[], mode: CardMode): string[] {
  return [
    ...new Set(
      languages.flatMap((l) => {
        const credit = creditOf(l);
        return credit === undefined || !drawnIn(l, mode) ? [] : [credit];
      }),
    ),
  ];
}

/** The credit a language's logo needs as drawn: its one-color version's when that's what's drawn. */
function creditOf({ logo, drawing }: ShownLanguage): string | undefined {
  if (logo?.color === "own" && drawing !== "own") return logo.shapeCredit ?? logo.credit;
  return logo?.credit;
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
  const start = LEGEND.mark + LEGEND.markGap;
  const trees = languages.map((language, i) => {
    const x = (i % columns) * (cell + LEGEND.colGap);
    const y = Math.floor(i / columns) * (row + LEGEND.rowGap);
    const share = ctx.fit("figure", ` ${language.percent}`);
    const name = ctx.fit("figure", language.name, cell - start - share.width);
    return (
      <g transform={`translate(${x} ${y})`}>
        {mark(language, row, mode)}
        <Line style="figure" fitted={[{ fitted: name }, { fitted: share }]} x={start} y={baseline("figure")} />
      </g>
    );
  });
  return { height: rowCount * row + (rowCount - 1) * LEGEND.rowGap, tree: <>{trees}</> };
}

/**
 * A language's mark, `size` px square, centred in a line `row` px tall: a square in its color when the look's
 * languageMarks is `square`; otherwise its logo, or the three-dot mark for a language
 * with none and Other.
 */
export function mark(language: ShownLanguage, row: number, mode: CardMode, size: number = LEGEND.mark): Child {
  const { logo, paint } = language;
  if (language.square) {
    // A square two-thirds the mark's size, centred where the logo would be; its side and inset are whole pixels.
    const side = Math.round((size * 2) / 3);
    const inset = Math.floor((size - side) / 2);
    return <rect class={`fill-${paint}`} x={inset} y={(row - size) / 2 + inset} width={side} height={side} />;
  }
  const box = `translate(0 ${(row - size) / 2}) scale(${size / 24})`;
  const dots = (
    <g class={`fill-${paint}`} transform={box}>
      <circle cx={5} cy={12} r={2.5} />
      <circle cx={12} cy={12} r={2.5} />
      <circle cx={19} cy={12} r={2.5} />
    </g>
  );
  if (logo === undefined) return dots;
  if (logo.color === "own" && language.drawing === "own") {
    // A mode the manifest's `only` keeps the logo out of draws the three-dot mark; on auto, whichever the scheme shows.
    const drawn = ownColor(logo, row, size);
    if (mode !== "auto") return drawnIn(language, mode) ? drawn : dots;
    if (logo.onLight && logo.onDark) return drawn;
    const shows = logo.onLight ? "light" : "dark";
    return (
      <>
        <g class={`only-${shows}`}>{drawn}</g>
        <g class={`only-${shows === "light" ? "dark" : "light"}`}>{dots}</g>
      </>
    );
  }
  // Otherwise its one-color shape: tinted in the language's color, or black or white.
  const shape = logo.color === "own" ? logo.shape : { size: 24, nodes: [["path", { d: logo.path }, []] as const] };
  const fill = language.drawing === "mono" ? "mono-logo" : paint;
  return (
    <g class={`fill-${fill}`} transform={`translate(0 ${(row - size) / 2}) scale(${size / shape.size})`}>
      {shape.nodes.map(logoNode)}
    </g>
  );
}

/**
 * Whether a card in `mode` draws the language's logo: always, except one drawn in its own colors in a mode the
 * manifest's `only` rules out.
 */
export function drawnIn(language: ShownLanguage, mode: CardMode): boolean {
  const { logo } = language;
  if (logo?.color !== "own" || language.drawing !== "own" || mode === "auto") return true;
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
