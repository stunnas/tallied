// cards/look.json: the card settings a run drew its cards with, published beside them for the dashboard's Card studio
// (coming next), which will draw the same cards, and other looks, in the browser from the deployed tallied.json. It
// holds only what the cards themselves already show or follow: the login on the profile card, the languages setting,
// the card look, and the profile card's trophy picks. It never holds cards.scoped, which can name a private repo by its
// node ID.
//
// The run writes it from the config it published with (lookFile). readLookFile reads it back as untrusted input, like
// tallied.json: size-limited, version-checked and schema-checked (read-json.ts), then each language name and trophy
// checked by the same rules as tallied.yml (card-rules.ts), so the run never writes a file the reader refuses. Its
// fields' schemas are tallied.yml's own (config.ts), the override colors lowercase, as the resolved config holds them.
import Type from "typebox";
import { cardPickIssues } from "./card-rules.ts";
import {
  CardLanguageColors,
  CardLanguageLogos,
  CardLanguageMarks,
  CardLayout,
  CardMode,
  CardPreset,
  LanguagesMinShare,
  LanguagesTop,
  MAX_LANGUAGE_COLOR_OVERRIDES,
  type ResolvedConfig,
  SHOWN_TROPHIES,
  TrophyId,
} from "./config.ts";
import { OwnerLogin, SchemaVersion } from "./fields.ts";
import { type FileRead, readJsonFile } from "./read-json.ts";
import { SCHEMA_VERSION } from "./version.ts";

/** Where a run publishes it, beside the cards. */
export const LOOK_FILE_PATH = "cards/look.json";

/** Far more than a full look holds (about 6 KB with every color override), so a larger file is refused unread. */
export const MAX_LOOK_FILE_BYTES = 64 * 1024;

export const LookFileSchema = Type.Object(
  {
    schemaVersion: SchemaVersion,
    login: { ...OwnerLogin, description: "The account that owns the Tallied repo, as the profile card shows it." },
    languages: Type.Object({ top: LanguagesTop, minShare: LanguagesMinShare }, { additionalProperties: false }),
    cards: Type.Object(
      {
        layout: CardLayout,
        preset: CardPreset,
        mode: CardMode,
        languageColors: Type.Optional(CardLanguageColors),
        languageMarks: CardLanguageMarks,
        languageLogos: CardLanguageLogos,
        // Lowercase, as the resolved config holds it (tallied.yml takes either case).
        languageColorOverrides: Type.Record(Type.String(), Type.String({ pattern: "^#[0-9a-f]{6}$" }), {
          maxProperties: MAX_LANGUAGE_COLOR_OVERRIDES,
        }),
        trophies: Type.Array(TrophyId, { maxItems: SHOWN_TROPHIES }),
      },
      { additionalProperties: false },
    ),
  },
  {
    additionalProperties: false,
    description: "The card settings a Tallied run drew its cards with (cards/look.json).",
  },
);

export type LookFile = Type.Static<typeof LookFileSchema>;

/** The look file for a run's config: its card settings, and the login the profile card shows. */
export function lookFile(config: Pick<ResolvedConfig, "languages" | "cards">, login: string): LookFile {
  const { cards } = config;
  return {
    schemaVersion: SCHEMA_VERSION,
    login,
    languages: { top: config.languages.top, minShare: config.languages.minShare },
    cards: {
      layout: cards.layout,
      preset: cards.preset,
      mode: cards.mode,
      ...(cards.languageColors === undefined ? {} : { languageColors: cards.languageColors }),
      languageMarks: cards.languageMarks,
      languageLogos: cards.languageLogos,
      languageColorOverrides: { ...cards.languageColorOverrides },
      trophies: [...cards.trophies],
    },
  };
}

/** The look file as a run writes it. */
export function lookFileText(look: LookFile): string {
  return `${JSON.stringify(look, null, 2)}\n`;
}

/** readLookFile's result. A file whose schema version this build can't read also says how it compares. */
export type LookFileRead = FileRead<LookFile>;

/** Reads cards/look.json, which anyone who can deploy the site could have changed, as untrusted input. */
export function readLookFile(text: string): LookFileRead {
  const read = readJsonFile(text, MAX_LOOK_FILE_BYTES, LookFileSchema);
  if (!read.ok) return read;
  const picks = cardPickIssues(read.value.cards);
  return picks.length > 0 ? { ok: false, issues: picks } : read;
}
