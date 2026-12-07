// cards/look.json: the card settings a run drew its cards with, published beside them so the dashboard's Card studio
// can draw the same cards in the browser, and in any other look, from the deployed tallied.json. It holds only what
// the cards themselves already show or follow: the login on the profile card, the languages setting, the card look,
// and the profile card's trophy picks. It never holds cards.scoped, which can name a private repo by its node ID.
//
// The run writes it from the config it published with (lookFile); the dashboard reads it back (readLookFile) as
// untrusted input, like tallied.json: size-limited, version-checked, schema-checked, then each language name and
// trophy id checked against core's own lists.
import { Type } from "typebox";
import { countedLanguage, isKnownLanguage, OTHER_LANGUAGE } from "../languages/languages.ts";
import { TROPHY_IDS } from "../trophies/trophies.ts";
import {
  CARD_LANGUAGE_COLORS,
  CARD_LANGUAGE_LOGOS,
  CARD_LANGUAGE_MARKS,
  CARD_LAYOUTS,
  CARD_MODES,
  CARD_PRESETS,
  MAX_LANGUAGE_COLOR_OVERRIDES,
  type ResolvedConfig,
  SHOWN_TROPHIES,
} from "./config.ts";
import { OwnerLogin, SchemaVersion } from "./fields.ts";
import { fail, type Issue, type Parsed, pointer, schemaIssues } from "./issues.ts";
import { fileVersion, SCHEMA_VERSION, type VersionCheck, versionIssue } from "./version.ts";

/** Where a run publishes it, beside the cards. */
export const LOOK_FILE_PATH = "cards/look.json";

/** Far more than a full look holds (about 6 KB with every color override), so a larger file is refused unread. */
export const MAX_LOOK_FILE_BYTES = 64 * 1024;

const literals = <T extends readonly string[]>(names: T) => Type.Union(names.map((name) => Type.Literal(name)));

export const LookFileSchema = Type.Object(
  {
    schemaVersion: SchemaVersion,
    login: { ...OwnerLogin, description: "The account that owns the Tallied repo, as the profile card shows it." },
    languages: Type.Object(
      {
        top: Type.Integer({ minimum: 3, maximum: 8 }),
        minShare: Type.Number({ minimum: 0, maximum: 0.2 }),
      },
      { additionalProperties: false },
    ),
    cards: Type.Object(
      {
        layout: literals(CARD_LAYOUTS),
        preset: literals(CARD_PRESETS),
        mode: literals(CARD_MODES),
        languageColors: Type.Optional(literals(CARD_LANGUAGE_COLORS)),
        languageMarks: literals(CARD_LANGUAGE_MARKS),
        languageLogos: literals(CARD_LANGUAGE_LOGOS),
        languageColorOverrides: Type.Record(Type.String(), Type.String({ pattern: "^#[0-9a-f]{6}$" }), {
          maxProperties: MAX_LANGUAGE_COLOR_OVERRIDES,
        }),
        trophies: Type.Array(Type.String({ pattern: "^[a-z]+(-[a-z]+)*$", maxLength: 40 }), {
          maxItems: SHOWN_TROPHIES,
        }),
      },
      { additionalProperties: false },
    ),
  },
  {
    additionalProperties: false,
    description: "The card settings a Tallied run drew its cards with (cards/look.json).",
  },
);

/**
 * A look file, typed from the resolved config's own types (as ResolvedConfig is: TypeBox can't infer a union built from
 * a list). The schema above checks the same shape.
 */
export interface LookFile {
  readonly schemaVersion: string;
  readonly login: string;
  readonly languages: ResolvedConfig["languages"];
  readonly cards: Omit<ResolvedConfig["cards"], "languageColors" | "scoped"> & {
    readonly languageColors?: NonNullable<ResolvedConfig["cards"]["languageColors"]>;
  };
}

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
export type LookFileRead =
  | Parsed<LookFile>
  | { readonly ok: false; readonly issues: Issue[]; readonly version: Exclude<VersionCheck["kind"], "current"> };

/** Reads cards/look.json, which anyone who can deploy the site could have changed, as untrusted input. */
export function readLookFile(text: string): LookFileRead {
  if (new TextEncoder().encode(text).length > MAX_LOOK_FILE_BYTES) {
    return fail("", `is larger than ${MAX_LOOK_FILE_BYTES} bytes`);
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return fail("", "is not valid JSON");
    throw error;
  }
  const version = fileVersion(value);
  const issue = versionIssue(version);
  if (issue !== undefined && version.kind !== "current") return { ok: false, issues: [issue], version: version.kind };
  const issues = schemaIssues(LookFileSchema, value);
  if (issues.length > 0) return { ok: false, issues };
  const look = value as LookFile;
  const meaning = meaningIssues(look);
  return meaning.length > 0 ? { ok: false, issues: meaning } : { ok: true, value: look };
}

/** The checks a schema can't make: each language a name core counts, each trophy one core has, none repeated. */
function meaningIssues(look: LookFile): Issue[] {
  const issues: Issue[] = [];
  for (const name of Object.keys(look.cards.languageColorOverrides)) {
    const counted = name === OTHER_LANGUAGE || (isKnownLanguage(name) && countedLanguage(name) === name);
    if (!counted) {
      issues.push({
        path: pointer("cards", "languageColorOverrides", name),
        message: "isn't a language name a card shows, or Other",
      });
    }
  }
  const seen = new Set<string>();
  look.cards.trophies.forEach((id, i) => {
    if (!TROPHY_IDS.includes(id)) issues.push({ path: pointer("cards", "trophies", i), message: "isn't a trophy" });
    else if (seen.has(id)) issues.push({ path: pointer("cards", "trophies", i), message: "repeats another trophy" });
    seen.add(id);
  });
  return issues;
}
