// What the Card studio's two Copy buttons give. Copy snippet: the <img> a run writes for the card into cards/README.md
// (render-cards' cardImageTag), pointing at the card the site publishes, which is drawn in tallied.yml's look. Copy
// settings: the lines of tallied.yml's cards section that the chosen look changes, so the next run publishes it.
import type { LookFile } from "@tallied/core";
import type { CardLookChoice } from "@tallied/render-cards/spec";

export { cardImageTag as snippetFor } from "@tallied/render-cards/snippet";

/** The settings the studio can change, in the order tallied.yml's cards section lists them. */
const KEYS = ["layout", "preset", "mode", "languageMarks"] as const;

/**
 * The cards section lines that make `chosen` the published look, from `published` (the look file's cards), or
 * undefined when they're the same look.
 */
export function settingsFor(published: LookFile["cards"], chosen: Required<CardLookChoice>): string | undefined {
  const changed = KEYS.filter((key) => chosen[key] !== published[key]);
  if (changed.length === 0) return undefined;
  return ["cards:", ...changed.map((key) => `  ${key}: ${chosen[key]}`), ""].join("\n");
}
