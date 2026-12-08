// The presets as the Card studio lists them: the default first, then by name, as the scroller and the All presets menu
// show them, each with what its row shows, all from the token file through render-cards: its swatch (the card color,
// the accent, the play color and the third chart color, in the page's color scheme), its dot's two colors and its
// display and text faces.
import { type CARD_LANGUAGE_MARKS, CARD_PRESETS, DEFAULTS } from "@tallied/core";
import { colors, faceFamilies, type Mode, type Preset } from "@tallied/render-cards";

/** The language marks as the studio names them; left out, they're core's default. */
export const marksName = (marks: (typeof CARD_LANGUAGE_MARKS)[number] | undefined) =>
  (marks ?? DEFAULTS.cardLanguageMarks) === "square" ? "Squares" : "Logos";

/** A preset or layout id as the studio shows it: deep-sea → Deep sea. */
export const nameOf = (id: string) => id.charAt(0).toUpperCase() + id.slice(1).replaceAll("-", " ");

/** Every preset, the default first, then by the name the studio shows. */
export const PRESET_ORDER: readonly Preset[] = [
  DEFAULTS.cardPreset,
  ...CARD_PRESETS.filter((p) => p !== DEFAULTS.cardPreset).sort((a, b) => nameOf(a).localeCompare(nameOf(b), "en")),
];

export interface PresetRow {
  readonly preset: Preset;
  readonly name: string;
  readonly isDefault: boolean;
  /** The card color, the accent, the play color and the third chart color. */
  readonly swatch: readonly string[];
  readonly accent: string;
  readonly card: string;
  readonly page: string;
  readonly play: string;
  /** Its display and text faces, "Bricolage Grotesque · Geist", or one name where they're the same. */
  readonly faces: string;
}

/** `preset`'s row, in the page's color scheme. */
export function presetRow(preset: Preset, scheme: Mode): PresetRow {
  const c = colors(preset, scheme);
  const families = faceFamilies(preset);
  return {
    preset,
    name: nameOf(preset),
    isDefault: preset === DEFAULTS.cardPreset,
    swatch: [c["surface.card"], c.accent, c.play, c["chart.3"]],
    accent: c.accent,
    card: c["surface.card"],
    page: c["surface.page"],
    play: c.play,
    faces: families.display === families.text ? families.display : `${families.display} · ${families.text}`,
  };
}

/** The preset `step` places after `preset` in PRESET_ORDER, going round. */
export function stepPreset(preset: Preset, step: number): Preset {
  const at = PRESET_ORDER.indexOf(preset);
  const n = PRESET_ORDER.length;
  return PRESET_ORDER[(((at + step) % n) + n) % n] ?? preset;
}

/** The rows whose name or faces hold `query`, whatever its case, in PRESET_ORDER. */
export function matchingPresets(query: string, scheme: Mode): PresetRow[] {
  const q = query.trim().toLowerCase();
  return PRESET_ORDER.map((p) => presetRow(p, scheme)).filter(
    (row) => q === "" || row.name.toLowerCase().includes(q) || row.faces.toLowerCase().includes(q),
  );
}
