// The Tallied mark's drawing in a 64 by 64 view box: the square, three tally strokes and a t, the strike across them
// and the full stop after the t. This is the mark's full cut: the design draws it from 32px up, a heavier
// two-stroke cut at 24px and under, and either between. The header draws it at the token file's dashboard.mark-size,
// which build.test.ts keeps above 24px; the tab icon is this cut too, as the design's icon.svg is.
// The header (app.tsx), the tab icon (scripts/build.ts) and the setup command's App logos
// (packages/create-tallied/src/logo.ts, which refuses a t of any other shape than this one) share this geometry, so
// their shapes can't drift; each paints it itself in the dashboard mark colors: the strokes and the t in mark-stroke,
// the strike and the stop in mark-strike. build.test.ts checks the icon's paint and that the header's color classes are built.

export const MARK = {
  viewBox: "0 0 64 64",
  square: { x: 0, y: 0, size: 64, radius: 15 },
  stroke: { d: "M34.22 15.72v22.2a6.66 6.66 0 0 0 6.66 6.66h.74", width: 3.7 },
  tallies: {
    width: 3.7,
    lines: [
      [14.98, 17.94, 14.98, 45.32],
      [21.27, 17.94, 21.27, 45.32],
      [27.56, 17.94, 27.56, 45.32],
    ],
  },
  strike: { line: [10.54, 39.4, 44.58, 24.6], width: 4.44 },
  stop: { cx: 49.02, cy: 42.73, r: 2.96 },
} as const;
