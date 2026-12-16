// The mark's colors for the Apps' logos, from Tallied's token file through the cards' token reader (render-cards'
// card/mark-colors.ts, which the dashboard's build uses too): mark-square, mark-stroke and mark-strike. logo.ts
// imports it as a Bun macro, so the bundle carries only the three colors, not the token file or the reader.

// Run only by the build-time macro, so none of render-cards reaches the bundle: never import this file at runtime.
import { markColors } from "../../render-cards/src/card/mark-colors.ts";

/** The mark's colors as #rrggbb, as the dashboard paints it: the square, the strokes and the t, the strike and stop. */
export function logoColors(): { readonly square: string; readonly stroke: string; readonly strike: string } {
  return markColors();
}
