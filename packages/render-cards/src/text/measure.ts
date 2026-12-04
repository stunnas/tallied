// Measures and fits a card's text across a chain of faces. SVG has no wrapping or ellipsis, so the renderer lays text
// out itself:
//
// - Each grapheme (a user-perceived character, such as an emoji sequence or a letter with its accents) is drawn by the
//   first face in the chain that has a glyph for every code point in it, apart from the zero-width joiner and the
//   variation selectors (VS1 to VS256), which a face may draw as nothing. Consecutive graphemes for the same face form a run, shaped as one piece.
// - A grapheme no face covers is drawn by the reader's system fallback, which can't be measured, so it counts as
//   FALLBACK_EM, an assumed bound for system fallback glyphs.
// - Text that doesn't fit is cut at a grapheme boundary and ends with "…", so no emoji or accented letter is split.
//   The "…" is measured like any other text, so the faces must include it.
//
// Kerning between two runs in different faces isn't counted: a browser doesn't kern across fonts either.

import { withoutBidiControls } from "../escape.ts";
import { MAX_SHAPE_UNITS, type Shaper } from "./shape.ts";

/** The assumed width, in em, of a grapheme no embedded face covers. */
export const FALLBACK_EM = 1.5;

export const ELLIPSIS = "…";

/**
 * Code points a face may leave without a glyph: the zero-width joiner and the variation selectors VS1 to VS256. Other
 * invisible characters, such as the zero-width non-joiner, still need the face to have them.
 */
const IGNORABLE = /[\u200d\ufe00-\ufe0f\u{e0100}-\u{e01ef}]/u;

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function graphemes(text: string): string[] {
  return Array.from(segmenter.segment(text), (s) => s.segment);
}

export interface Run {
  readonly text: string;
  /** The index of the face in the chain that draws the run, or undefined for the system fallback. */
  readonly face: number | undefined;
  /** The run's width in em. */
  readonly em: number;
}

/** The code points a face must have to draw `grapheme`: all of them but joiners and variation selectors. */
export function neededCodePoints(grapheme: string): number[] {
  return [...grapheme].filter((char) => !IGNORABLE.test(char)).map((char) => char.codePointAt(0) ?? 0);
}

function faceFor(grapheme: string, faces: readonly Shaper[]): number | undefined {
  const codePoints = neededCodePoints(grapheme);
  if (codePoints.length === 0) return faces.length > 0 ? 0 : undefined;
  const index = faces.findIndex((face) => codePoints.every((cp) => face.covers(cp)));
  return index === -1 ? undefined : index;
}

/** `text` split into runs, each with the face that draws it and its width. Throws for a run over MAX_SHAPE_UNITS; fit() caps text first. */
export function runs(text: string, faces: readonly Shaper[]): Run[] {
  const groups: { text: string; face: number | undefined; count: number }[] = [];
  for (const grapheme of graphemes(text)) {
    const face = faceFor(grapheme, faces);
    const last = groups.at(-1);
    if (last !== undefined && last.face === face) {
      last.text += grapheme;
      last.count += 1;
    } else groups.push({ text: grapheme, face, count: 1 });
  }
  return groups.map(({ text: run, face, count }) => {
    if (face === undefined) return { text: run, face, em: count * FALLBACK_EM };
    const shaper = faces[face];
    if (shaper === undefined) throw new Error("unreachable: a run's face is out of the chain");
    return { text: run, face, em: shaper.shape(run).em };
  });
}

/**
 * Characters of the cursive scripts, whose letters join, so they aren't spaced out: CSS Text 3 says not to,
 * and Chromium doesn't.
 * Which characters near them a browser still spaces depends on how it splits text into runs: Chromium spaces neither
 * the letters nor the hyphens between them in an Arabic word, but does space the spaces, and part of a mixed line. So in
 * text with any of them, width() counts letter spacing only where it widens the text, which can only overstate.
 */
const CURSIVE =
  /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Nko}\p{Script=Mongolian}\p{Script=Mandaic}\p{Script=Hanifi_Rohingya}\p{Script=Phags_Pa}]/u;

/**
 * The width of `text` in px at `size` px, with `letterSpacing` px after every grapheme, as a browser applies CSS
 * letter-spacing, except that in text with a cursive script (CURSIVE) negative spacing isn't counted. Bidi controls are
 * left out, as escape.ts leaves them out of what's drawn. Throws for a run over MAX_SHAPE_UNITS; fit() caps text first.
 */
export function width(given: string, faces: readonly Shaper[], size: number, letterSpacing = 0): number {
  const text = withoutBidiControls(given);
  const shaped = runs(text, faces).reduce((sum, run) => sum + run.em, 0) * size;
  const spacing = CURSIVE.test(text) ? Math.max(letterSpacing, 0) : letterSpacing;
  return spacing === 0 ? shaped : shaped + spacing * graphemes(text).length;
}

export interface Fitted {
  /** The text as drawn: whole, or cut with "…", or empty when not even "…" fits. */
  readonly text: string;
  readonly cut: boolean;
  /** Its width in px. */
  readonly width: number;
}

/**
 * `text` as it fits in `maxWidth` px at `size` px, with `letterSpacing` as width() takes it: whole when it fits, otherwise a grapheme prefix that fits with "…"
 * after it (trailing spaces dropped before the "…"), the longest one when widths grow with the prefix, as they almost
 * always do; or nothing when not even "…" fits. Text longer than
 * MAX_SHAPE_UNITS is cut to that first, at a grapheme boundary, since no card line holds that much.
 */
export function fit(
  given: string,
  faces: readonly Shaper[],
  size: number,
  maxWidth: number,
  letterSpacing = 0,
): Fitted {
  const text = withoutBidiControls(given);
  let parts = graphemes(text);
  let capped = false;
  if (text.length > MAX_SHAPE_UNITS) {
    let units = 0;
    const kept: string[] = [];
    for (const part of parts) {
      if (units + part.length > MAX_SHAPE_UNITS - ELLIPSIS.length) break;
      kept.push(part);
      units += part.length;
    }
    parts = kept;
    capped = true;
  }
  if (!capped) {
    const whole = width(text, faces, size, letterSpacing);
    if (whole <= maxWidth) return { text, cut: false, width: whole };
  }
  const cutAt = (count: number) => `${parts.slice(0, count).join("").trimEnd()}${ELLIPSIS}`;
  const fits = (count: number) => width(cutAt(count), faces, size, letterSpacing) <= maxWidth;
  // Halving assumes a longer prefix is never narrower. Kerning can break that by a little, and then the prefix kept
  // may be a grapheme or so shorter than the longest that fits; it always fits.
  let low = 0;
  let high = parts.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (fits(mid)) low = mid;
    else high = mid - 1;
  }
  if (low === 0 && !fits(0)) return { text: "", cut: true, width: 0 };
  const fitted = cutAt(low);
  return { text: fitted, cut: true, width: width(fitted, faces, size, letterSpacing) };
}
