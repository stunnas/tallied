// What strangers see, Settings' last section: for each output a stranger can read (the data file, the cards
// and the dashboard), what it publishes, as the last run published it (Now) and as the draft would after it's saved
// and merged (After you save), with each change's mark (settings-marks.ts). Now comes from the deployed tallied.json
// where it says, and from tallied.yml as opened for the settings tallied.json doesn't carry, which only the signed-in
// owner has; signed out, only the rows tallied.json answers are listed, and no After.
//
// Every value here is a count, a setting's level, a label or language tallied.json already publishes, or a path from
// tallied.yml; never a node ID or a private repo's name, so the section holds nothing a stranger can't read already.
import type { AnonymousShowLevel, ApprovedSettings, DataFile, ResolvedConfig } from "@tallied/core";
import type { Draft } from "./settings-draft.ts";
import { COAUTHORED_LABELS, listed, NAMES, plural, publishedWords, SHOW_LEVELS } from "./settings-labels.ts";
import { namedCount, percentText } from "./settings-languages.ts";
import { kindsFor, MARK_NAMES, type Mark, type MarkedSetting, type MarkKind, marksOf } from "./settings-marks.ts";
import { ownerKey } from "./settings-names.ts";

export type Output = "data" | "cards" | "dashboard";

export const OUTPUTS: readonly Output[] = ["data", "cards", "dashboard"];

/** Each output's name, and where it is. */
export const OUTPUT_NAMES: Readonly<Record<Output, { readonly name: string; readonly where: string }>> = {
  data: { name: "Data file", where: "tallied.json" },
  cards: { name: "Cards", where: "Pages" },
  dashboard: { name: "Dashboard", where: "dashboard/" },
};

/** The Cards rows for the profile card's total and the line under it, which its preview outlines. */
export const PROFILE_TOTAL = "Profile card's total";
export const PROFILE_LINE = "Line under the total";

/** What After you save says when the draft doesn't change a row. */
export const SAME = "Same";

/** One thing an output publishes: what it is, now and after the draft is saved, and the marks its change gets. */
export interface StrangerRow {
  readonly output: Output;
  readonly what: string;
  readonly now: string;
  /** Undefined signed out, where there's no draft. */
  readonly after: string | undefined;
  readonly marks: readonly MarkKind[];
  /** The settings it follows, so a control's Where it shows lists the rows its change reaches. */
  readonly settings: readonly MarkedSetting[];
  /** Whether a repo's change of visibility (the line above the table) is in it, so Show can filter to it. */
  readonly visibility?: boolean;
}

/** What strangers see: each output's rows, and the draft's marks they come from (none signed out). */
export interface Strangers {
  readonly rows: readonly StrangerRow[];
  readonly marks: readonly Mark[];
}

/** The things the run never publishes, whatever the settings. */
export const NEVER_PUBLISHED = [
  "Private repo names",
  "Commit messages",
  "Emails",
  "Other people's names",
  "Tokens and keys",
] as const;

/** What the published file, and the draft when one is open, show strangers. */
export function strangers(file: DataFile, draft: Draft | undefined): Strangers {
  const approved: ApprovedSettings = file.settings;
  const marks = draft === undefined ? [] : marksOf(draft, approved);
  const rows: StrangerRow[] = [];
  /** A row whose After is worked out from the draft's settings, `same` when they don't change it. */
  const row = (
    output: Output,
    what: string,
    now: string,
    after: (config: ResolvedConfig) => string,
    settings: readonly MarkedSetting[] = [],
    extra: Partial<Pick<StrangerRow, "visibility">> = {},
  ) => {
    const next = draft === undefined ? undefined : after(draft.config);
    rows.push({
      output,
      what,
      now,
      after: next === undefined ? undefined : next === now ? SAME : next,
      marks: kindsFor(marks, settings),
      settings,
      ...extra,
    });
  };
  const same = (now: string) => () => now;

  // The data file.
  // Each group gets its own row, beside the one for all of them together; a held group is listed with no rows.
  const forGroups = (count: number) => (count === 0 ? "For the All group" : `For All and ${plural(count, "group")}`);
  const totals = forGroups(file.settings.groups.length);
  row(
    "data",
    "The year's totals and each day",
    totals,
    (config) =>
      draft === undefined || config.groups.length === draft.opened.groups.length
        ? totals
        : forGroups(config.groups.length),
    ["groups", "private-group"],
  );
  const publicRepos = file.repos.filter((repo) => repo.kind === "public").length;
  const named = file.repos.filter((repo) => repo.kind === "named").length;
  const byName = [
    plural(publicRepos, "public repo"),
    ...(named === 0 ? [] : [plural(named, "private repo you named", "private repos you named")]),
  ].join(", ");
  // After you save: by what the draft adds to or takes off tallied.yml as opened; the next run finds an added owner's
  // public repos, which can't be counted yet. A named repo taken off lowers the count only where the last publish
  // could show it, as an approved one. A draft that changes neither keeps Now's words.
  const byNameAfter = (config: ResolvedConfig) => {
    if (draft === undefined) return byName;
    const ownersWere = draft.opened.named.owners.map(ownerKey);
    const ownersAre = config.named.owners.map(ownerKey);
    const added = ownersAre.filter((login) => !ownersWere.includes(login)).length;
    const dropped = ownersWere.filter((login) => !ownersAre.includes(login)).length;
    const reposWere = draft.opened.named.repos;
    const reposAre = config.named.repos;
    const namedAfter =
      named +
      reposAre.filter((id) => !reposWere.includes(id)).length -
      reposWere.filter((id) => !reposAre.includes(id) && file.settings.namedRepos.includes(id)).length;
    if (added === 0 && dropped === 0 && namedAfter === named) return byName;
    return [
      plural(publicRepos, "public repo"),
      ...(added === 0 ? [] : [`${plural(added, "new owner")} added`]),
      ...(dropped === 0 ? [] : [`${plural(dropped, "owner")} taken off`]),
      ...(namedAfter <= 0 ? [] : [plural(namedAfter, "private repo you named", "private repos you named")]),
    ].join(", ");
  };
  row("data", "Repos by name", byName, byNameAfter, ["named-repo", "named-owner"], { visibility: true });
  row("data", "Private repos", "Counted in totals, not named", same("Counted in totals, not named"));
  const count = (on: boolean) =>
    on
      ? file.settings.showCount && file.privateRepos !== undefined
        ? String(file.privateRepos)
        : "Published"
      : "Not published";
  row("data", "How many private repos", count(file.settings.showCount), (config) => count(config.private.showCount), [
    "show-count",
  ]);
  const anonymous = [...file.settings.anonymousRows].sort((a, b) => a.number - b.number);
  if (anonymous.length > 0) {
    const levels = (shows: readonly AnonymousShowLevel[]) =>
      [...new Set(shows.map((show) => SHOW_LEVELS[show]))].join(", ");
    // After you save: each published row at the level the draft gives it, by its node ID, which stays in this file.
    // A row the draft drops stops showing, so it's left out; with none left, the rows stop publishing.
    const drafted = (config: ResolvedConfig) => {
      const kept = anonymous.flatMap((each) => {
        const row = config.private.anonymousRows.find((candidate) => candidate.id === each.id);
        return row === undefined ? [] : [row.show];
      });
      return kept.length === 0 ? "Not published" : levels(kept);
    };
    row(
      "data",
      `Private project ${listed(anonymous.map((each) => String(each.number)))}`,
      levels(anonymous.map((each) => each.show)),
      drafted,
      ["anonymous-row", "anonymous-show"],
      { visibility: true },
    );
  }
  if (draft !== undefined) {
    // Only tallied.yml says these, which only the signed-in owner has open.
    const elsewhere = (on: boolean) => (on ? "Your PRs, reviews and issues" : "Not counted");
    row(
      "data",
      "Work in repos you don't own",
      elsewhere(draft.opened.countReposYouDontOwn),
      (config) => elsewhere(config.countReposYouDontOwn),
      ["countReposYouDontOwn"],
    );
    row(
      "data",
      NAMES.coAuthoredLines,
      COAUTHORED_LABELS[draft.opened.coAuthoredLines],
      (config) => COAUTHORED_LABELS[config.coAuthoredLines],
    );
    for (const path of new Set([...draft.opened.exclude, ...draft.config.exclude])) {
      const lines = (config: ResolvedConfig) => (config.exclude.includes(path) ? "Left out" : "Counted");
      // Each path's own marks, not every excluded path's.
      const own = marks.filter((mark) => mark.path === path);
      rows.push({
        output: "data",
        what: `Lines in ${path}`,
        now: lines(draft.opened),
        after: lines(draft.config) === lines(draft.opened) ? SAME : lines(draft.config),
        marks: kindsFor(own, ["exclude"]),
        settings: ["exclude"],
      });
    }
  }
  const every = "Every language, hidden ones too";
  row("data", "Languages", every, same(every));
  row(
    "data",
    "First-review times",
    publishedWords(file.settings.firstReviewTimes),
    (config) => publishedWords(config.firstReviewTimes),
    ["first-review-times"],
  );
  row(
    "data",
    "Approved settings",
    "Labels, levels and repo IDs, as tallied.yml shows them",
    same("Labels, levels and repo IDs, as tallied.yml shows them"),
  );

  // The cards.
  const totalNow = "Your commits, PRs, reviews and issues";
  row(
    "cards",
    PROFILE_TOTAL,
    totalNow,
    (config) =>
      draft === undefined || config.countReposYouDontOwn === draft.opened.countReposYouDontOwn
        ? totalNow
        : config.countReposYouDontOwn
          ? "Adds your work in repos you don't own"
          : "Drops your work in repos you don't own",
    ["countReposYouDontOwn"],
  );
  const repoLine = (on: boolean) => (on ? "Repos, with how many are private" : "Repos counted");
  row("cards", PROFILE_LINE, repoLine(file.settings.showCount), (config) => repoLine(config.private.showCount), [
    "show-count",
  ]);
  const linesNow = "From the data file";
  row(
    "cards",
    "Languages and lines",
    linesNow,
    (config) =>
      draft === undefined || sameList(config.exclude, draft.opened.exclude) ? linesNow : "Follow your excluded paths",
    ["exclude"],
  );
  if (draft !== undefined) {
    // Only tallied.yml says how many the cards name and which they hide, which only the signed-in owner has open.
    const languages = (config: ResolvedConfig) => languagesWords(config.languages);
    const settings: MarkedSetting[] = ["languages-top", "languages-min-share", "languages-hide"];
    row("cards", "Languages named", languages(draft.opened), languages, settings);
    row("dashboard", "Card studio's languages", languages(draft.opened), languages, settings);
  }
  row("cards", "Trophies", "From the data file", same("From the data file"));

  // The dashboard.
  row(
    "dashboard",
    "Overview's figures",
    "From the data file",
    (config) =>
      draft === undefined ||
      (config.countReposYouDontOwn === draft.opened.countReposYouDontOwn &&
        sameList(config.exclude, draft.opened.exclude))
        ? "From the data file"
        : "Follow the data file's changes",
    ["countReposYouDontOwn", "exclude"],
  );
  row("dashboard", "Private project rows", "By number, never an ID", same("By number, never an ID"), [], {
    visibility: true,
  });
  const overviewLine = (on: boolean) => (on ? "Repos, with how many are private" : "Repos counted");
  row(
    "dashboard",
    "The Overview's line",
    overviewLine(file.settings.showCount),
    (config) => overviewLine(config.private.showCount),
    ["show-count"],
  );
  return { rows, marks };
}

/** How many languages the cards name, from how small a share, and how many they hide by name. */
function languagesWords(languages: ResolvedConfig["languages"]): string {
  const hidden = new Set(languages.hide).size;
  return [
    `Up to ${namedCount(languages.top)}`,
    `each at least ${percentText(languages.minShare)}`,
    ...(hidden === 0 ? [] : [`${hidden} hidden`]),
  ].join(", ");
}

const sameList = (a: readonly string[], b: readonly string[]) => {
  const left = new Set(a);
  const right = new Set(b);
  return left.size === right.size && [...left].every((each) => right.has(each));
};

/** Whether the draft changes a row: it has a mark, or its After differs from Now. */
export const rowChanged = (row: StrangerRow): boolean =>
  row.marks.length > 0 || (row.after !== undefined && row.after !== SAME);

/** How many of an output's rows the draft marks: the count on its tab. */
export const changedIn = (rows: readonly StrangerRow[], output: Output): number =>
  rows.filter((each) => each.output === output && each.marks.length > 0).length;

/**
 * The line above the table when a repo changed visibility since the last publish (tallied.json's `visibility`), or
 * undefined when none did. A repo made public is named, as the file names it beside its old row's number; a repo
 * made private is only counted.
 */
export function visibilityLine(file: DataFile): string | undefined {
  const changes = file.visibility;
  if (changes === undefined) return undefined;
  const parts: string[] = [];
  const made = changes.madePublic;
  if (made.length > 0) {
    const each = made.map((repo) => `Private project ${repo.number} is now ${repo.name}`);
    parts.push(
      `${plural(made.length, "repo")} went public since the last publish: ${listed(each)}, and older files can link ${made.length === 1 ? "the two" : "each pair"}`,
    );
  }
  if (changes.madePrivate > 0) {
    parts.push(
      `${plural(changes.madePrivate, "repo")} went private${made.length > 0 ? "" : " since the last publish"}`,
    );
  }
  return parts.length === 0 ? undefined : `${parts.join(". ")}.`;
}

/**
 * What the profile card's preview outlines after you save: the total and the line under it, each with the first mark
 * of its Cards row (its outline's color), and the caption that names each part and every mark it has,
 * so no part is told by its color alone.
 */
export interface ProfileOutlines {
  readonly total: MarkKind | undefined;
  readonly line: MarkKind | undefined;
  readonly caption: string;
}

/** The profile card preview's outlines and caption, from What strangers see's Cards rows. */
export function profileOutlines(rows: readonly StrangerRow[]): ProfileOutlines {
  const cardMarks = (what: string) => rows.find((row) => row.output === "cards" && row.what === what)?.marks ?? [];
  const total = cardMarks(PROFILE_TOTAL);
  const line = cardMarks(PROFILE_LINE);
  const parts = [
    { name: "the total", marks: total },
    { name: "the line under it", marks: line },
  ].filter((part) => part.marks.length > 0);
  const named = parts.map((part) => `${part.name} (${part.marks.map((kind) => MARK_NAMES[kind]).join("; ")})`);
  return {
    total: total[0],
    line: line[0],
    caption:
      named.length === 0
        ? "Your draft doesn't change the profile card."
        : `Outlined: ${named.join(" and ")}, which your draft changes. The next run works out the new figures.`,
  };
}
