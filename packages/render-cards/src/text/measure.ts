// Measures and fits a card's text across a chain of faces. SVG has no wrapping or ellipsis, so the renderer lays text
// out itself:
//
// - Each grapheme (a user-perceived character, such as an emoji sequence or a letter with its accents) is drawn by the
//   first face in the chain that has a glyph for every code point in it, apart from joiners and variation selectors,
//   which a face may draw as nothing. Consecutive graphemes for the same face form a run, shaped as one piece.
// - A grapheme no face covers is drawn by the reader's system fallback, which can't be measured, so it counts as
//   FALLBACK_EM, an assumed bound for system fallback glyphs.
// - Text that doesn't fit is cut at a grapheme boundary and ends with "…", so no emoji or accented letter is split.
//   The "…" is measured like any other text, so the faces must include it.
//
// Kerning between two runs in different faces isn't counted: a browser doesn't kern across fonts either.

import type { Shaper } from "./shape.ts";

/** The assumed width, in em, of a grapheme no embedded face covers. */
export const FALLBACK_EM = 1.5;

export const ELLIPSIS = "…";

/** Code points a face may leave without a glyph: the zero-width joiner and the variation selectors. */
const IGNORABLE = /[‍︀-️]/u;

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

function faceFor(grapheme: string, faces: readonly Shaper[]): number | undefined {
  const codePoints = [...grapheme].filter((char) => !IGNORABLE.test(char)).map((char) => char.codePointAt(0) ?? 0);
  if (codePoints.length === 0) return faces.length > 0 ? 0 : undefined;
  const index = faces.findIndex((face) => codePoints.every((cp) => face.covers(cp)));
  return index === -1 ? undefined : index;
}

/** `text` split into runs, each with the face that draws it and its width. */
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

/** The width of `text` in px at `size` px. */
export function width(text: string, faces: readonly Shaper[], size: number): number {
  return runs(text, faces).reduce((sum, run) => sum + run.em, 0) * size;
}

export interface Fitted {
  /** The text as drawn: whole, or cut with "…", or empty when not even "…" fits. */
  readonly text: string;
  readonly cut: boolean;
  /** Its width in px. */
  readonly width: number;
}

/**
 * `text` as it fits in `maxWidth` px at `size` px: whole when it fits, otherwise the longest grapheme prefix that fits
 * with "…" after it (trailing spaces dropped before the "…").
 */
export function fit(text: string, faces: readonly Shaper[], size: number, maxWidth: number): Fitted {
  const whole = width(text, faces, size);
  if (whole <= maxWidth) return { text, cut: false, width: whole };
  const parts = graphemes(text);
  const cutAt = (count: number) => `${parts.slice(0, count).join("").trimEnd()}${ELLIPSIS}`;
  // The longest prefix that fits, found by halving, then confirmed one grapheme at a time, since kerning can make
  // a longer prefix narrower than a shorter one by a little.
  let low = 0;
  let high = parts.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (width(cutAt(mid), faces, size) <= maxWidth) low = mid;
    else high = mid - 1;
  }
  for (let count = low; count >= 0; count--) {
    const candidate = cutAt(count);
    const candidateWidth = width(candidate, faces, size);
    if (candidateWidth <= maxWidth) return { text: candidate, cut: true, width: candidateWidth };
  }
  return { text: "", cut: true, width: 0 };
}
