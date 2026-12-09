// Settings' draft of tallied.yml. Until the owner opens their tallied.yml, Settings shows what the site publishes and
// nothing can change: the approved settings in tallied.json and the look in cards/look.json, which leave out a
// group's sources and repos, excluded paths, lines in shared commits and repos you don't own. Once a file is opened,
// the page edits a draft of it in this browser: each edit goes through core's editConfig, so the rest of the file
// stays as written, and each result is checked by core's readConfig, the same reader the run uses. The draft lives in
// memory only: nothing is stored or sent, and closing the page drops it.
import {
  type ApprovedSettings,
  type DataFile,
  type Issue,
  type LookFile,
  type ResolvedConfig,
  type WideningChange,
  wideningChanges,
} from "@tallied/core";
// Straight from their files, not core's index, so tallied.yml's reader and the YAML library it brings go in
// settings.js only: through the index, the build would put them in the script every page loads.
import { type ConfigEdit, editConfig } from "@tallied/core/edit-config";
import { readConfig } from "@tallied/core/read-config";

/** A draft of an opened tallied.yml. */
export interface Draft {
  /** The file as opened: Discard goes back to it. */
  readonly start: string;
  /** The file's settings as opened: a draft whose valid text resolves to the same settings has no changes. */
  readonly opened: ResolvedConfig;
  /** The draft's text. */
  readonly text: string;
  /** The text's problems, by readConfig; empty when it's a valid config. */
  readonly issues: readonly Issue[];
  /** The latest text that was valid, as readConfig resolves it: what the sections show while the text has problems. */
  readonly config: ResolvedConfig;
}

export type Opened = { readonly ok: true; readonly draft: Draft } | { readonly ok: false; readonly issues: Issue[] };

/**
 * Opens a tallied.yml as a draft. Only a valid one opens, since its settings are what the sections show; the run
 * reads the same file with the same checks, so a file that doesn't open here wouldn't run either.
 */
export function openDraft(text: string): Opened {
  const read = readConfig(text);
  if (!read.ok) return { ok: false, issues: read.issues };
  return { ok: true, draft: { start: text, opened: read.value, text, issues: [], config: read.value } };
}

/**
 * The draft with the edits made. A result readConfig refuses is kept, with its issues, so the page can say what's
 * wrong; the sections go on showing the last valid settings. Edits with no safe place in the text leave the draft as
 * it was.
 */
export function editDraft(draft: Draft, edits: readonly ConfigEdit[]): Draft {
  const text = editConfig(draft.text, edits);
  if (text === undefined || text === draft.text) return draft;
  const read = readConfig(text);
  return read.ok ? { ...draft, text, issues: [], config: read.value } : { ...draft, text, issues: read.issues };
}

/**
 * Whether the draft changes any setting from the file as opened, or has problems. Settings are compared, not text, so
 * a switch turned off and on again is no change even where the file now spells out the default.
 */
export const changed = (draft: Draft): boolean =>
  draft.issues.length > 0 || JSON.stringify(draft.config) !== JSON.stringify(draft.opened);

/**
 * What the draft would show beyond the published settings: each change waits for a run the owner approves before it's
 * published, as the run's own widening rule decides (core's wideningChanges).
 */
export const showsMore = (draft: Draft, approved: ApprovedSettings): WideningChange[] =>
  wideningChanges(draft.config, approved);

/**
 * The settings the page shows: a draft's, or what's published, where `undefined` marks a setting the site doesn't
 * publish. Nothing here comes from anywhere but tallied.yml, tallied.json or cards/look.json.
 */
export interface Shown {
  /** Whether these are a draft's, which can change, or the published ones, which can't. */
  readonly editable: boolean;
  readonly sources: readonly { readonly label: string; readonly secret: string }[];
  readonly groups: readonly {
    readonly label: string;
    readonly sources: readonly string[] | undefined;
    readonly repos: readonly string[] | undefined;
    readonly countReposYouDontOwn: boolean | undefined;
  }[];
  /** Undefined while the config counts in UTC, its default. */
  readonly timezone: string | undefined;
  readonly anonymousRows: ResolvedConfig["private"]["anonymousRows"];
  readonly showCount: boolean;
  readonly named: ResolvedConfig["named"];
  readonly firstReviewTimes: boolean;
  readonly countReposYouDontOwn: boolean | undefined;
  readonly coAuthoredLines: ResolvedConfig["coAuthoredLines"] | undefined;
  readonly exclude: readonly string[] | undefined;
  readonly languages: ResolvedConfig["languages"];
  readonly cards: Omit<ResolvedConfig["cards"], "scoped"> & {
    readonly scoped: ResolvedConfig["cards"]["scoped"] | undefined;
  };
}

/** What the site publishes, read-only. */
export function publishedShown(file: DataFile, look: LookFile): Shown {
  const { settings } = file;
  return {
    editable: false,
    sources: settings.sources.map(({ label, secret }) => ({ label, secret })),
    groups: settings.groups.map(({ label }) => ({
      label,
      sources: undefined,
      repos: undefined,
      countReposYouDontOwn: undefined,
    })),
    timezone: file.timezoneSet ? file.timezone : undefined,
    anonymousRows: settings.anonymousRows,
    showCount: settings.showCount,
    named: { repos: settings.namedRepos, owners: settings.namedOwners },
    firstReviewTimes: settings.firstReviewTimes,
    countReposYouDontOwn: undefined,
    coAuthoredLines: undefined,
    exclude: undefined,
    languages: look.languages,
    cards: { ...look.cards, languageColors: look.cards.languageColors, scoped: undefined },
  };
}

/** A draft's settings, which the page can change. */
export function draftShown(draft: Draft): Shown {
  const { config } = draft;
  return {
    editable: true,
    sources: config.sources.map(({ label, secret }) => ({ label, secret })),
    groups: config.groups,
    timezone: config.timezone,
    anonymousRows: config.private.anonymousRows,
    showCount: config.private.showCount,
    named: config.named,
    firstReviewTimes: config.firstReviewTimes,
    countReposYouDontOwn: config.countReposYouDontOwn,
    coAuthoredLines: config.coAuthoredLines,
    exclude: config.exclude,
    languages: config.languages,
    cards: config.cards,
  };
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
