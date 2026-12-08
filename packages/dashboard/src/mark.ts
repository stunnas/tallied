// The Tallied mark's drawing in a 64 by 64 view box: the square, two tally strokes and a t, the coral strike across
// them and the coral full stop after the t. This is the mark's small cut, which reads at the tab's and the header's
// sizes (under 32px); the three-stroke cut for larger sizes is the brand book's. The page's header draws it (app.tsx)
// and the build writes it as the tab icon (scripts/build.ts), both from here, so the two can't drift. Its colors are
// the token file's dashboard mark colors: the strokes and the t in mark-stroke, the strike and the stop in mark-strike.

export const MARK = {
  viewBox: "0 0 64 64",
  square: { x: 0, y: 0, size: 64, radius: 15 },
  stroke: { d: "M33.48 15.72v22.2a6.66 6.66 0 0 0 6.66 6.66h.74", width: 5.18 },
  tallies: {
    width: 5.18,
    lines: [
      [17.2, 17.2, 17.2, 45.32],
      [25.34, 17.2, 25.34, 45.32],
    ],
  },
  strike: { line: [11.28, 39.4, 42.36, 24.6], width: 5.18 },
  stop: { cx: 49.02, cy: 42.36, r: 4.07 },
} as const;
