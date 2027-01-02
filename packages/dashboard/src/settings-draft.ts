// Settings' draft of tallied.yml. Signed out, Settings shows what the site publishes and nothing can change: the
// approved settings in tallied.json, which leave out repos you don't own, lines in shared commits and excluded paths.
// Signed in, the owner's tallied.yml, read from GitHub, opens as a draft here: each edit goes through
// core's editConfig, so the rest of the file stays as written, and each result is checked by core's readConfig, the
// reader the run uses. The draft lasts across the dashboard's pages and a reload: app.tsx keeps it in this tab's
// session storage (settings-store.ts), from which reopenDraft opens it again. Discard, signing out or closing the tab
// drops it; a duplicated tab copies it, as settings-store.ts says. Each edit keeps the text before it, so Undo can step back, until Save or Discard.
import {
  ANONYMOUS_SHOW_LEVELS,
  type AnonymousShowLevel,
  type DataFile,
  DEFAULTS,
  type Issue,
  type LookFile,
  type ResolvedConfig,
} from "@tallied/core";
// Straight from their files, not core's index, so tallied.yml's reader and the YAML library it brings go in
// settings.js only: through the index, the build would put them in the script every page loads.
import { type ConfigEdit, editConfig, valueAt } from "@tallied/core/edit-config";
import { readConfig } from "@tallied/core/read-config";
import type { CardSettings } from "./settings-cards.ts";
import { type DraftGroups, draftGroups } from "./settings-groups.ts";
import type { LanguageSettings } from "./settings-languages.ts";

/** A draft of an opened tallied.yml. */
export interface Draft {
  /** The file's settings as opened: a draft whose valid text resolves to the same settings has no changes. */
  readonly opened: ResolvedConfig;
  /** The file's text as opened, which Save compares and diffs against. */
  readonly original: string;
  /** The draft's text. */
  readonly text: string;
  /** The texts before each edit, oldest first, for Undo: emptied by Save, and gone with the draft on Discard. */
  readonly history: readonly string[];
  /** The text's problems, by readConfig; empty when it's a valid config. */
  readonly issues: readonly Issue[];
  /** The latest text that was valid, as readConfig resolves it: what the sections show while the text has problems. */
  readonly config: ResolvedConfig;
  /**
   * The pull request this draft was last saved as, and the text it saved: kept with the draft, so it lasts while the
   * reader visits other pages, and Save isn't offered again for the same text.
   */
  readonly saved?: { readonly url: string; readonly text: string };
}

export type Opened = { readonly ok: true; readonly draft: Draft } | { readonly ok: false; readonly issues: Issue[] };

/**
 * Opens a tallied.yml as a draft. Only a valid one opens, since its settings are what the sections show. These are
 * the checks the run makes, so a file that doesn't open here wouldn't run either, but for one: a time zone is checked
 * against this browser's list, which may differ a little from the run's.
 */
export function openDraft(text: string): Opened {
  const read = readConfig(text);
  if (!read.ok) return { ok: false, issues: read.issues };
  return { ok: true, draft: { opened: read.value, original: text, text, history: [], issues: [], config: read.value } };
}

/**
 * A draft as kept in session storage (settings-store.ts): its texts only, which reopenDraft checks again with the run's
 * reader.
 */
export type KeptDraft = Pick<Draft, "original" | "text" | "history" | "saved">;

/** How many edits Undo can step back through; older ones are dropped. */
export const HISTORY_LIMIT = 100;

/**
 * Opens a kept draft again (settings-store.ts): its file as opened, its text and its history. None when the file as
 * opened no longer opens, as after the run's checks change. The sections show the newest valid text: the draft's own,
 * or, while it has problems, the latest in its history the run would take, else the file as opened.
 */
export function reopenDraft(kept: KeptDraft): Draft | undefined {
  const opened = openDraft(kept.original);
  if (!opened.ok) return undefined;
  const history = kept.history.slice(-HISTORY_LIMIT);
  const at = withText({ ...opened.draft, history }, kept.text, [...history].reverse());
  return kept.saved === undefined ? at : { ...at, saved: kept.saved };
}

/**
 * The draft at `text`, its config the text's or, while the run would refuse it, the first of `earlier` it would take,
 * else the file as opened: only once the history's limit has dropped every valid text before it, which is rare.
 */
function withText(draft: Draft, text: string, earlier: readonly string[]): Draft {
  const read = readConfig(text);
  if (read.ok) return { ...draft, text, issues: [], config: read.value };
  for (const before of earlier) {
    const valid = readConfig(before);
    if (valid.ok) return { ...draft, text, issues: read.issues, config: valid.value };
  }
  return { ...draft, text, issues: read.issues, config: draft.opened };
}

/** The draft one edit back: the text before the last edit, with the history that had then. None to undo: as it was. */
export function undoDraft(draft: Draft): Draft {
  const before = draft.history.at(-1);
  if (before === undefined) return draft;
  const history = draft.history.slice(0, -1);
  return withText({ ...draft, history }, before, [...history].reverse());
}

/**
 * The draft with the edits made. A result readConfig refuses is kept, with its issues, so the page can say what's
 * wrong; the sections go on showing the last valid settings. Edits with no safe place in the text leave the draft as
 * it was.
 */
export function editDraft(draft: Draft, edits: readonly ConfigEdit[]): Draft {
  const text = editConfig(draft.text, edits);
  if (text === undefined || text === draft.text) return draft;
  const history = [...draft.history, draft.text].slice(-HISTORY_LIMIT);
  const read = readConfig(text);
  return read.ok
    ? { ...draft, text, history, issues: [], config: read.value }
    : { ...draft, text, history, issues: read.issues };
}

/**
 * Whether the draft changes any setting from the file as opened, or has problems. Settings are compared, not text, so
 * a switch turned off and on again is no change even where the file now spells out the default; the rows' default
 * level is compared too, which the resolved settings carry only on each row.
 */
export const changed = (draft: Draft): boolean =>
  draft.issues.length > 0 ||
  JSON.stringify(draft.config) !== JSON.stringify(draft.opened) ||
  // The rows' default level lives in the resolved config only on each row, so with no rows it's compared as written.
  anonymousShowIn(draft) !== anonymousShowIn(openedRead(draft));

/**
 * The settings the page shows: a draft's, or what's published, where `undefined` marks a setting the site doesn't
 * publish. Nothing here comes from anywhere but tallied.yml or tallied.json.
 */
export interface Shown {
  /** Whether these are a draft's, which can change, or the published ones, which can't. */
  readonly editable: boolean;
  readonly sources: readonly { readonly label: string; readonly secret: string }[];
  /** Undefined while the config counts in UTC, its default. */
  readonly timezone: string | undefined;
  /**
   * The hour a scheduled run publishes from: a number when tallied.yml sets it, "default" when it doesn't (06:00), and
   * undefined on published settings, as tallied.json doesn't carry it.
   */
  readonly scheduleHour: number | "default" | undefined;
  readonly countReposYouDontOwn: boolean | undefined;
  readonly coAuthoredLines: ResolvedConfig["coAuthoredLines"] | undefined;
  readonly exclude: readonly string[] | undefined;
  /** Whether the count of private repos is published: tallied.json carries it, as an approved setting. */
  readonly showCount: boolean;
  /**
   * What anonymous rows show unless a row sets its own; undefined on published settings, as tallied.json carries only
   * each approved row's own level.
   */
  readonly anonymousShow: AnonymousShowLevel | undefined;
  /** The anonymous rows, in tallied.yml's order, so each row's place is its place in the text, which edits go by. */
  readonly anonymousRows: readonly ShownRow[];
  /** Removed rows' numbers, never used again: tallied.json carries them, as an approved setting. */
  readonly retiredNumbers: readonly number[];
  /** The owners whose public repos show by name, in tallied.yml's order: tallied.json carries them, as an approved setting. */
  readonly namedOwners: readonly string[];
  /**
   * The private repos shown by name, by node ID, in tallied.yml's order; undefined on published settings, which
   * Settings shows by the names the file publishes, never by ID.
   */
  readonly namedRepos: readonly string[] | undefined;
  /** Whether first-review times are published: tallied.json carries it, as an approved setting. */
  readonly firstReviewTimes: boolean;
  /**
   * Languages before Other, the smallest share named and the hidden languages, the last in tallied.yml's order;
   * signed out, as cards/look.json publishes them, and undefined while that file is being read or can't be read.
   */
  readonly languages: LanguageSettings | undefined;
  /**
   * The groups as the text lists them, with their sources and repos; undefined on published settings, which carry only
   * each group's label, shown by the Groups section from tallied.json itself.
   */
  readonly groups: DraftGroups | undefined;
  /**
   * How the cards look and which trophies the profile card shows; signed out, as cards/look.json publishes them, and
   * undefined while that file is being read or can't be read.
   */
  readonly cards: CardSettings | undefined;
}

/** One anonymous row as Settings shows it. */
export interface ShownRow {
  readonly number: number;
  /**
   * The repo's node ID: on a draft only, which the signed-in owner opened from their own tallied.yml. tallied.json
   * carries it too, but the published settings leave it out, so Settings signed out never shows which repo a row is.
   */
  readonly id: string | undefined;
  /** The row's own level, or "default" when it takes the rows' level; published rows give what they show. */
  readonly level: AnonymousShowLevel | "default";
  /** What the row shows: its own level, or the rows'. */
  readonly show: AnonymousShowLevel;
}

/** What the site publishes, read-only: tallied.json's settings, and cards/look.json's when it was read. */
export function publishedShown(file: DataFile, look?: LookFile): Shown {
  return {
    editable: false,
    sources: file.settings.sources.map(({ label, secret }) => ({ label, secret })),
    timezone: file.timezoneSet ? file.timezone : undefined,
    scheduleHour: undefined,
    countReposYouDontOwn: undefined,
    coAuthoredLines: undefined,
    exclude: undefined,
    showCount: file.settings.showCount,
    anonymousShow: undefined,
    anonymousRows: file.settings.anonymousRows.map((row) => ({
      number: row.number,
      id: undefined,
      level: row.show,
      show: row.show,
    })),
    retiredNumbers: file.settings.retiredNumbers,
    namedOwners: file.settings.namedOwners,
    namedRepos: undefined,
    firstReviewTimes: file.settings.firstReviewTimes,
    languages: look?.languages,
    groups: undefined,
    cards: look === undefined ? undefined : { ...look.cards, languageColors: look.cards.languageColors },
  };
}

/** A draft's settings, which the page can change. */
export function draftShown(draft: Draft): Shown {
  return shownIn(draft);
}

/** The settings as the file was opened: what Review and save's summary compares the draft's with. */
export function openedShown(draft: Draft): Shown {
  return shownIn(openedRead(draft));
}

/** The file as opened, as a text with its settings. */
const openedRead = (draft: Draft): Read => ({ text: draft.original, config: draft.opened, issues: [] });

/** A text, with the config it resolves to (its last valid one while it has problems) and its problems. */
type Read = Pick<Draft, "text" | "config" | "issues">;

/**
 * A text's settings. The excluded paths are the text's own, even while it has problems, so a path being typed shows
 * as typed and each path's place is its place in the text, which edits go by.
 */
function shownIn(draft: Read): Shown {
  const { config } = draft;
  const listed = valueAt(draft.text, ["exclude"]);
  const strings = Array.isArray(listed) && listed.every((glob) => typeof glob === "string");
  return {
    editable: true,
    sources: config.sources.map(({ label, secret }) => ({ label, secret })),
    timezone: config.timezone,
    scheduleHour: hourIn(draft),
    countReposYouDontOwn: config.countReposYouDontOwn,
    coAuthoredLines: config.coAuthoredLines,
    exclude: listed === undefined ? [] : strings ? (listed as string[]) : config.exclude,
    showCount: config.private.showCount,
    anonymousShow: anonymousShowIn(draft),
    anonymousRows: rowsIn(draft),
    retiredNumbers: config.private.retiredNumbers,
    namedOwners: listIn(draft, ["named", "owners"], config.named.owners),
    namedRepos: listIn(draft, ["named", "repos"], config.named.repos),
    firstReviewTimes: config.firstReviewTimes,
    languages: { ...config.languages, hide: listIn(draft, ["languages", "hide"], config.languages.hide) },
    groups: draftGroups(draft.text, config),
    cards: {
      layout: config.cards.layout,
      preset: config.cards.preset,
      mode: config.cards.mode,
      languageColors: config.cards.languageColors,
      languageMarks: config.cards.languageMarks,
      languageLogos: config.cards.languageLogos,
      languageColorOverrides: config.cards.languageColorOverrides,
      trophies: config.cards.trophies,
    },
  };
}

/**
 * A list of strings as the text has it, so each item's place is its place in the text, which edits go by; while the
 * text's list isn't one of strings, as in a file edited by hand that the run would refuse, the last valid config's.
 */
function listIn(draft: Read, path: readonly string[], valid: readonly string[]): readonly string[] {
  const listed = valueAt(draft.text, path);
  if (listed === undefined) return [];
  return Array.isArray(listed) && listed.every((item) => typeof item === "string") ? (listed as string[]) : valid;
}

/**
 * The text's anonymous rows, each with its own level as written ("default" when it sets none). While the text's list
 * isn't one of rows, as in a file edited by hand that the run would refuse, the last valid config's, at the levels
 * they resolve to.
 */
function rowsIn(draft: Read): ShownRow[] {
  const listed = valueAt(draft.text, ["private", "anonymousRows"]);
  if (listed === undefined) return [];
  const rowsLevel = anonymousShowIn(draft) ?? DEFAULTS.anonymousShow;
  const levelOf = (show: unknown) => ANONYMOUS_SHOW_LEVELS.find((level) => level === show);
  if (Array.isArray(listed) && listed.every(isRow))
    return listed.map((row) => {
      const own = levelOf(row.show);
      return { number: row.number, id: row.id, level: own ?? "default", show: own ?? rowsLevel };
    });
  return draft.config.private.anonymousRows.map((row) => ({ ...row, level: row.show }));
}

const isRow = (row: unknown): row is { id: string; number: number; show?: unknown } =>
  typeof row === "object" &&
  row !== null &&
  typeof (row as { id?: unknown }).id === "string" &&
  Number.isInteger((row as { number?: unknown }).number);

/**
 * The default level tallied.yml sets for anonymous rows: the text's own while the run would take it, else the default
 * the config resolves (ResolvedConfig keeps it only on each row, so a file with no rows still has one to show).
 */
function anonymousShowIn(draft: Read): Shown["anonymousShow"] {
  const set = valueAt(draft.text, ["private", "anonymousShow"]);
  return ANONYMOUS_SHOW_LEVELS.find((level) => level === set) ?? DEFAULTS.anonymousShow;
}

/**
 * The hour tallied.yml sets for its schedule: "default" while it sets none, the text's own while the run would take it,
 * and, while the run would refuse it (the draft's issues name it), the last one it would take, the draft's config.
 */
function hourIn(draft: Read): number | "default" {
  const set = valueAt(draft.text, ["schedule", "hour"]);
  if (set === undefined) return "default";
  const refused = draft.issues.some((issue) => issue.path === "/schedule" || issue.path.startsWith("/schedule/"));
  return !refused && typeof set === "number" ? set : draft.config.scheduleHour;
}

/** Where an issue is, in words: `/groups/0/sources/1` reads "groups › item 1 › sources › item 2". */
export function placeOf(path: string): string {
  if (path === "") return "The file";
  return path
    .slice(1)
    .split("/")
    .map((key) => key.replaceAll("~1", "/").replaceAll("~0", "~"))
    .map((key) => (/^\d+$/.test(key) ? `item ${Number(key) + 1}` : key))
    .join(" › ");
}

/**
 * An issue's message for a reader: the schema's own, except a pattern it quotes, which reads as noise (a label, say,
 * whose characters aren't allowed, or a path left empty).
 */
export const messageOf = (message: string): string =>
  message.startsWith("must match pattern") ? "isn't in a form this setting takes" : message;
