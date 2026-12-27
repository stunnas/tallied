// Reads tallied.json. The next run reads the deployed file back from Pages as its approved settings
// (packages/action/src/baseline.ts), and anyone who can deploy there could have changed it, so it's treated as
// untrusted input: size-limited, version-checked, schema-checked
// and cross-checked before any of it is used. Checks run in stages, and a stage's problems are reported before later
// stages run.
import { SESSION_LENGTH_RANGES } from "../commits/commit-style.ts";
import { isPublishableLanguage } from "../languages/languages.ts";
import { type DataFile, DataFileSchema } from "./data-file.ts";
import { anonymousLabelNumber } from "./fields.ts";
import { type Issue, pointer, repeatIssues } from "./issues.ts";
import { type FileRead, readJsonFile } from "./read-json.ts";
import { calendarIssues, isCalendarDate, isTimeZone, publishingIssues, repoKey } from "./rules.ts";

export const MAX_DATA_FILE_BYTES = 64 * 1024 * 1024;

/** readDataFile's result. A file whose schema version this build can't read also says how it compares: older, newer or
 * invalid. */
export type DataFileRead = FileRead<DataFile>;

export function readDataFile(text: string): DataFileRead {
  const read = readJsonFile(text, MAX_DATA_FILE_BYTES, DataFileSchema);
  if (!read.ok) return read;
  const meaning = meaningIssues(read.value);
  return meaning.length > 0 ? { ok: false, issues: meaning } : read;
}

function meaningIssues(file: DataFile): Issue[] {
  const settings = file.settings;
  const groups = new Set(settings.groups.map((g) => g.label));
  const approvedGroups = new Set(settings.privateGroups.map((g) => g.label));
  const repoKeys = new Set(file.repos.map((r) => r.key));
  const issues: Issue[] = [
    // The settings are the next run's approved settings, so they meet the config's rules.
    ...publishingIssues(
      { ...settings, sources: settings.sources.map((s) => s.label) },
      {
        source: (i) => pointer("settings", "sources", i, "label"),
        anonymousRow: (i) => pointer("settings", "anonymousRows", i, "id"),
        anonymousNumber: (i) => pointer("settings", "anonymousRows", i, "number"),
        retiredNumber: (i) => pointer("settings", "retiredNumbers", i),
        namedRepo: (i) => pointer("settings", "namedRepos", i),
        namedOwner: (i) => pointer("settings", "namedOwners", i),
      },
    ),
    ...repeatIssues(
      settings.groups,
      (g) => g.label,
      (i) => pointer("settings", "groups", i),
      "repeats another group's label",
    ),
    ...repeatIssues(
      settings.privateGroups,
      (g) => g.label,
      (i) => pointer("settings", "privateGroups", i),
      "repeats another private group's label",
    ),
    ...settings.privateGroups.flatMap((g, i) =>
      groups.has(g.label)
        ? []
        : [{ path: pointer("settings", "privateGroups", i, "label"), message: "names no group in settings.groups" }],
    ),
    ...repeatIssues(
      file.heldGroups ?? [],
      (label) => label,
      (i) => pointer("heldGroups", i),
      "repeats another held group's label",
    ),
    ...(file.heldGroups ?? []).flatMap((label, i) =>
      !groups.has(label)
        ? [{ path: pointer("heldGroups", i), message: "names no group in settings.groups" }]
        : approvedGroups.has(label)
          ? [{ path: pointer("heldGroups", i), message: "names a group settings.privateGroups records as published" }]
          : [],
    ),
    ...repeatIssues(
      file.repos,
      (r) => r.key,
      (i) => pointer("repos", i, "key"),
      "repeats another repo's key",
    ),
    ...repeatIssues(
      file.repos,
      (r) => repoKey(r.name),
      (i) => pointer("repos", i, "name"),
      "repeats another repo's name",
    ),
    ...repeatIssues(
      file.days,
      (r) => `${r.date} ${r.group ?? ""}`,
      (i) => pointer("days", i),
      "repeats another row's date and group",
    ),
    ...repeatIssues(
      file.repoDays,
      (r) => `${r.date} ${r.repo}`,
      (i) => pointer("repoDays", i),
      "repeats another row's date and repo",
    ),
    ...calendarIssues(file.days, "days"),
    ...calendarIssues(file.repoDays, "repoDays"),
  ];
  if (!isCalendarDate(file.generatedAt)) issues.push({ path: "/generatedAt", message: "is not a real date" });
  if (!isTimeZone(file.timezone)) issues.push({ path: "/timezone", message: "is not a time zone this runtime knows" });
  if (file.privateRepos !== undefined && !settings.showCount) {
    issues.push({ path: "/privateRepos", message: "is present although settings.showCount is false" });
  }
  if (file.elsewhere !== undefined && !settings.contributionsElsewhere) {
    issues.push({ path: "/elsewhere", message: "is present although settings.contributionsElsewhere is false" });
  }
  file.elsewhere?.forEach((day, index) => {
    const before = file.elsewhere?.[index - 1];
    if (before !== undefined && before.date >= day.date) {
      issues.push({ path: `/elsewhere/${index}/date`, message: "doesn't come after the day before it" });
    }
  });

  const unknownGroup = "names a group not in settings.groups";
  file.days.forEach((row, index) => {
    if (row.group !== null && !groups.has(row.group))
      issues.push({ path: pointer("days", index, "group"), message: unknownGroup });
    issues.push(...languageIssues(row.languages, "days", index));
    issues.push(...commitIssues(row, "days", index));
    issues.push(...prFlowIssues(row, "days", index));
    issues.push(...lineIssues(row, "days", index));
  });
  // An anonymous row's label must carry a number the settings list, as "Private project N".
  const numbers = new Set(settings.anonymousRows.map((row) => row.number));
  file.repos.forEach((row, index) => {
    if (row.kind === "anonymous" && !numbers.has(anonymousLabelNumber(row.name) ?? 0)) {
      issues.push({ path: pointer("repos", index, "name"), message: "has a number not in settings.anonymousRows" });
    }
  });
  file.repoDays.forEach((row, index) => {
    if (!repoKeys.has(row.repo))
      issues.push({ path: pointer("repoDays", index, "repo"), message: "names a repo key not in repos" });
    issues.push(...languageIssues(row.languages ?? [], "repoDays", index));
    issues.push(...commitIssues(row, "repoDays", index));
    issues.push(...prFlowIssues(row, "repoDays", index));
    issues.push(...lineIssues(row, "repoDays", index));
  });
  return issues;
}

/** The sum of a list of counts, a missing one counting as zero. */
function sum(values: readonly (number | undefined)[]): number {
  return values.reduce<number>((total, n) => total + (n ?? 0), 0);
}

/** Whether sessions' summed minutes could come from sessions with these lengths: each bin's least and most minutes. */
function minutesFitLengths(minutes: number, lengths: readonly number[]): boolean {
  let least = 0;
  let most = 0;
  for (const [bin, { from, to }] of SESSION_LENGTH_RANGES.entries()) {
    const n = lengths[bin] ?? 0;
    if (n === 0) continue;
    least += n * from;
    most += to === undefined ? Number.POSITIVE_INFINITY : n * to;
  }
  return minutes >= least && minutes <= most;
}

/**
 * A row's commit style must agree with its commits: every commit has one hour and one type, at most one size and at
 * most one subject length, and those with no subject length (merges) are no more than the commits typed none; every
 * session has one length.
 */
function commitIssues(
  row: {
    commits: number;
    commitHours: Readonly<Record<string, number>>;
    commitTypes: Readonly<Record<string, number | undefined>>;
    commitSizes?: readonly number[];
    subjectLengths: readonly number[];
    sessions: number;
    sessionMinutes: number;
    sessionLengths: readonly number[];
  },
  table: string,
  index: number,
): Issue[] {
  const issues: Issue[] = [];
  if (sum(Object.values(row.commitHours)) !== row.commits) {
    issues.push({ path: pointer(table, index, "commitHours"), message: "doesn't add up to the row's commits" });
  }
  if (sum(Object.values(row.commitTypes)) !== row.commits) {
    issues.push({ path: pointer(table, index, "commitTypes"), message: "doesn't add up to the row's commits" });
  }
  if (row.commitSizes !== undefined && sum(row.commitSizes) > row.commits) {
    issues.push({ path: pointer(table, index, "commitSizes"), message: "adds up to more than the row's commits" });
  }
  if (sum(row.subjectLengths) > row.commits) {
    issues.push({ path: pointer(table, index, "subjectLengths"), message: "adds up to more than the row's commits" });
  } else if (row.commits - sum(row.subjectLengths) > (row.commitTypes.none ?? 0)) {
    // A commit with no subject length is a merge, and every merge is typed none: the commit-style metric reads the
    // merges this way (metrics/time-and-style.ts).
    issues.push({
      path: pointer(table, index, "subjectLengths"),
      message: "leaves more commits without a subject length than commits typed none",
    });
  }
  if (sum(row.sessionLengths) !== row.sessions) {
    issues.push({ path: pointer(table, index, "sessionLengths"), message: "doesn't add up to the row's sessions" });
  } else if (!minutesFitLengths(row.sessionMinutes, row.sessionLengths)) {
    issues.push({ path: pointer(table, index, "sessionMinutes"), message: "doesn't fit the row's session lengths" });
  }
  if (row.sessions > row.commits) {
    issues.push({ path: pointer(table, index, "sessions"), message: "is more than the row's commits" });
  }
  if (row.sessions === 0 && row.sessionMinutes > 0) {
    issues.push({ path: pointer(table, index, "sessionMinutes"), message: "is above zero with no sessions" });
  }
  return issues;
}

/**
 * A row's PR flow must agree with its PRs and reviews: every merge has a time and every review an outcome, and no more
 * PRs are sized or reviews timed than there were. A missing field counts as zero.
 */
function prFlowIssues(
  row: {
    prsOpened: number;
    prsMerged: number;
    reviews: number;
    prMergeHours?: Readonly<Record<string, number>>;
    reviewOutcomes?: Readonly<Record<string, number | undefined>>;
    reviewResponseHours?: Readonly<Record<string, number>>;
    prSizes?: readonly number[];
  },
  table: string,
  index: number,
): Issue[] {
  const issues: Issue[] = [];
  if (sum(Object.values(row.prMergeHours ?? {})) !== row.prsMerged) {
    issues.push({ path: pointer(table, index, "prMergeHours"), message: "doesn't add up to the row's merged PRs" });
  }
  if (sum(Object.values(row.reviewOutcomes ?? {})) !== row.reviews) {
    issues.push({ path: pointer(table, index, "reviewOutcomes"), message: "doesn't add up to the row's reviews" });
  }
  if (sum(Object.values(row.reviewResponseHours ?? {})) > row.reviews) {
    issues.push({
      path: pointer(table, index, "reviewResponseHours"),
      message: "adds up to more than the row's reviews",
    });
  }
  if (sum(row.prSizes ?? []) > row.prsOpened) {
    issues.push({ path: pointer(table, index, "prSizes"), message: "adds up to more than the row's PRs opened" });
  }
  return issues;
}

function languageIssues(languages: readonly { name: string }[], table: string, row: number): Issue[] {
  const issues = repeatIssues(
    languages,
    (l) => l.name,
    (i) => pointer(table, row, "languages", i),
    "repeats another language in this row",
  );
  languages.forEach((l, i) => {
    if (!isPublishableLanguage(l.name)) {
      issues.push({ path: pointer(table, row, "languages", i, "name"), message: "is not on GitHub Linguist's list" });
    }
  });
  return issues;
}

/** A row's test lines are some of its lines, never more. */
function lineIssues(
  row: { linesAdded?: number; linesRemoved?: number; testLines?: number },
  table: string,
  index: number,
): Issue[] {
  if ((row.testLines ?? 0) <= (row.linesAdded ?? 0) + (row.linesRemoved ?? 0)) return [];
  return [{ path: pointer(table, index, "testLines"), message: "is more than the row's lines" }];
}
