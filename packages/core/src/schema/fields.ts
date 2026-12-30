// Field types shared by the config and the data file. Each pattern is strict on purpose: the config is public and the
// data file is published, so a field that can only hold the shape it's meant for can't carry anything else.
import Type from "typebox";
import { SEMVER_PATTERN } from "./version.ts";

// Characters refused in published text: control characters, and the invisible characters most used to make text display
// as something other than what it says. The list is targeted, not complete: other blank-looking characters, such as
// Hangul fillers, still pass, so every output must escape text and show it as text. Refused: C0 and C1 controls
// (including U+0085, a line break), the soft hyphen, the Arabic letter mark, the Mongolian vowel separator, zero-width
// characters and direction marks (U+200B-200F), the line and paragraph separators and direction overrides
// (U+2028-202E), word joiners and direction isolates (U+2060-2069), the byte order mark, and tag characters
// (U+E0000-E007F). The pattern needs the regular expression's u flag: TypeBox's checker uses it, as JSON Schema 2020-12
// asks of validators; one that compiles patterns without it would misread the tag-character range. Emoji joined with
// U+200D (a zero-width joiner) are refused with the rest of that range.
const HIDDEN =
  "\\x00-\\x1f\\x7f-\\x9f\\u00ad\\u061c\\u180e\\u200b-\\u200f\\u2028-\\u202e\\u2060-\\u2069\\ufeff\\u{e0000}-\\u{e007f}";

/** Text with none of the characters in HIDDEN and at least one non-whitespace character, up to `max` characters. */
export function PlainText(max: number, description: string) {
  return Type.String({ pattern: `^(?=.*\\S)[^${HIDDEN}]{1,${max}}$`, description });
}

export const SchemaVersion = Type.String({
  pattern: SEMVER_PATTERN,
  description: "The schema version this file was written for, as major.minor.patch.",
});

export const SourceLabel = Type.String({
  pattern: "^s[1-9][0-9]?$",
  description: "A neutral source label (s1, s2, ...). It never encodes who owns the source.",
});

export const SourceSecret = Type.String({
  pattern: "^TALLIED_SOURCE_[1-9][0-9]?$",
  description:
    "The name of the environment variable that gives the read step this source's read-only token: one the workflow makes from the run App, or the tallied-sources environment secret of that name holding a fine-grained token. Never a value.",
});

// GitHub repository node IDs only: the current form (R_...) and the legacy base64 form of "010:Repository...".
// Owner IDs (users and orgs) don't match, and they mustn't appear: an owner ID resolves publicly to its name.
const repoNodeId = "^(R_[A-Za-z0-9_-]{4,64}|MDEwOlJlcG9zaXRvcnk[A-Za-z0-9+/]{1,64}={0,2})$";

export const RepoNodeId = Type.String({
  pattern: repoNodeId,
  description: "A GitHub repository node ID. Private repos are referred to only this way.",
});

/** The same rule as a RegExp, for checking an ID before it goes into tallied.yml (Settings' anonymous rows). */
export const REPO_NODE_ID = new RegExp(repoNodeId);

const ownerLogin = "[A-Za-z0-9](?:-?[A-Za-z0-9]){0,38}";

/** A GitHub account or organization login, the same rule the config's owner fields use. */
export const GITHUB_LOGIN = new RegExp(`^${ownerLogin}$`);

export const OwnerLogin = Type.String({
  pattern: `^${ownerLogin}$`,
  description: "A GitHub account or organization login the user chose to show by name.",
});

const publicRepoName = `^${ownerLogin}/(?!\\.\\.?$)[A-Za-z0-9._-]{1,100}$`;

/** A public repo as owner/name, the same rule the config's repo fields use, for code that checks one as typed. */
export const PUBLIC_REPO_NAME = new RegExp(publicRepoName);

export const PublicRepoName = Type.String({
  pattern: publicRepoName,
  description: "A repository as owner/name.",
});

export const LanguageName = PlainText(
  100,
  "A language name from GitHub Linguist's list, or Other; escaped wherever it's shown.",
);

export const GroupLabel = PlainText(40, "A group's label. It is published, so it shouldn't name a client or employer.");

// An anonymous row's label, "Private project N": its words, its largest N and its pattern are defined here only, and
// the data file's schema, the label helpers and the leak test's published words all use them.
export const ANONYMOUS_LABEL_PREFIX = "Private project";
// All nines, so the pattern's digit count below is exact; a test checks it.
export const MAX_ANONYMOUS_NUMBER = 999;
export const ANONYMOUS_LABEL_PATTERN = `^${ANONYMOUS_LABEL_PREFIX} ([1-9][0-9]{0,${String(MAX_ANONYMOUS_NUMBER).length - 1}})$`;

export function anonymousLabel(n: number): string {
  return `${ANONYMOUS_LABEL_PREFIX} ${n}`;
}

/** The N in an anonymous row's label, or undefined when the text isn't one. */
export function anonymousLabelNumber(label: string): number | undefined {
  const match = new RegExp(ANONYMOUS_LABEL_PATTERN).exec(label);
  const n = match?.[1] === undefined ? undefined : Number(match[1]);
  return n !== undefined && n <= MAX_ANONYMOUS_NUMBER ? n : undefined;
}

/** The N in an anonymous row's label, "Private project N". Stored in the config so a label stays on its repo. */
export const AnonymousNumber = Type.Integer({
  minimum: 1,
  maximum: MAX_ANONYMOUS_NUMBER,
  description: 'The N in "Private project N", unique within the config, so the label stays on its repo.',
});

/** The hex digits in a repo's fingerprint (publish/private-groups.ts): 64 bits, so another repo almost never shares one. */
export const FINGERPRINT_LENGTH = 16;
export const RepoFingerprint = Type.String({
  pattern: `^[0-9a-f]{${FINGERPRINT_LENGTH}}$`,
  description:
    "The fingerprint of a group's only active private repo: a keyed hash of the group's label and the repo's node ID, which no one without the run's key can work out or reverse.",
});

/** A removed row's number, which no row may use again. */
export const RetiredNumber = Type.Integer({
  minimum: 1,
  maximum: MAX_ANONYMOUS_NUMBER,
  description: "A removed row's N, never used again.",
});

/** What an anonymous "Private project N" row shows; each step shows everything the one before it shows. */
export const ANONYMOUS_SHOW_LEVELS = ["counts", "lines", "everything"] as const;

/** What a repo's own rows publish at each show level, beyond its daily counts, commit style and PR flow (lines include commit and PR sizes and test lines; releases are at every level). */
export const SHOW_LEVEL_FIELDS: Readonly<
  Record<(typeof ANONYMOUS_SHOW_LEVELS)[number], { readonly lines: boolean; readonly languages: boolean }>
> = {
  counts: { lines: false, languages: false },
  lines: { lines: true, languages: false },
  everything: { lines: true, languages: true },
};

export const AnonymousShow = Type.Enum(ANONYMOUS_SHOW_LEVELS, {
  description:
    "What an anonymous row's own figures show: counts (daily commits, PRs, reviews and issues, commits by hour and Conventional Commit type, sessions, and PRs closed, merge times, review outcomes, review comments and review response times, and releases), lines (plus lines added and removed, imported lines included, lines in test files, and commits and PRs by size), or everything (plus its languages by name, which can identify a project). The repo counts in full in every total either way.",
});

export const TimeZone = Type.String({
  pattern: "^[A-Za-z][A-Za-z0-9_+/-]{0,63}$",
  description: "An IANA time zone, such as Europe/Berlin or UTC.",
});

/** A calendar date's shape, YYYY-MM-DD; whether the day exists is checked by isCalendarDate (rules.ts). */
export const ISO_DATE_PATTERN = "^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$";

export const IsoDate = Type.String({ pattern: ISO_DATE_PATTERN });
export const IsoDateTime = Type.String({
  pattern:
    "^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](\\.[0-9]{1,3})?Z$",
});

/** The bounds of every count in the data file. */
export const COUNT_BOUNDS = { minimum: 0, maximum: 1_000_000_000 } as const;

export const Count = Type.Integer(COUNT_BOUNDS);
