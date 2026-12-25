// What each change in Settings' draft does to what strangers see, as one of three marks (DEC-193):
//
// - Waits for approval: a change core's widening rule holds (packages/core's widening.ts, the code the run uses),
//   against the approved settings in the deployed tallied.json. Only the draft's own: a change already in tallied.yml
//   as opened is the Overview's Approve and run's to show. Settings' sections can't make one yet (the Privacy section
//   brings the first), so a draft edited outside Settings' controls is the only way here until then.
// - Shows more, no approval: a change that shows more and that the run publishes without asking. Of Settings' settings,
//   Count repos you don't own turned on, and an excluded path taken off, which counts its lines again.
// - Shows less: a change that shows less, published on the next run; past days' files stay where they were published.
//   Count repos you don't own turned off, and an excluded path added.
//
// Lines in shared commits, the time zone and the publishing hour get none: they change how or when your own work is
// counted, not what's shown. Each mark names its setting by place, as Settings names it, never by a node ID or a
// private repo's name, so Review and save and Save's PR text can show it.
import { type ApprovedSettings, type ResolvedConfig, type WideningChange, wideningChanges } from "@tallied/core";
import type { Draft } from "./settings-draft.ts";
import { NAMES } from "./settings-labels.ts";

export type MarkKind = "waits" | "more" | "less";

/** Each mark's words, as its chip says it. */
export const MARK_NAMES: Readonly<Record<MarkKind, string>> = {
  waits: "Waits for approval",
  more: "Shows more, no approval",
  less: "Shows less",
};

/** Each mark's heading in Review and save and in Save's PR text. */
export const MARK_HEADINGS: Readonly<Record<MarkKind, string>> = {
  waits: "Waits for approval after merge",
  more: "Shows more on the next run",
  less: "Shows less on the next run",
};

/** The settings a mark can be on: Settings' own, and each of core's widening kinds, which Settings doesn't edit yet. */
export type MarkedSetting = "countReposYouDontOwn" | "exclude" | WideningChange["kind"];

/** One marked change: its mark, the setting it's on, and what it does in words, by place only. */
export interface Mark {
  readonly kind: MarkKind;
  readonly setting: MarkedSetting;
  readonly text: string;
  /** The excluded path an excluded path's mark is for, so What strangers see can mark that path's row alone. */
  readonly path?: string;
}

/** The marks the draft's changes get, in the order Settings lists them: what waits, then the rest by setting. */
export function marksOf(draft: Draft, approved: ApprovedSettings): Mark[] {
  return [...waitingMarks(draft.opened, draft.config, approved), ...ungatedMarks(draft.opened, draft.config)];
}

/** The draft's widening changes that tallied.yml as opened didn't already have, each named by its place. */
export function waitingMarks(opened: ResolvedConfig, draft: ResolvedConfig, approved: ApprovedSettings): Mark[] {
  const before = new Set(wideningChanges(opened, approved).map((change) => identity(opened, change)));
  return wideningChanges(draft, approved)
    .filter((change) => !before.has(identity(draft, change)))
    .map((change) => ({ kind: "waits", setting: change.kind, text: placeText(draft, change) }));
}

/** The changes that show more or less without approval, from Settings' own settings. */
export function ungatedMarks(opened: ResolvedConfig, draft: ResolvedConfig): Mark[] {
  const marks: Mark[] = [];
  if (opened.countReposYouDontOwn !== draft.countReposYouDontOwn) {
    marks.push(
      draft.countReposYouDontOwn
        ? {
            kind: "more",
            setting: "countReposYouDontOwn",
            text: `${NAMES.countReposYouDontOwn} turned on: your PRs, reviews and issues there count`,
          }
        : {
            kind: "less",
            setting: "countReposYouDontOwn",
            text: `${NAMES.countReposYouDontOwn} turned off: your work there stops counting`,
          },
    );
  }
  // A path listed twice counts as one: either way its lines are left out.
  const was = new Set(opened.exclude);
  const is = new Set(draft.exclude);
  for (const path of was)
    if (!is.has(path))
      marks.push({
        kind: "more",
        setting: "exclude",
        path,
        text: `${NAMES.exclude}: ${path} taken off, its lines count again`,
      });
  for (const path of is)
    if (!was.has(path))
      marks.push({
        kind: "less",
        setting: "exclude",
        path,
        text: `${NAMES.exclude}: ${path} added, its lines are left out`,
      });
  return marks;
}

/** The value at a widening change's place in a config, for telling one change from another across two configs. */
function identity(config: ResolvedConfig, change: WideningChange): string {
  const at = itemAt(change.path);
  switch (change.kind) {
    case "source": {
      const source = config.sources[at ?? -1];
      return `source ${source?.label} ${source?.kind} ${source?.secret}`;
    }
    case "named-repo":
      return `named-repo ${config.named.repos[at ?? -1]}`;
    case "named-owner":
      return `named-owner ${config.named.owners[at ?? -1]?.toLowerCase()}`;
    case "anonymous-row":
    case "anonymous-show": {
      const row = config.private.anonymousRows[at ?? -1];
      return `${change.kind} ${row?.id} ${row?.show}`;
    }
    default:
      return change.kind;
  }
}

/** The list index a widening change's path ends with (`/named/repos/2` is 2), or undefined for a single setting. */
function itemAt(path: string): number | undefined {
  const last = path.split("/").at(-1);
  return last !== undefined && /^\d+$/.test(last) ? Number(last) : undefined;
}

const LEVELS = { counts: "Counts", lines: "Lines", everything: "Everything" } as const;

/**
 * A widening change in words, by its place in Settings: an anonymous row by its number, a source, named repo or owner
 * by its place in its list, never by a node ID, a login or a secret's name.
 */
export function placeText(config: ResolvedConfig, change: WideningChange): string {
  const at = (itemAt(change.path) ?? 0) + 1;
  switch (change.kind) {
    case "source":
      return `Source ${at}: a new source, or a source given another secret`;
    case "named-repo":
      return `Named repo ${at}: a private repo shown by name`;
    case "named-owner":
      return `Named owner ${at}: an owner whose repos show by name`;
    case "anonymous-row": {
      const row = config.private.anonymousRows[at - 1];
      return `Private project ${row?.number ?? at}: a new anonymous row, showing ${LEVELS[change.show]}`;
    }
    case "anonymous-show": {
      const row = config.private.anonymousRows[at - 1];
      return `Private project ${row?.number ?? at}: raised from ${LEVELS[change.from]} to ${LEVELS[change.to]}`;
    }
    case "show-count":
      return "Publish how many private repos: turned on";
    case "first-review-times":
      return "First-review times: turned on, a collaborator's timing";
    case "split-card":
      return "The Split card: your public against your private work, published for the first time";
    case "contributions-elsewhere":
      return "Contributions elsewhere: daily counts of your work in private repos no source reads";
  }
}

/** The marks for one setting, by kind, with each kind once: what its control shows. */
export function kindsFor(marks: readonly Mark[], setting: MarkedSetting): MarkKind[] {
  const kinds = new Set(marks.filter((mark) => mark.setting === setting).map((mark) => mark.kind));
  return (["waits", "more", "less"] as const).filter((kind) => kinds.has(kind));
}

/** The marks grouped by kind, in the order Review and save and the PR text list them, leaving out empty groups. */
export function byKind(marks: readonly Mark[]): { readonly kind: MarkKind; readonly marks: readonly Mark[] }[] {
  return (["waits", "more", "less"] as const)
    .map((kind) => ({ kind, marks: marks.filter((mark) => mark.kind === kind) }))
    .filter((group) => group.marks.length > 0);
}
