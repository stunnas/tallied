// A card's line in a README: the <img> a run writes into cards/README.md for each wide card, and the dashboard's Card
// studio copies for the card it shows (wide or narrow), so both give the same markup. dir="auto", since the alt text
// may hold names in a right-to-left script; both attributes escaped.
import { escapeAttribute } from "../../escape.ts";

/** The <img> for the card at `src`, with `alt` as its alt text. */
export function cardImageTag(src: string, alt: string): string {
  return `<img src="${escapeAttribute(src)}" alt="${escapeAttribute(alt)}" dir="auto">`;
}
