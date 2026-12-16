// The mark's colors for the Apps' logos, from Tallied's token file through the cards' token reader (render-cards'
// card/theme.ts): the dashboard's mark-square, mark-stroke and mark-strike, the same in both modes. logo.ts imports it
// as a Bun macro, so the bundle carries only the three colors, not the token file or the reader.

// Run only by the build-time macro, so none of render-cards reaches the bundle: never import this file at runtime.
import { tokenColor } from "../../render-cards/src/card/theme.ts";

/** The mark's colors as #rrggbb: the square, the strokes and the t, and the strike and the stop. */
export function logoColors(): { readonly square: string; readonly stroke: string; readonly strike: string } {
  return {
    square: tokenColor("dashboard.mark-square"),
    stroke: tokenColor("dashboard.mark-stroke"),
    strike: tokenColor("dashboard.mark-strike"),
  };
}
