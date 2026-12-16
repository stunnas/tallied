// The Tallied mark's colors, the same in both modes, from the token file: the dashboard's header and tab icon
// (packages/dashboard/scripts/build.ts) and the setup command's App logos (packages/create-tallied/src/logo-colors.ts)
// all paint the mark in these. Its own entry (@tallied/render-cards/mark-colors), so the cards' main entry, which the
// dashboard's browser code bundles, doesn't change for build-time code.
import { tokenColor } from "./theme.ts";

/** The square, the strokes and the t, and the strike and the stop, as #rrggbb. */
export function markColors(): { readonly square: string; readonly stroke: string; readonly strike: string } {
  return {
    square: tokenColor("dashboard.mark-square"),
    stroke: tokenColor("dashboard.mark-stroke"),
    strike: tokenColor("dashboard.mark-strike"),
  };
}
