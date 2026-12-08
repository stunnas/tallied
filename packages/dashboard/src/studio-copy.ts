// What the Card studio's Copy button and its menu give. Copy snippet: an <img> line like those a run writes into
// cards/README.md (render-cards' cardImageTag), for the card at the chosen width as the site publishes it, drawn in
// tallied.yml's look (the run's snippet lists only the wide cards; a narrow one is its -narrow.svg). Copy settings: the
// lines of tallied.yml's cards section that the chosen look changes, to go under its cards: line, so the next run
// publishes it.
import type { LookFile } from "@tallied/core";
import type { CardLookChoice } from "@tallied/render-cards/spec";

export { cardImageTag as snippetFor } from "@tallied/render-cards/snippet";

/** The settings the studio can change, in the order tallied.yml's cards section lists them. */
const KEYS = ["layout", "preset", "mode", "languageMarks"] as const;

/**
 * The lines of tallied.yml's cards section that make `chosen` the published look, from `published` (the look file's
 * cards), indented to go under its cards: line, or undefined when they're the same look. Only the lines, not cards:
 * itself: a tallied.yml that has a cards section already would refuse a second one.
 */
export function settingsFor(published: LookFile["cards"], chosen: Required<CardLookChoice>): string | undefined {
  const changed = KEYS.filter((key) => chosen[key] !== published[key]);
  if (changed.length === 0) return undefined;
  return changed.map((key) => `  ${key}: ${chosen[key]}`).join("\n");
}
