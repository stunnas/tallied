// Each trophy's icon, as the trophies' approved design draws it: stroked shapes on a 24 by 24 grid, drawn in the card's
// play color inside the badge's box, or in the subtle border while not yet earned (shared/trophy-badge.tsx). Keyed by the trophy's id in core's trophies.

/** The grid the icons are drawn on, in units: a 24 by 24 square. */
export const ICON_GRID = 24;

/**
 * A trophy's level tally, as its tile draws it and Settings' trophy shelf does: four uprights, and the gate across them
 * at the fifth level, in a `width` by `height` box, each stroke `stroke` wide.
 */
export const TALLY = {
  width: 22,
  height: 14,
  stroke: 2,
  uprights: [3, 8, 13, 18],
  top: 2,
  bottom: 12,
  gate: { x1: 1, y1: 10, x2: 20, y2: 4 },
} as const;

export type IconShape =
  | { readonly path: string }
  | { readonly circle: readonly [cx: number, cy: number, r: number] }
  | { readonly rect: readonly [x: number, y: number, width: number, height: number, rx: number] };

export const TROPHY_ICONS: Readonly<Record<string, readonly IconShape[]>> = {
  bilingual: [{ rect: [4, 6, 7, 12, 1.5] }, { rect: [13, 6, 7, 12, 1.5] }],
  builder: [{ path: "M4 20h16M6 20V10h5v10M13 20V5h5v15" }],
  "clear-subjects": [{ path: "M4 7h16M4 12h10" }, { path: "M4 17h6" }],
  comeback: [{ path: "M9 14l-4-4 4-4" }, { path: "M5 10h9a5 5 0 0 1 0 10h-3" }],
  committed: [{ path: "M5 5v14M9 5v14M13 5v14M17 5v14M3 15l18-6" }],
  "deep-work": [{ path: "M4 6h16M6 10h12M8 14h8M10 18h4" }],
  "docs-keeper": [{ path: "M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" }, { path: "M5 17a3 3 0 0 1 3-3h10" }],
  "early-bird": [{ path: "M4 18h16M7 18a5 5 0 0 1 10 0M12 7v3M5.6 10.6l1.8 1.8M18.4 10.6l-1.8 1.8" }],
  "every-day-of-the-week": [{ path: "M4 17v-4M7 17v-6M10 17v-5M13 17v-6M16 17v-5M19 17v-4" }],
  "every-month": [{ rect: [4, 5, 16, 15, 2] }, { path: "M4 10h16M9 3v4M15 3v4" }],
  "fast-lane": [{ path: "M3 12h10M6 8h9M6 16h9M15 6l6 6-6 6" }],
  "first-merge": [{ circle: [12, 12, 8] }, { path: "M11 9l2-1v8" }],
  fixer: [{ path: "M15 4a4 4 0 0 0-4.6 5.4L4 15.8 8.2 20l6.4-6.4A4 4 0 0 0 20 9l-2.5 2.5-3-3L17 6a4 4 0 0 0-2-2z" }],
  followed: [
    { circle: [9, 8, 3] },
    { path: "M3 19a6 6 0 0 1 12 0" },
    { circle: [17, 9, 2.5] },
    { path: "M15.5 14a5 5 0 0 1 5.5 5" },
  ],
  "full-tally": [{ path: "M6 5v14M10 5v14M14 5v14M18 5v14M3 16l18-8" }],
  "long-gate": [{ path: "M4 19V9M8 19V7M12 19V5M16 19V7M20 19V9" }, { path: "M3 21h18" }],
  "many-hands": [
    { circle: [6, 7, 2] },
    { circle: [18, 7, 2] },
    { circle: [12, 17, 2] },
    { path: "M7.5 8.5l3 7M16.5 8.5l-3 7" },
  ],
  "many-projects": [
    { rect: [4, 4, 7, 7, 1.5] },
    { rect: [13, 4, 7, 7, 1.5] },
    { rect: [4, 13, 7, 7, 1.5] },
    { rect: [13, 13, 7, 7, 1.5] },
  ],
  "merge-train": [
    { circle: [7, 5, 2] },
    { circle: [7, 19, 2] },
    { circle: [17, 12, 2] },
    { path: "M7 7v10M7 8c0 3 3 4 8 4" },
  ],
  "night-owl": [{ path: "M20 14.5A8 8 0 1 1 9.5 4a6.2 6.2 0 0 0 10.5 10.5z" }],
  "nine-to-five": [{ circle: [12, 12, 8] }, { path: "M12 8v4l3 2" }],
  polyglot: [{ path: "M4 6h10M4 10h14M4 14h8M4 18h12" }],
  "quick-fix": [{ path: "M13 3L5 14h6l-1 7 8-11h-6z" }],
  refactorer: [{ path: "M4 7h4l8 10h4M4 17h4l2-2.5M14 9.5L16 7h4M17 4l3 3-3 3M17 14l3 3-3 3" }],
  "second-pair-of-eyes": [{ path: "M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z" }, { circle: [12, 12, 2.5] }],
  shipped: [{ path: "M4 8l8-4 8 4v8l-8 4-8-4z" }, { path: "M4 8l8 4 8-4M12 12v8" }],
  shipper: [{ path: "M3 12V4h8l10 10-8 8z" }, { circle: [7.5, 8.5, 1.3] }],
  "small-steps": [{ path: "M4 20h4v-4h4v-4h4V8h4" }],
  specialist: [{ circle: [12, 12, 8] }, { circle: [12, 12, 4] }, { circle: [12, 12, 1] }],
  starred: [{ path: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" }],
  steady: [
    { circle: [6, 6, 1.5] },
    { circle: [12, 6, 1.5] },
    { circle: [18, 6, 1.5] },
    { circle: [6, 12, 1.5] },
    { circle: [12, 12, 1.5] },
    { circle: [18, 12, 1.5] },
    { circle: [6, 18, 1.5] },
    { circle: [12, 18, 1.5] },
  ],
  "test-minded": [{ rect: [4, 4, 16, 16, 3] }, { path: "M8 12.5l2.7 2.7L16 9.5" }],
  thorough: [{ path: "M4 5h16v11H9l-5 4z" }, { path: "M8 9h8M8 12h5" }],
  "tidy-history": [{ path: "M5 6h14M5 10h14M5 14h9M5 18h6" }],
  "weekends-off": [{ path: "M4 18h16M6 18v-5a6 6 0 0 1 12 0v5" }],
  "well-reviewed": [{ path: "M4 13l2-8h12l2 8v6H4z" }, { path: "M4 13h5l1 2h4l1-2h5" }],
  "well-rounded": [{ path: "M4 6h4M4 10h8M4 14h6M4 18h10M15 6h5M17 10h3M16 14h4" }],
};
