// The Tallied mark's drawing in a 56 by 56 view box: the square, the t's stroke, its two tallies and the strike. The
// page's header draws it (app.tsx) and the build writes it as the tab icon (scripts/build.ts), both from here, so the
// two can't drift. Its colors are the token file's dashboard mark colors.

export const MARK = {
  viewBox: "0 0 56 56",
  square: { x: 2, y: 2, size: 52, radius: 12 },
  stroke: { d: "M18 9v26a7 7 0 0 0 7 7h2", width: 7 },
  tallies: {
    width: 1.5,
    lines: [
      [13, 29, 23, 29],
      [13, 34, 23, 34],
    ],
  },
  strike: { line: [10.5, 21.5, 29.5, 19.2], width: 5.5 },
} as const;
