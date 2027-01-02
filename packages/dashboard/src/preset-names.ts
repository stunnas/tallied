// The presets' and language marks' names, and the order the presets are listed in: shared by the Card studio
// (studio-presets.ts) and Settings' Cards section, so both name and list them alike. Nothing here reads the token
// file, so Settings can import it without the card renderer's colors.
import { type CARD_LANGUAGE_MARKS, CARD_PRESETS, DEFAULTS } from "@tallied/core";

type Preset = (typeof CARD_PRESETS)[number];

/** A preset or layout id as the page shows it: deep-sea → Deep sea. */
export const nameOf = (id: string) => id.charAt(0).toUpperCase() + id.slice(1).replaceAll("-", " ");

/** Every preset, the default first, then by the name the page shows. */
export const PRESET_ORDER: readonly Preset[] = [
  DEFAULTS.cardPreset,
  ...CARD_PRESETS.filter((p) => p !== DEFAULTS.cardPreset).sort((a, b) => nameOf(a).localeCompare(nameOf(b), "en")),
];

/** The language marks by name. */
export const MARKS_NAMES: Readonly<Record<(typeof CARD_LANGUAGE_MARKS)[number], string>> = {
  logo: "Logos",
  square: "Squares",
};
